import * as T from 'three'
import type { Point } from './campus'

type Color = T.ColorRepresentation
type Part = { pose:T.Matrix4; color:Color }
type Primitive = 'block'|'round'|'roof'|'globe'|'glass'|'panels'
export function surface(width:number, height:number): CanvasRenderingContext2D {
  const c = document.createElement('canvas')
  c.width=width
  c.height=height
  return c.getContext('2d',{willReadFrequently:true})!
}
export function texture(ctx:CanvasRenderingContext2D):T.CanvasTexture {
  const t = new T.CanvasTexture(ctx.canvas)
  t.colorSpace=T.SRGBColorSpace
  t.anisotropy=4
  return t
}

function pvCells(): T.Texture {
  const c=surface(1024,256)
  c.fillStyle='#c5caca'
  c.fillRect(0,0,1024,256)
  for(let x=0;x<1024;x+=64) {
    for(let y=0;y<256;y+=128) {
      c.fillStyle=(x+y)%192 ? '#243b57' : '#344e68'
      c.fillRect(x+1,y+2,62,124)
      c.fillStyle='#627488'
      for(let i=1;i<6;i++) c.fillRect(x+i*10.6,y+2,.9,124)
      for(let i=1;i<12;i++) c.fillRect(x+1,y+i*10.6,62,.9)
    }
  }
  return texture(c)
}

/** Batch campus details by shared geometry, even across rotated building wings. */
export class Model {
  parent = new T.Group()
  private frame = new T.Matrix4()
  private batches = new Map<Primitive,Part[]>()
  private seed = 729
  random = ():number => (this.seed=this.seed*16807%2147483647)/2147483647

  local(x:number, z:number, yaw:number, build:()=>void):void {
    const previous=this.frame
    this.frame=previous.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x,0,z))
    build()
    this.frame=previous
  }

  box(x:number,y:number,z:number,w:number,h:number,d:number,color:Color,kind:Primitive='block',yaw=0,tilt=0):void {
    const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt,yaw,0,'YXZ'))
      .scale(new T.Vector3(w,h,d)).setPosition(x,y,z).premultiply(this.frame)
    if(!this.batches.has(kind)) this.batches.set(kind,[])
    this.batches.get(kind)!.push({pose,color})
  }

  rod(a:Point,b:Point,y:number,h:number,width:number,color:Color):void {
    this.box((a[0]+b[0])/2,y,(a[1]+b[1])/2,width,h,Math.hypot(b[0]-a[0],b[1]-a[1]),color,
      'block',Math.atan2(b[0]-a[0],b[1]-a[1]))
  }

  sign(x:number,y:number,z:number,w:number,h:number,label:string,color:string,bg:string,yaw=0):void {
    const ctx=surface(1024,Math.round(1024*h/w))
    ctx.fillStyle=bg
    ctx.fillRect(0,0,1024,ctx.canvas.height)
    ctx.fillStyle=color
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='bold '+Math.round(ctx.canvas.height*.68)+'px Arial'
    ctx.fillText(label,512,ctx.canvas.height*.53,983)
    const plane = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture(ctx)}))
    plane.position.set(x,y,z)
    plane.rotation.y=yaw
    plane.applyMatrix4(this.frame)
    this.parent.add(plane)
  }

  finish():T.Group {
    const geometries: Record<Primitive,T.BufferGeometry> = {
      block:new T.BoxGeometry(), round:new T.CylinderGeometry(.5,.5,1,16),
      roof:new T.CylinderGeometry(.18,.5,1,8), globe:new T.SphereGeometry(.5,10,8),
      glass:new T.BoxGeometry(), panels:new T.BoxGeometry(),
    }
    for (const [kind,parts] of this.batches) {
      const material = kind==='glass' ? new T.MeshPhongMaterial({shininess:32,specular:0x455566})
        : new T.MeshLambertMaterial({map:kind==='panels'?pvCells():null})
      const mesh = new T.InstancedMesh(geometries[kind],material,parts.length)
      parts.forEach(({pose,color},i)=>{
        mesh.setMatrixAt(i,pose)
        mesh.setColorAt(i,new T.Color(color))
      })
      mesh.castShadow=true
      mesh.receiveShadow=true
      this.parent.add(mesh)
    }
    return this.parent
  }
}
