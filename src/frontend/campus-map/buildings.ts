import type { Model } from './model'

const ivory = '#fff3dc', cream = '#ead1aa', plaster = '#f5deb8', trim = '#c19177'
const recess = '#837269', base = '#a08771', blue = '#224260', shadow = '#263642'
const rect = Math.PI/2

/** The academic wings have recessed open corridors, slab edges, and repeating concrete bays. */
function wing(m:Model, width:number, floors:number, solar:boolean, tower=false):void {
  const H = floors*3.65+.46
  const bays = Math.round(width/3.8)
  const B = width/bays
  const box = m.box.bind(m)
  box(0,.25,0,width+.5,.5,12.9,base)
  box(0,H/2, -1.25,width,H,9.7,plaster)
  for (let level=0; level<floors; level++) {
    const y=.46+3.65*level
    box(0,y,0,width+.46,.25,12.84,ivory)
    box(0,y+.18,6.34,width+.46,.15,.22,trim)
    box(0,y+.67,6.05,width,.95,.23,cream)
    box(0,y+1.14,6.06,width,.12,.29,ivory)
    box(0,y+.29,-6.09,width,.26,.2,trim)
    for(let i=0;i<bays;i++) {
      const x = -width/2+(i+.5)*B
      const hue = m.random()
      const glass = hue<.12?'#506770':hue<.55?'#314854':'#203842'
      box(x,y+1.62,3.64,2.1,1.71,.14,shadow)
      box(x,y+1.64,3.725,1.95,1.63,.045,glass,'glass')
      box(x,y+1.65,3.77,.08,1.68,.08,cream)
      box(x,y+1.68,-6.13,2.15,1.65,.12,glass,'glass')
      box(x,y+1.68,-6.21,.09,1.65,.07,ivory)
      box(x,y+2.61,-6.37,2.6,.13,.74,ivory)
      box(x,y+2.63,6.08,B-.22,.31,.46,plaster)
      for(const s of [-1,1]) box(x+s*(B/2-.33),y+2.32,6.07,.38,.42,.43,plaster)
      if(i%4===1 && !level) box(x,y+1.26,3.81,1.9,2.52,.13,blue,'glass')
    }
    for(const s of [-1,1]) {
      const x = s*(width/2+.04)
      box(x,y+1.8,0,.23,3.57,12.3,plaster)
      box(x,y+1.8,0,.36,3.57,.6,cream)
      box(x,y+3.45,0,.5,.2,12.6,trim)
      for(const z of [-3.28,3.28]) {
        box(x+s*.13,y+1.77,z,.09,1.7,2.52,ivory)
        box(x+s*.19,y+1.77,z,.08,1.49,2.3,blue,'glass')
        for (const offset of [-.4,.4]) box(x+s*.25,y+1.77,z+offset,.1,1.53,.1,ivory)
        box(x+s*.36,y+2.72,z,.78,.16,2.85,ivory)
        box(x+s*.26,y+.93,z,.55,.12,2.58,base)
      }
    }
  }
  for(let i=0;i<=bays;i++) {
    const x = -width/2+i*B
    box(x,H/2,6.03,.43,H,.6,ivory)
    box(x,H/2,-6.2,.23,H,.27,cream)
  }
  box(0,H,0,width+.65,.33,13,ivory)
  box(0,H+.22,0,width,.16,12.3,'#c9c0ae')
  for(const s of [-1,1]) {
    box(0,H+.59,s*6.14,width+.3,.75,.28,cream)
    box(0,H+.99,s*6.14,width+.35,.09,.34,ivory)
    box(s*width/2,H+.59,0,.27,.82,12.52,ivory)
  }
  // Stair housings and water tanks are visible from the aerial view.
  const stair = width*.31
  box(stair,H+1.42,1.3,5.4,2.6,5.5,cream)
  box(stair,H+2.8,1.3,5.89,.25,6,ivory)
  box(stair,H+1.58,4.1,2.1,.78,.12,recess)
  for(const dx of [-1.28,1.28]) {
    box(stair+dx,H+3.63,1.04,1.72,1.56,1.72,'#44484a','round')
    box(stair+dx,H+4.47,1.04,1.12,.14,1.12,shadow,'round')
  }
  if(solar) {
    const count=Math.floor(width/10)
    for(let i=0;i<count;i++) {
      const x=(i-(count-1)/2)*(width-3)/count
      for (const z of [-3.1,1.15]) {
        if (z>0 && Math.abs(x-stair)<7) continue
        const length=(width-3)/count-.42
        box(x,H+.64,z,length-.35,.74,.34,'#858987')
        box(x,H+1.03,z,length,.13,3.62,'#ffffff','panels',0,.22)
      }
    }
  }
  if(tower) {
    for(let i=0;i<4;i++) box(0,.12*i+.06,8.4-i*.2,11.5,.12,3.8-i*.38,base)
    box(0,H/2+1,6,10.7,H-1.6,4.2,cream)
    for(let i=-2;i<=2;i++) {
      const a=i*.51
      m.local(5.1*Math.sin(a),6.1+5.1*Math.cos(a),a,()=>{
        box(0,H/2+1.55,0,2.8,H-2.46,.6,i===0?blue:ivory,i===0?'glass':'block')
        for(let j=1;j<floors;j++) {
          box(0,j*3.65+1.7,.34,2.3,2.53,.06,i===0?blue:'#8b6960','glass')
          box(0,j*3.65+1.7,.385,.1,2.58,.08,i===0?'#6697b8':ivory)
          box(0,j*3.65+2.29,.385,2.3,.08,.08,ivory)
        }
        box(1.26,H/2,.27,.38,H+.14,.46,ivory)
        box(0,H+.44,0,2.93,.64,1.39,ivory)
      })
    }
    box(0,H+.9,6.06,13.3,.4,13.3,'#974030','round')
    box(0,H+2.44,6.06,13.76,2.91,13.76,'#d65335','roof',Math.PI/8)
    box(0,H+4,6.06,5,.28,5,'#ea764c','round')
    box(0,3.57,8.65,11.2,.55,5.2,ivory)
    box(0,1.94,5,7,3.1,2.8,blue)
    m.sign(0,3.64,11.31,9.8,.8,'BVC INSTITUTE OF TECHNOLOGY & SCIENCE','#352f32','#fff4de')
  }
}

