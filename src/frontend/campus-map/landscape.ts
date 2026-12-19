import * as T from 'three'
import { drives, paths, type Point } from './campus'
import { addFoliage, type Plant } from './foliage'
import { Model, surface, texture } from './model'
import { nearestPath } from './routing'

/** Paint a metre-scaled surface once, including the very same paths used by the router. */
function ground(m:Model):void {
  const resolution=2048
  const ctx=surface(resolution,resolution)
  const rand = m.random
  ctx.fillStyle='#476640'
  ctx.fillRect(0,0,resolution,resolution)
  const pixels=resolution/512
  ctx.translate(256*pixels,206*pixels)
  ctx.scale(pixels,pixels)
  const lawn=(x:number,z:number,w:number,h:number,r:number,fill:string):void=>{
    ctx.fillStyle=fill
    ctx.beginPath()
    ctx.roundRect(x,z,w,h,r)
    ctx.fill()
  }
  const stroke=(points:Point[],width:number,color:string):void=>{
    ctx.beginPath()
    ctx.lineWidth=width
    ctx.strokeStyle=color
    for(const p of points) ctx.lineTo(...p)
    ctx.stroke()
  }
  const ellipse=(x:number,z:number,w:number,h:number,color:string):void=>{
    ctx.beginPath()
    ctx.ellipse(x,z,w,h,0,0,2*Math.PI)
    ctx.fillStyle=color
    ctx.fill()
  }
  ctx.lineJoin='round'
  ctx.lineCap='round'
  lawn(-124,-75,218,242,8,'#819749')
  lawn(-81,-49,174,88,4,'#91af55')
  lawn(-119,36,62,111,2,'#afa07b')
  lawn(-40,35,52,117,3,'#92ac57')
  for(let i=0;i<11;i++) lawn(-39+4.5*i,36,2.25,115,.2,'#ffffff0d')
  lawn(23,79,25,71,2,'#bfab83')
  lawn(35,37,51,32,12,'#557b72')
  lawn(37,39,47,27,9,'#34626b')
  lawn(-132,-150,66,52,16,'#345b64')
  for(let i=0;i<18000;i++) {
    const x=rand()*330-150,z=rand()*340-110
    ellipse(x,z,rand()*3+.2,rand()*2+.3,rand()>.56?'#19391b0c':'#f6d8900d')
  }
  // Pale stone borders keep the walks readable in canopy shadows.
  for(const p of paths) {
    stroke(p,3.72,'#6c753e')
    stroke(p,3.28,'#eee0c3')
    stroke(p,2.72,'#c89878')
  }
  for(let i=0;i<drives.length;i++){
    const p=drives[i], w=i===2||i===3?6.8:i===5?6:9.5
    stroke(p,w+1.3,'#746e52')
    stroke(p,w+.94,'#eee3c8')
    stroke(p,w,i===0||i===5?'#928d7f':'#d9b397')
  }
  ellipse(-47,3,9,9,'#dfb99a')
  ellipse(-47,3,3.25,3.25,'#ece1c2')
  ellipse(-47,3,2.88,2.88,'#679435')
  ctx.setLineDash([2.2,2])
  stroke(drives[0],.15,'#eae5cf')
  ctx.setLineDash([])
  for(const s of [-1,1]) stroke([[-47+s*4.25,155],[-47+s*4.25,12]],.16,'#fcf2d9')
  for(let i=0;i<10;i++) {
    lawn(-51+i*.84,34,.44,2.6,0,'#fffbeebf')
    lawn(-51+i*.84,147,.44,3.2,0,'#fffbeebf')
  }
  // Garden paths, boundary marking and wicket strip.
  for(const [x,z,r] of [[-27,9,10],[-61,-23,7]]){
    ellipse(x,z,r,r,'#f0ceaa')
    ellipse(x,z,r-1.55,r-1.55,'#7fa346')
    ellipse(x,z,r*.4,r*.4,'#6a9034')
  }
  ctx.strokeStyle='#e0d9a3'
  ctx.lineWidth=.22
  ctx.beginPath()
  ctx.ellipse(-14,90,23,47,0,0,2*Math.PI)
  ctx.stroke()
  lawn(-16,79,3.4,22,.1,'#c5b379')
  for(const z of [80,100]) stroke([[-16.3,z],[-12.35,z]],.17,'#faf4e5')
  // Baked soft contact shading also works with realtime shadows switched off.
  for(const [x,z,w,d] of [[-47,-62,106,13],[46,-59,81,13],[5,-9,13,68],[32,-16,13,53],[-87,-13,13,68],
    [80,-16,13,47],[57,23,63,13],[-64,113,8,75],[-100,61,10,28],[-91,94,44,10]]) {
    for(let i=0;i<17;i++) {
      const a=i*.23
      lawn(x-w/2-a,z-d/2-a,w+a*2,d+a*2,a,'#282a200c')
    }
  }
  // Fine gravel and grass variation. Only the small tile is generated one texel at a time.
  const noise=surface(512,512)
  const img=noise.createImageData(512,512)
  for(let i=0;i<img.data.length;i+=4) {
    const v=rand()<.52?0:255
    img.data[i]=img.data[i+1]=img.data[i+2]=v
    img.data[i+3]=rand()*39
  }
  noise.putImageData(img,0,0)
  ctx.resetTransform()
  ctx.fillStyle=ctx.createPattern(noise.canvas,'repeat')!
  ctx.fillRect(0,0,resolution,resolution)
  const mesh=new T.Mesh(new T.PlaneGeometry(512,512),new T.MeshLambertMaterial({map:texture(ctx)}))
  mesh.rotation.x=-Math.PI/2
  mesh.position.z=50
  mesh.receiveShadow=true
  m.parent.add(mesh)
  paving(m)
  const surround=new T.Mesh(new T.PlaneGeometry(3200,3200),new T.MeshLambertMaterial({color:0x567841}))
  surround.rotation.x=-Math.PI/2
  surround.position.y=-.15
  m.parent.add(surround)
}

