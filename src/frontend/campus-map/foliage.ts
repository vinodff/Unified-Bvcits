import * as THREE from 'three'

export type Plant = {
  x: number
  z: number
  height: number
  kind: 'palm' | 'tree' | 'shrub' | 'grove'
}

const TAU = Math.PI * 2
type Random = () => number

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const image = document.createElement('canvas')
  image.width = width
  image.height = height
  return image.getContext('2d',{willReadFrequently:true})!
}

function texture(ctx: CanvasRenderingContext2D): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(ctx.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// The leaflets are individually curved and split. One texture is shared across
// the curved near fronds and the much smaller distant crowns.
function palmLeaf(rng: Random): CanvasRenderingContext2D {
  const ctx = canvas(1024, 384)
  for (const side of [-1, 1]) {
    for (let x = 50; x < 989; x += 7 + rng() * 6) {
      const t = x / 1024
      const width = (0.75 + 0.25 * rng()) * Math.pow(Math.sin(t * Math.PI), 0.56)
      const tip = Math.min(1022, x + (65 + 120 * t) * width)
      const dy = side * width * 190
      const spread = 7 + 10 * rng()
      const light = 55 + 35 * rng() + side * 5
      ctx.fillStyle = `hsl(65 15% ${light}%)`
      ctx.beginPath()
      ctx.moveTo(x, 192)
      ctx.quadraticCurveTo(x + 11, 192 + 0.54 * dy, tip, 192 + dy)
      ctx.quadraticCurveTo(x + 20 + spread, 192 + 0.54 * dy, x + spread, 192)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,220,.35)'
      ctx.beginPath()
      ctx.moveTo(x + spread * 0.6, 192)
      ctx.quadraticCurveTo(x + 23, 192 + 0.54 * dy, tip, 192 + dy)
      ctx.stroke()
    }
  }
  ctx.fillStyle = '#f0e2a1'
  ctx.beginPath()
  ctx.moveTo(0, 183)
  ctx.lineTo(1024, 192)
  ctx.lineTo(0, 201)
  ctx.fill()
  return ctx
}

function groveCrown(leaf: HTMLCanvasElement, rng: Random): THREE.CanvasTexture {
  const ctx = canvas(512, 512)
  ctx.translate(256, 256)
  for (let i = 0; i < 24; i++) {
    ctx.rotate(2.4 + rng() * 0.18)
    const length = (i < 17 ? 192 : 122) + rng() * 62
    ctx.drawImage(leaf, 0, -54, length, 108)
  }
  return texture(ctx)
}

function leaves(rng: Random): THREE.CanvasTexture {
  const ctx = canvas(512, 512)
  for (let i = 0; i < 145; i++) {
    const a = i * 2.4
    const r = 185 * Math.sqrt(rng())
    const cx = 256 + r * Math.cos(a)
    const cy = 256 + r * Math.sin(a)
    const shade = 49 + rng() * 34
    for (let j = 0; j < 32; j++) {
      const d = rng() * 52
      const b = rng() * TAU
      ctx.fillStyle = `hsl(65 12% ${shade + 16 * rng()}%)`
      ctx.beginPath()
      ctx.ellipse(cx + Math.cos(b) * d, cy + Math.sin(b) * d, 9 + rng() * 10, 5 + rng() * 6, b, 0, TAU)
      ctx.fill()
    }
  }
  return texture(ctx)
}

function bark(rng: Random): THREE.CanvasTexture {
  const ctx = canvas(128, 1024)
  ctx.fillStyle = '#dbcebb'
  ctx.fillRect(0, 0, 128, 1024)
  for (let i = 0; i < 1024; i += 6 + rng() * 7) {
    ctx.lineWidth = 1 + rng() * 3
    ctx.strokeStyle = 'rgba(62,49,38,.57)'
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.quadraticCurveTo(64, i + 5 - rng() * 10, 128, i)
    ctx.stroke()
  }
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,250,240,.25)' : 'rgba(67,65,54,.29)'
    ctx.fillRect(rng() * 128, rng() * 1024, rng() * 9, rng() * 5)
  }
  return texture(ctx)
}

function shade(): THREE.CanvasTexture {
  const ctx = canvas(64, 64)
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(19,31,11,.55)')
  gradient.addColorStop(0.45, 'rgba(19,31,11,.28)')
  gradient.addColorStop(1, 'rgba(19,31,11,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  return texture(ctx)
}

function frondGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 0.39, 6, 2)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 0.5
    const z = -p.getY(i)
    p.setXYZ(i, x, x * (1 - x) * 1.1 - Math.abs(z) * (0.32 + x * 0.5), z)
  }
  geo.computeVertexNormals()
  return geo
}

function crownGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2)
  geo.attributes.position.setY(0, 0.62)
  geo.computeVertexNormals()
  return geo
}

const lean = 0.055
function palmTrunk(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.011, 0.018, 1, 8, 8, true).translate(0, 0.5, 0)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const flare = y === 0 ? 1.45 : 1
    p.setXYZ(i, p.getX(i) * flare + lean * y * (2 - y), y, p.getZ(i) * flare)
  }
  geo.computeVertexNormals()
  return geo
}

class Batch {
  private matrices: THREE.Matrix4[] = []
  private colors: THREE.Color[] = []

