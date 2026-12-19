import * as T from 'three'
import { Model } from './model'
import { buildings } from './buildings'
import { landscape } from './landscape'
import { type Place, type Point, drives, paths } from './campus'
import { atDistance, type Route } from './routing'

type Pose = { x:number; z:number; yaw:number; angle:number; range:number; shift:number; rise:number }
type ViewMode = '3d'|'2d'
const clamp = T.MathUtils.clamp
const turn = (angle:number) => Math.atan2(Math.sin(angle),Math.cos(angle))
const north = -Math.PI/2
const defaultYaw = -.47
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const vec = new T.Vector3()
const world = ([x,z]:Point,h=0) => new T.Vector3(x,h,z)

export class CampusView {
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(37,1,.36,4800)
  private renderer?:T.WebGLRenderer
  private flat?:CanvasRenderingContext2D
  private canvas:HTMLCanvasElement
  private resizeObserver:ResizeObserver
  private pose:Pose
  private animation=0
  private pending?:number
  private events=new AbortController()
  private stroll=false
  private track:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>|null=null
  private fingers = new Map<number,Point>()
  private dirty=false
  private focused=false
  private fittedRoute?:Route
  private onUpdate:()=>void
  private onPick:(p:Point)=>void
  mode:ViewMode='3d'

  constructor(canvas:HTMLCanvasElement,onUpdate:()=>void,onPick:(p:Point)=>void) {
    this.canvas=canvas
    this.onUpdate=onUpdate
    this.onPick=onPick
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false})
    if(context) {
      const renderer = this.renderer=new T.WebGLRenderer({canvas,context,antialias:true})
      renderer.shadowMap.enabled=true
      renderer.shadowMap.type=T.PCFSoftShadowMap
      renderer.shadowMap.autoUpdate=false
      renderer.shadowMap.needsUpdate=true
      this.scene.background=new T.Color(0xc0dfed)
      this.scene.fog=new T.FogExp2(0xcde2ec,.00128)
      const sun=new T.DirectionalLight(0xfff0d6,2.42)
      sun.position.set(-130,168,86)
      sun.target.position.set(-15,0,17)
      sun.castShadow=true
      const quality=Math.min(2048,renderer.capabilities.maxTextureSize)
      sun.shadow.mapSize.set(quality,quality)
      Object.assign(sun.shadow.camera,{left:-137,right:137,top:137,bottom:-137,near:1,far:530})
      sun.shadow.normalBias=.09
      sun.shadow.bias=-.00018
      this.scene.add(sun,sun.target,new T.HemisphereLight(0xe4f1ff,0xd3c2aa,1.87))
      const campus = new Model()
      landscape(campus)
      buildings(campus)
      this.scene.add(campus.finish())
      canvas.addEventListener('webglcontextrestored',()=>{
        renderer.shadowMap.needsUpdate=true
        this.draw()
      },{signal:this.events.signal})
    } else {
      this.flat=canvas.getContext('2d')!
      this.mode='2d'
    }
    this.pose=this.home()
    this.listen()
    this.size()
    this.resizeObserver=new ResizeObserver(()=>this.size())
    this.resizeObserver.observe(this.canvas)
  }

  /** A route change can remove the scene without unloading the browser tab. */
  dispose():void {
    if (this.events.signal.aborted) return
    this.events.abort()
    this.resizeObserver.disconnect()
    this.stop()
    if (this.pending!==undefined) cancelAnimationFrame(this.pending)
    this.fingers.clear()
    this.scene.traverse(node=>{
      if (node instanceof T.DirectionalLight) node.dispose()
      if (!(node instanceof T.Mesh)) return
      if (node instanceof T.InstancedMesh) node.dispose()
      node.geometry.dispose()
      const materials:T.Material[]=Array.isArray(node.material)?node.material:[node.material]
      for (const material of materials) {
        if ('map' in material && material.map instanceof T.Texture) material.map.dispose()
        material.dispose()
      }
    })
    this.scene.clear()
    this.track=null
    this.renderer?.dispose()
    this.renderer?.forceContextLoss()
  }

  get available():boolean { return !!this.renderer }
  refreshRoute(route:Route|null):void {
    this.fittedRoute=route??undefined
  }
  get walking():boolean { return this.stroll }
  get width():number {return this.canvas.clientWidth}
  get height():number {return this.canvas.clientHeight}
  get small():boolean {return this.width<=680}
  get bearing():number {return Math.atan2(Math.cos(this.pose.yaw),-Math.sin(this.pose.yaw)*Math.sin(this.pose.angle))}
  get scale():number {return this.height/(2*this.pose.range*Math.tan(this.camera.fov*Math.PI/360))}

  private home():Pose {
    const top=this.mode==='2d'
    const aspect=this.width/this.height
    return {
      x:this.small?-25:-12,z:top?33:3,range:top?Math.max(353,320/aspect):Math.max(204,Math.min(385,294/aspect)),
      angle:top?1.5707:.655,yaw:top?north:(this.small?-.19:defaultYaw),shift:0,rise:this.small?.085:.044,
    }
  }

  private size():void {
    const {width:w,height:h}=this
    if(!w || !h) return
    const pixelRatio=Math.min(devicePixelRatio,2,Math.sqrt(2400000/(w*h)))
    if(this.canvas.width===Math.floor(w*pixelRatio) && this.canvas.height===Math.floor(h*pixelRatio) && this.camera.view) return
    if(this.renderer) {
      this.renderer.setPixelRatio(pixelRatio)
      this.renderer.setSize(w,h,false)
    } else {
      this.canvas.width=w*pixelRatio
      this.canvas.height=h*pixelRatio
      this.flat!.setTransform(pixelRatio,0,0,pixelRatio,0,0)
    }
    if(!this.dirty&&!this.focused&&!this.stroll) this.pose=this.home()
    else if(this.focused) Object.assign(this.pose,this.padding())
    if (this.focused && this.fittedRoute && !this.stroll) {
      this.fit(this.fittedRoute,0)
    } else this.draw()
  }

  private space() {
    const root=this.canvas.closest('#campus-scene')!
    const panel=root.querySelector<HTMLElement>('#detail')!
    const top=root.querySelector('header')!.offsetHeight
    const bottom=this.small?Math.min(this.height*.54,345,panel.clientHeight):52
    const left=this.small?0:panel.offsetWidth+panel.offsetLeft
    const right=this.small?0:70
    return {w:this.width-left-right,h:Math.max(110,this.height-top-bottom),
      shift:(left-right)/(2*this.width),rise:(top-bottom)/(2*this.height)}
  }
  private padding():Pick<Pose,'shift'|'rise'> {
    const {shift,rise}=this.space()
    return {shift,rise}
  }
  project([x,y,z]:[number,number,number]):Point {
    vec.set(x,y,z).project(this.camera)
    return [(vec.x+1)*this.width/2,(1-vec.y)*this.height/2]
  }

  private groundAt(x:number,y:number):Point {
    vec.set(x*2/this.width-1,1-y*2/this.height,.5).unproject(this.camera)
    const pos=this.camera.position
    vec.sub(pos).multiplyScalar(-pos.y/vec.y).add(pos)
    return [vec.x,vec.z]
  }

  private draw():void {
    if(this.scene.fog instanceof T.FogExp2) this.scene.fog.density=this.stroll?.0023:Math.min(.00122,.24/this.pose.range)
    if (!this.stroll) {
      const {x,z,yaw,angle,range,shift,rise}=this.pose
      const r=range*Math.cos(angle)
      const height=this.mode==='3d'?3:0
      this.camera.position.set(x+r*Math.sin(yaw),height+range*Math.sin(angle),z+r*Math.cos(yaw))
      this.camera.lookAt(x,height,z)
      const {width:w,height:h}=this
      this.camera.setViewOffset(w,h,-shift*w,-rise*h,w,h)
    }
    this.camera.updateMatrixWorld()
    if (this.renderer) this.renderer.render(this.scene,this.camera)
    else this.drawFlat(this.flat!)
    this.onUpdate()
  }

  // Lightweight floor plan for browsers with WebGL disabled.
  private drawFlat(c:CanvasRenderingContext2D):void {
    c.fillStyle='#b9dca8'
    c.fillRect(0,0,this.width,this.height)
    c.lineCap='round'
    c.lineJoin='round'
    for(const road of [...drives,...paths]){
      c.beginPath()
      for(const [x,z] of road) c.lineTo(...this.project([x,0,z]))
      c.lineWidth=(drives.includes(road)?9:3)*this.scale
      c.strokeStyle='#fff7ed'
      c.stroke()
    }
    for(const [x,z,w,d] of [[-47,-62,106,13],[46,-59,81,13],[5,-9,13,68],[32,-16,13,53],[-87,-13,13,68],
      [80,-16,13,47],[57,23,63,13],[-64,113,8,75],[-100,61,10,28],[-91,94,44,10],[-15,90,50,107]]) {
      const [a,b]=this.project([x+w/2,0,z-d/2])
      c.fillStyle=d===107?'#91c977':'#ede3cc'
      c.strokeStyle='#82786a'
      c.lineWidth=1
      c.fillRect(a,b,d*this.scale,w*this.scale)
      c.strokeRect(a,b,d*this.scale,w*this.scale)
    }
  }

  private invalidate():void {
    if(this.pending!==undefined) return
    this.pending=requestAnimationFrame(()=>{this.pending=undefined;this.draw()})
  }
  private stop():void {
    cancelAnimationFrame(this.animation)
    this.dirty=true
  }
  private fly(goal:Pose,duration=630):void {
    this.stop()
    this.stroll=false
    const from=this.pose, start=performance.now()
    const tick=(ms:number)=>{
      const t=reduced()||!duration?1:Math.min(1,Math.max(0,(ms-start)/duration))
      const k=t*t*(3-2*t)
      const mix=(a:number,b:number)=>a+(b-a)*k
      this.pose={x:mix(from.x,goal.x),z:mix(from.z,goal.z),range:mix(from.range,goal.range),
        angle:mix(from.angle,goal.angle),yaw:from.yaw+turn(goal.yaw-from.yaw)*k,
        shift:mix(from.shift,goal.shift),rise:mix(from.rise,goal.rise)}
      this.draw()
      if(t<1) this.animation=requestAnimationFrame(tick)
    }
    this.animation=requestAnimationFrame(tick)
  }

  reset():void {
    this.focused=false
    this.fittedRoute=undefined
    this.fly(this.home())
    this.dirty=false
  }
  setMode(mode:ViewMode):void {
    if(this.stroll || !this.renderer) return
    this.mode=mode
    this.reset()
  }
  focus(point:Point,range=85,panel=true):void {
    this.focused=panel
    this.fittedRoute=undefined
    this.fly({...this.home(),x:point[0],z:point[1],range,angle:this.mode==='3d'?.76:1.5707,
      ...(panel?this.padding():{shift:0,rise:0})})
  }
  select(p:Place):void {
    this.focus([p.pin[0],p.pin[2]],this.small?154:114)
  }
  fit(route:Route,duration=630):void {
    this.focused=true
    this.fittedRoute=route
    const pose = this.home()
    if(this.mode==='3d') {
      pose.angle=.98
      pose.yaw=-.68
    }
    const xAxis=route.points.map(p=>p[0]), zAxis=route.points.map(p=>p[1])
    const mid=(a:number[]) => (Math.max(...a)+Math.min(...a))/2
    pose.x=mid(xAxis)
    pose.z=mid(zAxis)
    const {w,h}=this.space()
    if (this.mode==='3d' && h>w*1.03 && route.length>135) pose.yaw=.53
    const span=Math.tan(this.camera.fov*Math.PI/360)*2
    let range=78
    for (const [px,pz] of route.points) {
      const x=px-pose.x, z=pz-pose.z
      const horizontal=x*Math.cos(pose.yaw)-z*Math.sin(pose.yaw)
      const depth=x*Math.sin(pose.yaw)+z*Math.cos(pose.yaw)
      const vertical=depth*Math.sin(pose.angle)
      const zoom=Math.max((Math.abs(horizontal)+6)*this.height/w,(Math.abs(vertical)+10)*this.height/h)
      range=Math.max(range,2.4*zoom/span+depth*Math.cos(pose.angle))
    }
    this.fly({...pose,...this.padding(),range},duration)
  }
  zoom(delta:number):void {
    if(this.stroll) return
    this.fly({...this.pose,range:clamp(this.pose.range*delta,25,3200)},240)
  }
  alignNorth():void { this.fly({...this.pose,yaw:north}) }

  /** Ground-level ribbon is depth tested. Aerial navigation uses a separate screen-space line. */
  ribbon(route:Route|null):void {
    if(this.track) {
      this.scene.remove(this.track)
      this.track.geometry.dispose()
      this.track.material.dispose()
      this.track=null
    }
    if(!route || !this.renderer) return
    const vertices:number[]=[]
    for(let i=1;i<route.points.length;i++){
      const a=world(route.points[i-1],.09)
      const b=world(route.points[i],.09)
      const normal=b.clone().sub(a).normalize().cross(new T.Vector3(0,1,0)).multiplyScalar(.49)
      for (const [v,f] of [[a,1],[a,-1],[b,-1],[a,1],[b,-1],[b,1]] as const)
        vertices.push(...v.clone().addScaledVector(normal,f).toArray())
      for(let k=0;k<16;k++) {
        vertices.push(...b.toArray())
        for(const angle of [k*Math.PI/8,(k+1)*Math.PI/8])
          vertices.push(b.x+.49*Math.cos(angle),b.y,b.z+.49*Math.sin(angle))
      }
    }
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    this.track=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x1366fb,side:T.DoubleSide}))
    this.scene.add(this.track)
  }
  walk(route:Route,metres:number,lookOffset=0):void {
    if(!route.length) return
    this.stop()
    this.stroll=true
    this.camera.clearViewOffset()
    this.camera.fov=72
    this.camera.updateProjectionMatrix()
    // Ease to a standstill a few paces from the facade so its doorway is still in view.
    const stop=Math.min(route.length*.45,4.8)
    const cameraAt=metres*(1-stop/route.length)
    const here=world(atDistance(route,cameraAt),1.72)
    const dir=world(atDistance(route,cameraAt+4)).sub(world(atDistance(route,cameraAt-1))).normalize()
    dir.applyAxisAngle(new T.Vector3(0,1,0),lookOffset)
    this.camera.position.copy(here)
    this.camera.lookAt(here.clone().addScaledVector(dir,6).add(new T.Vector3(0,-.35+Math.max(0,metres/route.length-.85)*5,0)))
    this.draw()
  }
  leaveWalk():void {
    this.ribbon(null)
    this.camera.fov=37
    this.stroll=false
    this.draw()
  }

  private pan(dx:number,dy:number):void {
    const {yaw,angle}=this.pose
    const across=dx/this.scale,along=dy/(this.scale*Math.sin(angle))
    this.pose.x=clamp(this.pose.x-across*Math.cos(yaw)-along*Math.sin(yaw),-145,220)
    this.pose.z=clamp(this.pose.z+across*Math.sin(yaw)-along*Math.cos(yaw),-95,270)
  }
  private listen():void {
    const c=this.canvas
    const {signal}=this.events
    c.addEventListener('contextmenu',e=>e.preventDefault(),{signal})
    c.addEventListener('pointerdown',e=>{
      if(this.stroll) return
      this.stop()
      this.fingers.set(e.pointerId,[e.clientX,e.clientY])
      c.setPointerCapture(e.pointerId)
      this.moved=this.fingers.size>1 || e.button!==0
    },{signal})
    c.addEventListener('pointermove',e=>{
      const p=this.fingers.get(e.pointerId)
      if(!p || this.stroll) return
      const dx=e.clientX-p[0],dy=e.clientY-p[1]
      if(!this.moved && Math.hypot(dx,dy)<4) return
      this.moved=true
      const other=[...this.fingers.values()].find(q=>q!==p)
      if(other) {
        const x=p[0]-other[0],z=p[1]-other[1]
        this.pose.range=clamp(this.pose.range*Math.hypot(x,z)/Math.max(1,Math.hypot(x+dx,z+dy)),25,3200)
        if(this.mode==='3d') this.pose.yaw+=turn(Math.atan2(z+dy,x+dx)-Math.atan2(z,x))
      } else if ((e.buttons===2||e.shiftKey)&&this.mode==='3d') {
        this.pose.yaw-=dx*.006
        this.pose.angle=clamp(this.pose.angle+dy*.005,.26,1.51)
      } else this.pan(dx,dy)
      this.fingers.set(e.pointerId,[e.clientX,e.clientY])
      this.invalidate()
    },{signal})
    c.addEventListener('pointerup',e=>{
      if (!this.moved&&this.fingers.has(e.pointerId)&&!this.stroll) this.onPick(this.groundAt(e.clientX,e.clientY))
      this.fingers.delete(e.pointerId)
    },{signal})
    c.addEventListener('lostpointercapture',e=>this.fingers.delete(e.pointerId),{signal})
    c.addEventListener('wheel',e=>{
      e.preventDefault()
      if(this.stroll) return
      this.stop()
      this.pose.range=clamp(this.pose.range*Math.exp(clamp(e.deltaY,-250,250)*.0014),25,3200)
      this.invalidate()
    },{signal,passive:false})
    c.addEventListener('keydown',e=>{
      if(this.stroll) return
      if(e.key==='+'||e.key==='=') this.zoom(.75)
      else if(e.key==='-') this.zoom(1.33)
      else if(e.key==='Home') this.reset()
      else if(e.key.startsWith('Arrow')) {
        this.stop()
        const x=Number(e.key==='ArrowLeft')-Number(e.key==='ArrowRight')
        const z=Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown')
        if(e.shiftKey&&this.mode==='3d'){
          this.pose.yaw+=x*.16
          this.pose.angle=clamp(this.pose.angle+z*.1,.26,1.51)
        } else this.pan(x*42,z*42)
        this.invalidate()
      } else return
      e.preventDefault()
    },{signal})
  }
  private moved=false
}