/** Separate high-frequency detail remains sharp at eye level without a very large ground texture. */
function paving(m:Model):void {
  const pavers=surface(256,256)
  for(let row=0;row<8;row++) {
    for(let col=-1;col<5;col++) {
      const x=col*64+(row%2)*32
      const y=row*32
      pavers.fillStyle='#58392560'
      pavers.fillRect(x,y,64,32)
      pavers.fillStyle=['#ffeddb60','#f5cda855','#e4b19968','#f8dfc044'][(col+row*3+6)%4]
      pavers.fillRect(x+1,y+1,62,30)
      pavers.fillStyle='#ffead77a'
      pavers.fillRect(x+1,y+1,62,1)
    }
  }
  const map=texture(pavers)
  map.wrapS=map.wrapT=T.RepeatWrapping
  const vertices:number[]=[],uv:number[]=[]
  for(const walk of [...paths,...drives.slice(1,5)]) {
    const width=paths.includes(walk)?2.68:walk===drives[2]||walk===drives[3]?6.72:9.36
    for(let i=1;i<walk.length;i++) {
      const [x,z]=walk[i-1], [x2,z2]=walk[i]
      const dx=x2-x,dz=z2-z,len=Math.hypot(dx,dz)
      for(const [s,t] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]) {
        const shift=s*width/2
        vertices.push(x+dx*t+dz*shift/len,.018,z+dz*t-dx*shift/len)
        uv.push(shift/1.6,t*len/1.6)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const overlay=new T.Mesh(geo,new T.MeshBasicMaterial({
    map,transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide
  }))
  m.parent.add(overlay)
}

function garden(m: Model):void {
  const plants:Plant[]=[]
  const rand=m.random
  function plant(x:number,z:number,height:number,kind:Plant['kind']='palm'):void {
    if(kind!=='grove' && nearestPath([x,z]).offset<1.85) return
    plants.push({x,z,height,kind})
  }
  for(let x=-244;x<235;x+=7.6) {
    for(let z=-201;z<300;z+=7.6) {
      if (x>-132&&x<98&&z>-77&&z<167) continue
      if (x>160&&x<198&&z>=140 || x>87&&x<=160&&z>143&&z<171 || x<-66&&x>-137&&z>-154&&z< -91) continue
      plant(x+rand()*4,z+rand()*5,10+rand()*11,'grove')
    }
  }
  for(const s of [-1,1]) {
    for(let z=14;z<154;z+=10.9) plant(-47+s*7,z+rand(),10+4*rand())
    for(let z=-38;z< -4;z+=8) plant(-47+s*7.8,z,10+rand()*5)
    for(let z=-38;z<28;z+=8.7) {
      if(s===1 && Math.abs(z+12)>3) {
        plant(-9,z,9+rand()*6)
        plant(-77,z,9+rand()*5)
      }
      plant(17+s*4,z,9+rand()*4)
    }
    for(let z=42;z<141;z+=16) {
      const x=-47+s*6.1
      m.box(x,2.51,z,.12,5,.12,'#384044','round')
      m.box(x,5,z,.52,.54,.52,'#fdf6d9','globe')
      m.box(x,5.3,z,.68,.22,.68,'#393c3a','roof')
    }
    for(let z=-34;z<=-6;z+=1.6) plant(-47+s*5.8,z,1.22+rand()*.3,'shrub')
  }
  for(const [x1,z1,x2,z2,n] of [[-37,-39,-19,-20,10],[-71,-39,-58,-26,6],[-69,6,-58,24,7],
    [-34,2,-17,23,5],[43,-39,68,-21,8],[43,-8,69,9,6],[31,73,77,75,6],[42,89,76,147,15],
    [-117,-61,-101,18,19],[-121,34,-118,151,13],[98,-59,111,160,23],[-95,26,-80,43,4]]) {
    for(let i=0;i<n;i++) plant(x1+rand()*(x2-x1),z1+rand()*(z2-z1),6+rand()*8,rand()>.62?'palm':'tree')
  }
  for(let z=36;z<148;z+=8.6) plant(79+rand(),z,11+rand()*5,'grove')
  for(let x=-118;x<95;x+=6) plant(x,-73,10+rand()*6,'tree')
  for(let z=40;z<154;z+=11.6) plant(11.6,z,9+rand()*3.5)
  for(let x=-39;x<=9;x+=9) plant(x,152,11+rand()*2)
  for(const [x,z,r] of [[-27,9,7.6],[-61,-23,4.8]]) {
    for(let i=0;i<28;i++) {
      const a=i*Math.PI/14, X=x+Math.sin(a)*r, Z=z+Math.cos(a)*r
      plant(X,Z,1.4,'shrub')
      for(let j=0;j<4;j++) m.box(X+rand()-.5,1.1+rand()*.28,Z+rand()-.5,.28,.21,.27,
        i%3===0?'#fb9d4b':'#dd4758','globe')
    }
  }
  addFoliage(m.parent,plants)
}

function bus(m:Model):void {
  const body='#f5ae19'
  m.box(0,1.79,0,2.66,2.55,10.8,body)
  m.box(0,3.09,0,2.61,.13,10.74,'#ffcf56')
  m.box(0,2.27,0,2.71,1.21,10.94,'#1f323a','glass')
  m.box(0,.88,0,2.71,.17,10.94,'#5a4332')
  for (const s of [-1,1]) {
    for(let z=-5.34;z<5.6;z+=1.18) m.box(1.37*s,2.25,z,.06,1.31,.1,body)
    for(const z of [-3.61,3.44]) {
      m.box(1.34*s,.53,z,1.06,1.04,.57,'#282b2e','globe',Math.PI/2)
      m.box(1.58*s,.56,z,.13,.52,.52,'#9a9a89','globe')
    }
    m.box(.89*s,1.19,5.44,.47,.3,.1,'#fff3c4')
    m.box(.75*s,2.93,5.44,1.3,.22,.09,body)
  }
  m.box(0,.62,5.46,2.68,.29,.16,'#343537')
  m.box(0,1.1,5.45,.83,.46,.13,'#393b36')
  m.box(0,3.21,1.2,1,.14,1.5,'#f2da95')
}

function landmarks(m:Model):void {
  const box=m.box.bind(m)
  for(let i=0;i<9;i++) m.local(29+m.random()*.75,91+i*6,Math.PI/2+m.random()*.07,bus.bind(null,m))
  m.local(10,47,-.12,bus.bind(null,m))
  for(let i=0;i<5;i++) {
    const side=3.4-i*.44
    box(-47,i*.22+.11,3,side,.22,side,i%2?'#8f4635':'#de9b75')
  }
  box(-47,1.79,3,1.57,1.54,1.57,'#503e38')
  box(-47,2.67,3,1.83,.22,1.83,'#f0dab4')
  box(-47,1.8,3.81,.92,.77,.04,'#d6a545')
  const bronze='#bf8330'
  for(const s of [-1,1]){
    box(-47+s*.21,3.22,3,.33,1.04,.39,bronze,'round')
    box(-47+s*.4,4.07,3,.23,.97,.33,bronze,'globe')
  }
  box(-47,4,3,.9,1.34,.59,bronze,'globe')
  box(-47,4.87,3,.52,.68,.53,bronze,'globe')
  // Boundary walls, benches, and low hedges.
  for(let z=-67;z<=155;z+=4) {
    box(94,.91,z,.26,1.84,4.04,'#d9bc91')
    box(94,1,z,.54,2,.54,'#faf2dc')
  }
  for (const z of [-30,-19,-9,18]) for(const s of [-1,1]) {
    const x=-47+s*6.48
    box(x,.54,z,.58,.15,2.3,'#9e5335')
    box(x+s*.27,.89,z,.11,.63,2.3,'#ad6037')
    for (const off of [-.76,.76]) box(x,.27,z+off,.42,.54,.16,'#515c5c')
  }
  for(const x of [-38.6,-55.4]) for(let z=42;z<150;z+=4.2) {
    if(Math.abs(z-61)>5 && Math.abs(z-130)>5 && Math.abs(z-88)>5) box(x,.47,z,1.04,.95,4.1,'#608631')
  }
}

export function landscape(m:Model):void {
  ground(m)
  landmarks(m)
  garden(m)
}