function covered(m:Model,w:number,d:number,h:number,roof:string,open=false):void {
  m.box(0,.08,0,w,.16,d,'#908778')
  if(!open) m.box(0,h/2,-.75,w-.8,h,d-2,cream)
  for (const z of [-1,1]) {
    m.box(0,h+.44,z*d/4,w+.65,.24,d*.52,roof,'block',0,z*.15)
    for(let x=-w/2+.55;x<w/2;x+=4) {
      m.box(x,h/2,z*(d/2-.4),.2,h,.23,open?'#576064':ivory)
      if(!open) m.box(x+1.35,h*.52,z*(d/2-1.65),2.2,1.65,.23,blue)
    }
  }
}

export function buildings(m: Model):void {
  m.local(-47,-62,0,()=>wing(m,106,4,true,true))
  m.local(46,-59,0,()=>wing(m,80,4,true))
  m.local(5,-9,-rect,()=>wing(m,68,4,true))
  m.local(32,-16,-rect,()=>wing(m,53,4,true))
  m.local(-87,-13,rect,()=>wing(m,68,3,true))
  m.local(80,-16,-rect,()=>covered(m,47,12,6,'#b1c7ce'))
  m.local(57,23,Math.PI,()=>wing(m,63,3,false))
  m.local(-100,61,rect,()=>{
    covered(m,28,10,4.8,'#85a5b4')
    m.sign(0,4.25,5.1,9,1.1,'BVCITS CAFETERIA','#ffffff','#9b4930')
  })
  m.local(-112,18,rect,()=>covered(m,66,9,4,'#7c7872',true))
  m.local(-112,96,rect,()=>covered(m,76,9,4.2,'#a8a6a0'))
  m.local(-91,94,0,()=>covered(m,44,10,4.6,'#cec4b4'))
  m.local(-64,113,rect,()=>covered(m,75,8,3.1,'#829caf',true))
  m.local(-64,50,rect,()=>covered(m,17,8,3.1,'#8598a2',true))
  // Front-facing end of the CSE wing, with an entrance from the courtyard.
  m.sign(5,14.52,25.48,10,1.03,'COMPUTER SCIENCE & ENGINEERING','#ffffff','#245188')
  m.box(-3,3.48,-12,4.1,.28,6.8,ivory)
  m.box(-1.57,1.6,-12,.8,3.2,5.4,'#38444d')
  for(let i=0;i<4;i++) {
    const z=-12+(i-1.5)*1.32
    m.box(-1.98,1.5,z,.08,2.59,1.25,i===0||i===3?'#41677d':'#314f64','glass')
    m.box(-2.02,2.99,z,.08,.27,1.25,'#708fa3','glass')
    m.box(-2.045,1.04,z,.08,.1,1.29,'#b4c7ca')
  }
  for(const s of [-1,1]){
    m.box(-2.15,1.41,-12+s*.17,.07,.65,.055,'#d5e1de','round')
    for(const y of [1.11,1.71]) m.box(-2.08,y,-12+s*.17,.14,.05,.05,'#b9b5a3')
    m.box(-3.2,.46,-12+s*2.27,.82,.84,.82,'#b66542','round')
    for(let j=0;j<6;j++) {
      const a=j*Math.PI/3
      m.box(-3.2+Math.sin(a)*.18,1.15,-12+s*2.27+Math.cos(a)*.18,.28,.98,.24,
        j%2?'#5b8736':'#357743','globe',a,.58)
    }
  }
  m.box(-3.5,.09,-12,3.8,.18,5.8,'#d5c5ae')
  m.box(-2.91,.19,-12,1.2,.05,2.35,'#594e40')
  for(const z of [-15,-9]) m.box(-4.73,1.75,z,.31,3.5,.31,ivory)
  m.sign(-5.09,3.47,-12,6.7,.73,'CSE BLOCK','#ffffff','#174572',-rect)
  for(const s of [-1,1]) {
    m.box(185+6*s,2.41,257,1.4,4.82,1.4,cream)
    m.box(185+6*s,4.78,257,1.8,.27,1.8,trim)
  }
  m.box(185,4.7,257,12,1,1.1,cream)
  m.sign(185,4.7,257.58,11,.84,'BVC INSTITUTE OF TECHNOLOGY & SCIENCE','#372f29','#f7ecda')
}
