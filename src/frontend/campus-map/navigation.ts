import { tri, type Lang } from "@/shared/bridge/shared"
import { places, placeById, search, mapURL, gateURL, type Place, type Point } from './campus'
import { checkFix, directions, distance, routeFrom, type Route } from './routing'
import { CampusView } from './view'
import { icon, setIcons, categories, badge } from './icons'

import { campusMarkup } from './markup'
import { placeLabel } from './place-language'

/** Mount a fresh map on this route. The assistant can change destinations without rebuilding the scene. */
export function mountCampusMap(root: HTMLElement, signal: AbortSignal, goBack: () => void, lang: Lang = "en"): void {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi)
  const name = (place: Place) => placeLabel(place, lang, "name")
  const description = (place: Place) => placeLabel(place, lang, "description")
  root.innerHTML=campusMarkup(lang)
  const get = <T extends HTMLElement = HTMLElement>(id:string) => root.querySelector("#" + id) as T
  const query = get<HTMLInputElement>('query')
  const panel = get('detail')
  const nav = get('filters')
  const markers = get('markers')
  const locate = get('locate')
  const toast = get('toast')
  const dialog = get<HTMLDialogElement>('about')
  const canvas = get<HTMLCanvasElement>('map')
  const seek = get<HTMLInputElement>('seek')
  const state = root.classList
  let view:CampusView
  let chosen:Place | undefined
  let category='All'
  let showLabels=true
  let origin=''
  let route:Route|null=null
  let gps:{point:Point; accuracy:number}|null=null
  let tracking:number|undefined
  let requesting=false
  let message=''
  let toastTimer=0
  let ageTimer=0
  let watchVersion=0

  setIcons(root)
  get('back-map').onclick=goBack
  get('ask-map').onclick=()=>window.dispatchEvent(new Event('bvcits:open-assistant'))
  get<HTMLAnchorElement>('maplink').href=mapURL
  get<HTMLAnchorElement>('gatelink').href=gateURL
  get('info').onclick=get('credit').onclick=()=>dialog.showModal()
  get('dismiss').onclick=()=>dialog.close()
  get('brand').onclick=()=>{closePlace();setCategory('All');toggleLabels(true)}
  get('plus').onclick=()=>view.zoom(.74)
  get('minus').onclick=()=>view.zoom(1.35)
  get('fit').onclick=()=>route?view.fit(route):chosen?view.select(chosen):view.reset()
  get('compass').onclick=()=>view.alignNorth()
  get('labels').onclick=()=>toggleLabels(!showLabels)
  get('two').onclick=()=>setMode('2d')
  get('three').onclick=()=>setMode('3d')

  function setMode(mode:'2d'|'3d'):void {
    if(view.mode!==mode) view.setMode(mode)
    get('three').setAttribute('aria-pressed',String(mode==='3d'))
    get('two').setAttribute('aria-pressed',String(mode==='2d'))
    get('rotateHint').hidden=mode==='2d'
    if (chosen && route) view.fit(route)
    else if (chosen) view.select(chosen)
  }
  function toggleLabels(enabled:boolean):void {
    showLabels=enabled
    get('labels').setAttribute('aria-pressed',String(enabled))
    overlay()
  }
  function setCategory(name:string):void {
    category=name
    for (const el of nav.querySelectorAll<HTMLButtonElement>('button')) el.setAttribute('aria-pressed',String(el.dataset.category===name))
    toggleLabels(true)
    if(name!=='All') {
      const results=places.filter(p=>p.category===name)
      if(results.length===1) view.focus(results[0].entrance,132,false)
      else if(name==='Transport') view.focus([-22,112],200,false)
      else if(name==='Landmark') view.focus([45,90],view.small?780:488,false)
      else view.reset()
    } else view.reset()
  }
  const categoryLabel = (name: string) => ({
    All: t("All places", "అన్ని ప్రదేశాలు", "सभी स्थान"),
    Academic: t("Academic", "విద్యా భవనాలు", "शैक्षणिक"),
    Landmark: t("Landmark", "గుర్తించదగిన ప్రదేశం", "प्रमुख स्थल"),
    Food: t("Food", "ఆహారం", "भोजन"),
    Sports: t("Sports", "క్రీడలు", "खेल"),
    Transport: t("Transport", "రవాణా", "परिवहन"),
  })[name] ?? name
  for (const item of categories) {
    const button=document.createElement('button')
    button.dataset.category=item.name
    button.setAttribute('aria-pressed',String(item.name==='All'))
    button.style.setProperty('--tone',item.color)
    button.innerHTML=icon(item.icon)+categoryLabel(item.name)
    button.onclick=()=>setCategory(item.name)
    nav.append(button)
  }
  const pins=places.map(p=>{
    const el=document.createElement('button')
    el.className='pin'
    el.style.setProperty('--tone',categories.find(c=>c.name===p.category)!.color)
    el.innerHTML=badge(p)+name(p)
    el.onclick=()=>select(p)
    markers.append(el)
    return {el,p}
  })

  function overlay():void {
    if(signal.aborted || !view || view.walking) return
    const {width:w,height:h,mode}=view
    const needle=root.querySelector('#needle')!
    const angle=view.bearing
    needle.setAttribute('transform','rotate('+angle*180/Math.PI+' 20 20)')
    const n=get('compass').querySelector('span')!
    n.style.transform='translate(calc(-50% + '+(get('compass').clientWidth/2+Math.sin(angle)*17)+'px),calc(-50% + '+(get('compass').clientWidth/2-Math.cos(angle)*17)+'px))'
    const scale=[1,2,5,10,20,50,100,200,500].filter(d=>d*view.scale<105).pop()??1
    get('scale').style.width=scale*view.scale+'px'
    get('scale').textContent=scale+' m'
    const used:number[][]=[]
    const controls=get('controls').getBoundingClientRect()
    const onScreen=(x:number,y:number,r:number) => x>r && x<w-r && y>130 && y<h-15
    const top=nav.hidden?0:nav.offsetTop+nav.clientHeight
    for (const {el,p} of pins) {
      const selected=p===chosen
      const [x,y]=view.project(selected&&route?[p.entrance[0],0,p.entrance[1]]:mode==='2d'?[p.pin[0],0,p.pin[2]]:p.pin)
      const radius=(name(p).length*3.55+27)*(view.small?.91:1)
      const show=selected || (!chosen&&showLabels&&(category==='All'||p.category===category))
      const blocked=used.some(([a,b,r])=>Math.abs(x-a)<r+radius+6&&Math.abs(y-b)<49)
      const covered=x+radius>controls.left-4 && y>controls.top-4 && y-51<controls.bottom
      el.hidden=!show||!onScreen(x,y,radius)||blocked||y<top+59||covered||(view.small&&selected&&y<168)
      if(el.hidden) continue
      el.classList.toggle('selected',selected)
      el.style.transform='translate('+x+'px,'+y+'px)'
      used.push([x,y,radius])
    }
    get('you').hidden=!gps
    if(gps) {
      const [x,y]=view.project([gps.point[0],.6,gps.point[1]])
      get('you').style.transform='translate('+x+'px,'+y+'px)'
    }
    if (route) {
      const projected=route.points.map(([x,z])=>view.project([x,.45,z]))
      const poly=projected.map(p=>p.join(',')).join(' ')
      root.querySelectorAll('#line polyline').forEach(el=>el.setAttribute('points',poly))
      for(const [i,id] of ['startDot','endDot'].entries()) {
        const p=projected[i?projected.length-1:0]
        root.querySelector("#" + id)!.setAttribute('cx',String(p[0]))
        root.querySelector("#" + id)!.setAttribute('cy',String(p[1]))
      }
    }
  }

  let activeIndex=0
  let matches:Place[]=[]
  function clearResults():void {
    get('results').hidden=true
    query.removeAttribute('aria-activedescendant')
    query.setAttribute('aria-expanded','false')
  }
  function clearSearch():void {
    query.value=''
    get('clear').hidden=true
    root.querySelector('kbd')!.hidden=false
    clearResults()
    query.blur()
  }
  function highlight():void {
    const options=get('matches').querySelectorAll('button')
    options.forEach((b,i)=>b.setAttribute('aria-selected',String(i===activeIndex)))
    if (options.length) {
      query.setAttribute('aria-activedescendant',options[activeIndex].id)
      options[activeIndex].scrollIntoView({block:'nearest'})
    } else query.removeAttribute('aria-activedescendant')
  }
  function suggest():void {
    const value = query.value.toLowerCase().trim()
    const localized = /[\p{Script=Telugu}\p{Script=Devanagari}]/u.test(value)
      ? places.filter(p => name(p).toLowerCase().includes(value)) : []
    matches=[...new Set([...search(value), ...localized])]
    activeIndex=0
    get('clear').hidden=!query.value
    root.querySelector('kbd')!.hidden=!!query.value
    get('results').hidden=false
    query.setAttribute('aria-expanded','true')
    get('resultheading').textContent=query.value?t("Search results", "శోధన ఫలితాలు", "खोज परिणाम"):t("Campus places", "క్యాంపస్ ప్రదేశాలు", "कैंपस के स्थान")
    const list=get('matches')
    list.replaceChildren()
    if(!matches.length) {
      const empty = document.createElement('p')
      empty.textContent = t("No campus places found. Try “CSE”, “canteen” or “gate”.", "ప్రదేశాలు దొరకలేదు. CSE, క్యాంటీన్ లేదా గేట్ అని వెతకండి.", "कोई स्थान नहीं मिला। CSE, कैंटीन या गेट खोजें।")
      list.append(empty)
    }
    for(const p of matches) {
      const b=document.createElement('button')
      b.id='result-'+p.id
      b.setAttribute('role','option')
      b.tabIndex=-1
      b.innerHTML=badge(p)+name(p)+'<small>'+categoryLabel(p.category)+'</small>'
      b.onclick=()=>select(p)
      list.append(b)
    }
    highlight()
  }
  query.onfocus=query.oninput=query.onclick=suggest
  get('clear').onclick=()=>{clearSearch();query.focus()}
  query.onkeydown=e=>{
    if(e.key==='Enter'&&matches.length) {e.preventDefault();select(matches[activeIndex])}
    if(e.key==='ArrowUp'||e.key==='ArrowDown') {
      e.preventDefault()
      if(get('results').hidden) suggest()
      if(matches.length) activeIndex=(activeIndex+matches.length+(e.key==='ArrowUp'?-1:1))%matches.length
      highlight()
    }
  }
  root.addEventListener('pointerdown',e=>{
    if(!get('searchbox').contains(e.target as Node)) clearResults()
  },{signal})
  root.addEventListener('focusin',e=>{
    if(!get('searchbox').contains(e.target as Node)) clearResults()
  },{signal})
  root.addEventListener('keydown',e=>{
    if(dialog.open || document.querySelector('[aria-modal="true"]')) return
    if(e.key==='Escape') {
      if(view.walking) exitPreview()
      else if(!get('results').hidden) clearSearch()
      else if(chosen){closePlace();query.focus();clearResults()}
      else toast.hidden=true
    }
    if(e.key==='/'&&document.activeElement!==query&&!view.walking) {
      e.preventDefault()
      query.focus()
      suggest()
    }
  },{signal})

  function select(p:Place, from?:string):void {
    if(view.walking) exitPreview()
    const landmark=places.find(q=>q.id===from && q!==p)
    const invalidStart=from!==undefined && from!=='gps' && !landmark
    if((landmark||invalidStart) && tracking!==undefined) stopLocation()
    clearSearch()
    chosen=p
    nav.hidden=true
    state.add('selected-place')
    toast.hidden=true
    panel.hidden=false
    origin=invalidStart?'':landmark?.id ?? (gps?'gps':p.id==='statue'?'admin':'statue')
    message=invalidStart?t("Choose a different starting point to see this route.", "ఈ మార్గాన్ని చూడటానికి వేరే ప్రారంభ స్థలాన్ని ఎంచుకోండి.", "यह रास्ता देखने के लिए दूसरी शुरुआती जगह चुनें।"):requesting?t("Finding your location…", "మీ స్థానాన్ని గుర్తిస్తున్నాం…", "आपका स्थान ढूँढ रहे हैं…"):''
    updateRoute(true)
    get('close').focus({preventScroll:true})
    if(from==='gps'&&!gps) startLocation()
  }
  function closePlace():void {
    clearSearch()
    if(tracking!==undefined) stopLocation()
    nav.hidden=false
    panel.hidden=true
    chosen=undefined
    route=null
    origin=''
    state.remove('selected-place','has-route')
    view.reset()
    syncAddress()
    overlay()
  }
  function updateRoute(fit=false):void {
    if(!chosen||view.walking) return
    const from=origin==='gps'?gps?.point:origin?placeById(origin).entrance:null
    route=from?routeFrom(from,chosen.entrance):null
    state.toggle('has-route',!!route)
    syncAddress()
    const p=chosen, r=route
    const options=places.filter(q=>q!==p).map(q=>'<option value="'+q.id+'">'+name(q)+'</option>').join('')
    const expanded=panel.querySelector('details')?.open&&!fit
    const oldFocus=panel.contains(document.activeElement)?document.activeElement?.id:''
    const gpsMode=origin==='gps'&&gps
    const steps=r?directions(r, lang).map(s=>'<li><span>'+Math.round(s.metres)+' m</span>'+s.instruction+'</li>').join(''):''
    const near=gpsMode&&r&&r.length<5
    const nearText=r&&r.offset>=8?t("Closest mapped point", "మ్యాప్‌లో దగ్గరి స్థానం", "नक्शे पर निकटतम बिंदु"):t("Near destination", "గమ్యానికి దగ్గరలో", "गंतव्य के पास")
    if(fit||!panel.querySelector('select')) panel.innerHTML=`
      <div class="row">
        <div class="place-title">${badge(p)}<h2>${name(p)}</h2></div>
        <button class="square" id="close" aria-label="${t("Close directions", "దిశలను మూసివేయండి", "निर्देश बंद करें")}">${icon('X')}</button>
      </div>
      <p class="description">${description(p)}</p><hr>
      <label for="origin">${gpsMode?t("Walking from", "నడక ప్రారంభ స్థలం", "यहाँ से पैदल"):t("Preview from", "ఇక్కడి నుంచి చూడండి", "यहाँ से पूर्वावलोकन")}</label>
      <select id="origin">
        <option value="" disabled>${t("Choose a starting point", "ప్రారంభ స్థలాన్ని ఎంచుకోండి", "शुरुआती जगह चुनें")}</option>
        <option value="gps">${t("My location", "నా స్థానం", "मेरा स्थान")}${gpsMode?' (±'+gpsMode.accuracy+' m)':''}</option>${options}
      </select>
      <div id="steps-panel"></div>
    `
    get('steps-panel').innerHTML=`
      ${message?'<p class="notice" role="status">'+message+'</p>':''}
      ${r?`
        <div class="meta">${icon('Footprints')}<strong>${near?nearText:Math.max(1,Math.ceil(r.length/76))+' '+t('min','నిమి','मिनट')}</strong> · ${Math.round(near?r.offset+r.length:r.length)} m</div>
        ${r.offset>3?'<p class="notice">'+(near?t("The nearest mapped point is the entrance. Check nearby signs for access.", "మ్యాప్‌లో దగ్గరి స్థలం ప్రవేశ ద్వారం. అక్కడి సూచికలను చూడండి.", "नक्शे पर निकटतम बिंदु प्रवेश द्वार है। पास के संकेत देखें।"):t('Route starts on a mapped path about '+Math.round(r.offset)+' m from your position. Follow posted signs to reach it.', 'మార్గం మీ స్థానం నుంచి సుమారు '+Math.round(r.offset)+' మీటర్ల దూరంలో మొదలవుతుంది. సూచికలను అనుసరించండి.', 'रास्ता आपके स्थान से लगभग '+Math.round(r.offset)+' मीटर दूर शुरू होता है। वहाँ तक संकेतों का पालन करें।'))+'</p>':''}
        <p class="note">${t("Estimated paths and entrances. Check campus signs.", "ఇవి అంచనా మార్గాలు, ప్రవేశాలు. క్యాంపస్ సూచికలను చూడండి.", "रास्ते और प्रवेश द्वार अनुमानित हैं। कैंपस के संकेत देखें।")}</p>
      `:''}
      ${!gpsMode?'<button id="fromgps" class="primary">'+icon('LocateFixed')+(requesting?t("Cancel location request", "స్థాన అభ్యర్థనను రద్దు చేయండి", "स्थान अनुरोध रद्द करें"):t("Route from my location", "నా స్థానం నుంచి దారి", "मेरे स्थान से रास्ता"))+'</button>':''}
      ${r&&!near? `
        ${view.available?'<button id="preview" class="'+(gpsMode?'primary':'preview')+'">'+icon('Play')+t("Preview walk", "నడక మార్గాన్ని చూడండి", "पैदल मार्ग देखें")+'</button>':''}
        <details ${expanded?'open':''}><summary id="steps">${t("Walking directions", "నడక దిశలు", "पैदल चलने के निर्देश")}</summary><ol>${steps}<li>${name(p)}</li></ol><p class="mobile-description">${description(p)}</p></details>
      `:''}
      ${origin==='gate'||message?`<a href="${gateURL}" target="_blank" rel="noopener" class="more">${t("Google Maps to the Main Gate ↗", "ప్రధాన ద్వారం కోసం Google Maps ↗", "मुख्य द्वार के लिए Google Maps ↗")}</a>`:''}
    `
    const input=get<HTMLSelectElement>('origin')
    input.options[1].textContent=t("My location", "నా స్థానం", "मेरा स्थान")+(gpsMode?' (±'+gpsMode.accuracy+' m)':'')
    panel.querySelector('label')!.textContent=gpsMode?t("Walking from", "నడక ప్రారంభ స్థలం", "यहाँ से पैदल"):t("Preview from", "ఇక్కడి నుంచి చూడండి", "यहाँ से पूर्वावलोकन")
    input.value=origin
    const detail=panel.querySelector('details')
    if(detail) detail.ontoggle=()=>{
      if(detail.open&&view.small) detail.scrollIntoView({block:'nearest'})
    }
    input.onchange=()=>{
      const id=input.value
      if(id==='gps') startLocation()
      else {
        if(tracking!==undefined) stopLocation()
        origin=id
        message=''
        updateRoute(true)
      }
    }
    get('close').onclick=closePlace
    if(get('preview')) get('preview').onclick=startPreview
    if(get('fromgps')) get('fromgps').onclick=()=>{
      if(requesting) {stopLocation();message='';updateRoute()}
      else startLocation()
    }
    if(oldFocus) root.querySelector<HTMLElement>('#'+CSS.escape(oldFocus))?.focus({preventScroll:true})
    if(fit) {
      panel.scrollTop=0
      if(route) view.fit(route)
      else view.select(chosen)
    } else view.refreshRoute(route)
    overlay()
  }

  function notify(text:string,link=false):void {
    clearTimeout(toastTimer)
    toast.textContent=text
    toast.hidden=false
    if(link) {
      const a=document.createElement('a')
      a.href=gateURL
      a.target='_blank'
      a.rel='noopener'
      a.textContent=t("Google Maps to the Main Gate ↗", "ప్రధాన ద్వారం కోసం Google Maps ↗", "मुख्य द्वार के लिए Google Maps ↗")
      toast.append(a)
    }
    toastTimer=window.setTimeout(()=>toast.hidden=true,link?10000:4800)
  }
  function stopLocation():void {
    watchVersion++
    clearTimeout(ageTimer)
    if(tracking!==undefined) navigator.geolocation.clearWatch(tracking)
    tracking=undefined
    requesting=false
    gps=null
    get('you').hidden=true
    if(origin==='gps') origin=''
    locate.setAttribute('aria-pressed','false')
    locate.setAttribute('aria-label',t("My location", "నా స్థానం", "मेरा स्थान"))
    locate.title=t("Use my location", "నా స్థానాన్ని ఉపయోగించండి", "मेरा स्थान इस्तेमाल करें")
    locate.querySelector('span')!.textContent=t("My location", "నా స్థానం", "मेरा स्थान")
    message=''
  }
  function failed(text:string):void {
    stopLocation()
    if(chosen){
      if(!origin) origin=chosen.id==='statue'?'admin':'statue'
      message=text
      updateRoute(true)
    } else notify(text,true)
  }
  function startLocation():void {
    if(!isSecureContext || !navigator.geolocation) {
      failed(t("Location requires HTTPS or localhost and a supported browser. Choose a starting point to preview a route.", "స్థానం కోసం HTTPS లేదా localhost, అనుకూల బ్రౌజర్ అవసరం. మార్గాన్ని చూడటానికి ప్రారంభ స్థలాన్ని ఎంచుకోండి।", "स्थान के लिए HTTPS या localhost और समर्थित ब्राउज़र चाहिए। रास्ता देखने के लिए शुरुआती जगह चुनें।"))
      return
    }
    if(gps){origin='gps';message='';updateRoute(true);return}
    if(requesting) return
    requesting=true
    const version=++watchVersion
    message=t("Finding your location…", "మీ స్థానాన్ని గుర్తిస్తున్నాం…", "आपका स्थान ढूँढ रहे हैं…")
    locate.setAttribute('aria-pressed','true')
    locate.setAttribute('aria-label',t("Stop location", "స్థాన వినియోగాన్ని ఆపండి", "स्थान साझा करना रोकें"))
    locate.title=t("Stop location", "స్థాన వినియోగాన్ని ఆపండి", "स्थान साझा करना रोकें")
    locate.querySelector('span')!.textContent=t("Locating…", "స్థానాన్ని గుర్తిస్తున్నాం…", "स्थान ढूँढ रहे हैं…")
    if(chosen) updateRoute()
    else notify(message)
    tracking=navigator.geolocation.watchPosition(pos=>{
      if(version!==watchVersion) return
      const fix=checkFix(pos.coords,pos.timestamp)
      if(fix.status==='outside') return failed(t("You appear to be outside campus. Get directions to the Main Gate, or choose a campus starting point.", "మీరు క్యాంపస్ బయట ఉన్నట్లుంది. ప్రధాన ద్వారం దిశలను పొందండి లేదా క్యాంపస్‌లో ప్రారంభ స్థలాన్ని ఎంచుకోండి.", "आप कैंपस से बाहर हैं। मुख्य द्वार तक निर्देश लें या कैंपस में शुरुआती जगह चुनें।"))
      if(fix.status!=='good') {
        message=t("Waiting for a more accurate GPS reading…", "మరింత ఖచ్చితమైన GPS స్థానం కోసం వేచి ఉన్నాం…", "अधिक सटीक GPS स्थान का इंतज़ार है…")
        if(chosen) updateRoute()
        else notify(message)
        return
      }
      clearTimeout(ageTimer)
      ageTimer=window.setTimeout(()=>failed(t("Location is out of date. Try again outdoors or choose a starting point.", "స్థానం పాతది. బయట మళ్లీ ప్రయత్నించండి లేదా ప్రారంభ స్థలాన్ని ఎంచుకోండి.", "स्थान पुराना है। बाहर फिर प्रयास करें या शुरुआती जगह चुनें।")),30000)
      const first=requesting
      gps=fix
      requesting=false
      message=''
      locate.querySelector('span')!.textContent=t("Stop location", "స్థాన వినియోగాన్ని ఆపండి", "स्थान साझा करना रोकें")
      if(chosen) {
        origin='gps'
        updateRoute(first)
      } else if(first) {
        notify(t('Location accuracy ±'+gps.accuracy+' m. Choose a destination.', 'స్థాన ఖచ్చితత్వం ±'+gps.accuracy+' మీ. గమ్యాన్ని ఎంచుకోండి.', 'स्थान की सटीकता ±'+gps.accuracy+' मीटर। गंतव्य चुनें।'))
        view.focus(gps.point,134,false)
      }
      overlay()
    },err=>{
      if(version!==watchVersion) return
      if(err.code!==1&&gps) {
        message=t("GPS signal lost. Showing the last position for up to 30 seconds.", "GPS సిగ్నల్ పోయింది. చివరి స్థానాన్ని 30 సెకన్ల వరకు చూపిస్తున్నాం.", "GPS सिग्नल खो गया। पिछला स्थान 30 सेकंड तक दिखेगा।")
        updateRoute()
        return
      }
      failed(err.code===1?t("Location permission denied. You can still preview a walk from a campus landmark.", "స్థాన అనుమతి లేదు. క్యాంపస్ ప్రదేశం నుంచి మార్గాన్ని చూడవచ్చు.", "स्थान की अनुमति नहीं मिली। किसी कैंपस स्थल से पैदल मार्ग देख सकते हैं।"):t("Location unavailable. Try again outdoors or choose a campus starting point.", "స్థానం అందుబాటులో లేదు. బయట మళ్లీ ప్రయత్నించండి లేదా క్యాంపస్‌లో ప్రారంభ స్థలాన్ని ఎంచుకోండి.", "स्थान उपलब्ध नहीं है। बाहर फिर प्रयास करें या कैंपस में शुरुआती जगह चुनें।"))
    },{enableHighAccuracy:true,maximumAge:5000,timeout:15000})
    ageTimer=window.setTimeout(()=>failed(t("No precise on-campus position found. Try again outside or choose a starting point.", "క్యాంపస్‌లో ఖచ్చితమైన స్థానం దొరకలేదు. బయట మళ్లీ ప్రయత్నించండి లేదా ప్రారంభ స్థలాన్ని ఎంచుకోండి.", "कैंपस में सटीक स्थान नहीं मिला। बाहर फिर प्रयास करें या शुरुआती जगह चुनें।")),20000)
  }
  locate.onclick=()=>{
    if(tracking!==undefined){
      stopLocation()
      if(chosen && !origin) origin=chosen.id==='statue'?'admin':'statue'
      updateRoute(true)
      notify(t("Location tracking stopped.", "స్థానాన్ని గుర్తించడం ఆగింది.", "स्थान ट्रैक करना बंद हुआ।"))
    } else startLocation()
  }
  window.addEventListener('pagehide',()=>{stopLocation();updateRoute()}, {signal})

  let playing=false,frame=0,last=0,look=0
  let previewRoute:Route
  function playerPosition():void {
    view.walk(previewRoute,seek.valueAsNumber,look)
    get('progress').textContent=Math.round(seek.valueAsNumber)+' / '+Math.round(previewRoute.length)+' m'
  }
  function tick(time:number):void {
    if(!playing) return
    const next=seek.valueAsNumber+Math.min(150,time-last)*.006
    seek.value=String(next)
    last=time
    playerPosition()
    if(next>=previewRoute.length-.025) playback(false)
    else frame=requestAnimationFrame(tick)
  }
  function playback(play:boolean):void {
    playing=play
    get('play').innerHTML=icon(playing?'Pause':'Play')
    get('play').setAttribute('aria-label',playing?t("Pause", "పాజ్ చేయండి", "रोकें"):t("Play", "ప్లే చేయండి", "चलाएँ"))
    cancelAnimationFrame(frame)
    if(playing) {
      if(seek.valueAsNumber>=previewRoute.length-.05) seek.value='0'
      last=performance.now()
      frame=requestAnimationFrame(tick)
    }
  }
  function startPreview():void {
    if(!route||!chosen) return
    previewRoute=route
    get('walktitle').textContent=name(chosen)
    get('player').hidden=false
    state.add('walking')
    look=0
    seek.max=String(route.length)
    seek.value='0'
    view.ribbon(route)
    playerPosition()
    playback(!matchMedia('(prefers-reduced-motion: reduce)').matches)
    get('play').focus()
  }
  function exitPreview():void {
    playback(false)
    state.remove('walking')
    get('player').hidden=true
    view.leaveWalk()
    updateRoute(true)
    get('preview')?.focus({preventScroll:true})
  }
  get('exit').onclick=exitPreview
  get('play').onclick=()=>playback(!playing)
  get('left').onclick=()=>{look+=Math.PI/4;playerPosition()}
  get('right').onclick=()=>{look-=Math.PI/4;playerPosition()}
  get('ahead').onclick=()=>{look=0;playerPosition()}
  seek.oninput=()=>{playback(false);playerPosition()}

  function pick(point:Point):void {
    if(chosen) return
    const near=places.filter(p=>category==='All'||p.category===category)
      .map(p=>({p,dist:distance(point,[p.pin[0],p.pin[2]])})).sort((a,b)=>a.dist-b.dist)[0]
    if(near&&near.dist<13) select(near.p)
  }

  view=new CampusView(canvas,overlay,pick)
  if(!view.available) {
    setMode('2d')
    get<HTMLButtonElement>('three').disabled=true
    notify('3D requires WebGL 2. You can still search and plan a route in 2D.')
  }
  overlay()
  document.fonts.ready.then(overlay)
  get('loading').hidden=true

  // Only validated landmark ids go into history. Never put a device position in a URL.
  function syncAddress():void {
    const params=new URLSearchParams()
    if(chosen) {
      params.set('to',chosen.id)
      params.set('from',requesting?'gps':origin)
    }
    const address='/campus-map'+(params.size?'?'+params:'')
    if(location.pathname==='/campus-map' && address!==location.pathname+location.search)
      history.replaceState(null,'',address)
  }
  function navigate(params:URLSearchParams):void {
    const id=params.get('to')?.toLowerCase()
    const destination=places.find(p=>p.id===(id==='csc'?'cse':id))
    if(!destination){
      if(view.walking) exitPreview()
      closePlace()
      setCategory('All')
      if(id) notify('That place isn’t mapped yet. Choose a campus landmark.')
      return
    }
    const from=params.get('from')?.toLowerCase()
    select(destination,from==='csc'?'cse':from)
  }
  function openFromChat(event:Event):void {
    const path=(event as CustomEvent<unknown>).detail
    if(typeof path!=='string'||!/^\/campus-map(?:\?|$)/.test(path)) return
    navigate(new URL(path,location.origin).searchParams)
  }
  window.addEventListener('bvcits:map-route',openFromChat,{signal})
  signal.addEventListener('abort',()=>{
    playback(false)
    clearTimeout(toastTimer)
    stopLocation()
    view.dispose()
    root.replaceChildren()
    root.classList.remove('walking','selected-place','has-route')
  },{once:true})
  navigate(new URLSearchParams(location.search))
}