  private geometry: THREE.BufferGeometry
  private material: THREE.Material
  private casts: boolean

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, casts = true) {
    this.geometry = geometry
    this.material = material
    this.casts = casts
  }

  add(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation,
      yaw = 0, elevation = 0, twist = 0): void {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(twist, yaw, elevation, 'YZX'))
    matrix.scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z)
    this.matrices.push(matrix)
    this.colors.push(new THREE.Color(color))
  }

  mount(parent: THREE.Group): void {
    if (!this.matrices.length) return
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, this.matrices.length)
    this.matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, this.colors[i])
    })
    mesh.castShadow = this.casts
    mesh.receiveShadow = !this.material.transparent
    parent.add(mesh)
  }
}

function foliageMaterial(map: THREE.Texture): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.29 })
}

/** Populate one static, metre-scale campus, batching geometry across all plants. */
export function addFoliage(parent: THREE.Group, plants: Plant[]): void {
  let seed = 113
  const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const leaf = palmLeaf(rng)
  const palms = new Batch(palmTrunk(), new THREE.MeshLambertMaterial({ map: bark(rng) }))
  const fronds = new Batch(frondGeometry(), foliageMaterial(texture(leaf)))
  const fruit = new Batch(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial())
  const branch = new Batch(new THREE.CylinderGeometry(0.55, 1, 1, 6, 1, true), new THREE.MeshLambertMaterial())
  const crowns = new Batch(crownGeometry(), foliageMaterial(leaves(rng)))
  const distant = new Batch(crownGeometry(), foliageMaterial(groveCrown(leaf.canvas, rng)), false)
  const stems = new Batch(new THREE.CylinderGeometry(0.11, 0.2, 1, 4, 1, true), new THREE.MeshLambertMaterial(), false)
  const shadows = new Batch(new THREE.PlaneGeometry().rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shade(), transparent: true, depthWrite: false }), false)

  for (const { x, z, height: h, kind } of plants) {
    const yaw = TAU * rng()
    const shadeSize = h * (kind === 'palm' ? 0.4 : 1.1)
    shadows.add(x, 0.035, z, shadeSize, 1, shadeSize, 0xffffff)
    if (kind === 'grove') {
      const r = h * (0.34 + rng() * 0.12)
      stems.add(x, h * 0.42, z, 1, h * 0.84, 1, 0x736149)
      distant.add(x, h * 0.64, z, r, h * 0.36, r, 0x48733b, yaw + 1.2, 0.23)
      distant.add(x, h * 0.78, z, r, h * 0.34, r, new THREE.Color(0x72a247).lerp(new THREE.Color(0x36664e), rng()), yaw, -0.16)
      continue
    }
    if (kind === 'palm') {
      const top = h * 0.82
      const cx = x + lean * top * Math.cos(yaw)
      const cz = z - lean * top * Math.sin(yaw)
      palms.add(x, 0, z, top, top, top, 0xb4a999, yaw)
      for (let i = 0; i < 20; i++) {
        const a = yaw + i * 2.4 + rng() * 0.26
        const length = h * (0.32 + rng() * 0.09) * (i < 16 ? 1 : 0.74)
        const color = new THREE.Color(i < 5 ? 0x687733 : i < 14 ? 0x6c9839 : 0x9ebd50)
        color.multiplyScalar(0.69 + rng() * 0.55)
        fronds.add(cx, top, cz, length, length, length, color, a, i * 0.074 - 0.72 + rng() * 0.16, rng() - 0.5)
      }
      for (let i = 0; i < 6; i++) {
        const a = yaw + i * TAU / 6
        fruit.add(cx + 0.21 * Math.cos(a), top - 0.3 - rng() * 0.26, cz + 0.21 * Math.sin(a),
          0.15, 0.22, 0.15, 0x99953c, a, -0.34)
      }
      continue
    }

    const bush = kind === 'shrub'
    const base = new THREE.Color(0x58843a).lerp(new THREE.Color(0x94b547), rng())
    if (!bush) branch.add(x, h * 0.26, z, h * 0.037, h * 0.52, h * 0.037, 0x796756)
    const count = bush ? 6 : 14
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const a = yaw + i * 2.4
      const width = h * (bush ? 0.39 : 0.24) * Math.sqrt(1 - t) * (0.8 + rng() * 0.45)
      const dx = width * Math.cos(a)
      const dz = -width * Math.sin(a)
      const y = h * ((bush ? 0.27 + 0.54 * t : 0.57 + 0.31 * t) + rng() * 0.07)
      if (!bush) {
        const dy = y - h * 0.31
        branch.add(x + dx / 2, y - dy / 2, z + dz / 2, h * 0.011, Math.hypot(width, dy),
          h * 0.011, 0x705b47, a, -Math.atan2(width, dy))
      }
      for (let j = 0; j < 4; j++) {
        const size = h * (bush ? 0.31 : 0.17) * (0.83 + rng() * 0.48)
        const color = base.clone().multiplyScalar((0.54 + t * 0.61) * (0.74 + 0.52 * rng()))
        crowns.add(x + dx, y, z + dz, size, size, size, color,
          a + j * 2.4, j === 0 ? 0 : -1.5 + rng() * 0.64, rng() - 0.5)
      }
    }
  }
  for (const batch of [palms, fronds, fruit, branch, crowns, distant, stems, shadows]) batch.mount(parent)
}
