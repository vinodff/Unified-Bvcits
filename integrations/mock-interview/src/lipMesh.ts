const WIDTH = 176
const HEIGHT = 132
const EDGE_EPSILON = 1e-6

/**
 * Bilinear filtering in each tile, followed by a premultiplied cross-fade.
 * Canvas ImageData stores straight alpha, so transparent pixels must have no
 * influence on the cheek colour at the feathered edge.
 */
function sample(
  pixels: Uint8ClampedArray, stride: number, output: Uint8ClampedArray, dst: number,
  tileA: number, tileB: number, ax: number, ay: number, bx: number, by: number, mix: number,
) {
  // Keep both taps inside their own tile, including at the far edge.
  const ai = Math.min(WIDTH - 2, Math.max(0, Math.floor(ax)))
  const aj = Math.min(HEIGHT - 2, Math.max(0, Math.floor(ay)))
  const bi = Math.min(WIDTH - 2, Math.max(0, Math.floor(bx)))
  const bj = Math.min(HEIGHT - 2, Math.max(0, Math.floor(by)))
  const a = tileA + aj * stride + ai * 4
  const b = tileB + bj * stride + bi * 4
  const sx = ax - ai, sy = ay - aj
  const tx = bx - bi, ty = by - bj

  const a00 = (1 - mix) * (1 - sx) * (1 - sy) * pixels[a + 3]
  const a10 = (1 - mix) * sx * (1 - sy) * pixels[a + 7]
  const a01 = (1 - mix) * (1 - sx) * sy * pixels[a + stride + 3]
  const a11 = (1 - mix) * sx * sy * pixels[a + stride + 7]
  const b00 = mix * (1 - tx) * (1 - ty) * pixels[b + 3]
  const b10 = mix * tx * (1 - ty) * pixels[b + 7]
  const b01 = mix * (1 - tx) * ty * pixels[b + stride + 3]
  const b11 = mix * tx * ty * pixels[b + stride + 7]
  const alpha = a00 + a10 + a01 + a11 + b00 + b10 + b01 + b11
  output[dst + 3] = alpha
  if (alpha < 0.5) return
  const inverse = 1 / alpha
  for (let c = 0; c < 3; c++) {
    output[dst + c] = inverse * (
      pixels[a + c] * a00 + pixels[a + c + 4] * a10 +
      pixels[a + c + stride] * a01 + pixels[a + c + stride + 4] * a11 +
      pixels[b + c] * b00 + pixels[b + c + 4] * b10 +
      pixels[b + c + stride] * b01 + pixels[b + c + stride + 4] * b11
    )
  }
}

/** Warp both source frames to one set of lip landmarks before mixing their textures. */
export class LipMesh {
  private readonly surface = document.createElement('canvas')
  private readonly ctx: CanvasRenderingContext2D
  private readonly image = new ImageData(WIDTH, HEIGHT)
  private readonly atlas: HTMLImageElement
  private readonly cols: number
  private readonly pixels = new Uint8ClampedArray(2 * WIDTH * HEIGHT * 4)
  private readonly tiles = [-1, -1]
  private readonly points: number[][]
  private readonly triangles: number[][]
  private readonly target: Float64Array
  private readonly delta: Float64Array
  private lastA = -1
  private lastB = -1
  private lastMix = -1

  constructor(atlas: HTMLImageElement, points: number[][], triangles: number[][]) {
    const cols = atlas.naturalWidth / WIDTH
    const rows = atlas.naturalHeight / HEIGHT
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || !points.length || points.length > cols * rows) {
      throw new Error('Lip atlas dimensions do not match the frame index.')
    }
    const length = points[0].length
    if (length % 2 || points.some(p => p.length !== length || !p.every(Number.isFinite)) ||
        !triangles.length || triangles.some(t => t.length !== 3 ||
          t.some(i => !Number.isInteger(i) || i < 0 || i * 2 >= length))) {
      throw new Error('Invalid lip mesh topology.')
    }

    this.points = points
    this.triangles = triangles
    this.target = new Float64Array(length)
    this.delta = new Float64Array(length)
    this.atlas = atlas
    this.cols = cols
    this.surface.width = WIDTH
    this.surface.height = HEIGHT
    const ctx = this.surface.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('Canvas unavailable for lip animation.')
    this.ctx = ctx
  }

  // Consecutive sounds share one endpoint. Keep both patches resident without
  // allocating a second full-size atlas and copying 32 MB on the main thread.
  private tile(index: number, keep: number) {
    const bytes = WIDTH * HEIGHT * 4
    const found = this.tiles.indexOf(index)
    if (found >= 0) return found * bytes
    const slot = this.tiles[0] === keep ? 1 : 0
    this.ctx.clearRect(0, 0, WIDTH, HEIGHT)
    this.ctx.drawImage(this.atlas, (index % this.cols) * WIDTH, Math.floor(index / this.cols) * HEIGHT,
      WIDTH, HEIGHT, 0, 0, WIDTH, HEIGHT)
    this.pixels.set(this.ctx.getImageData(0, 0, WIDTH, HEIGHT).data, slot * bytes)
    this.tiles[slot] = index
    return slot * bytes
  }

  /** Returns a reusable patch. Draw it before requesting the next frame. */
  paint(indexA: number, indexB: number, mix: number): HTMLCanvasElement {
    if (indexA === indexB || mix <= 0 || mix >= 1) {
      indexA = indexB = mix >= 1 ? indexB : indexA
      mix = 0
    }
    if (this.lastA === indexA && this.lastB === indexB && this.lastMix === mix) return this.surface
    const a = this.points[indexA], b = this.points[indexB]
    const tileA = this.tile(indexA,indexB), tileB = this.tile(indexB,indexA)
    const out = this.image.data
    if (indexA === indexB) {
      out.set(this.pixels.subarray(tileA, tileA + out.length))
    } else {
      for (let i = 0; i < a.length; i++) {
        this.delta[i] = b[i] - a[i]
        this.target[i] = a[i] + mix * this.delta[i]
      }
      out.fill(0)
      for (const triangle of this.triangles) {
        this.drawTriangle(2 * triangle[0], 2 * triangle[1], 2 * triangle[2], tileA, tileB, mix)
      }
    }
    this.ctx.putImageData(this.image, 0, 0)
    this.lastA = indexA
    this.lastB = indexB
    this.lastMix = mix
    return this.surface
  }

  private drawTriangle(i: number, j: number, k: number, tileA: number, tileB: number, mix: number) {
    const p = this.target, d = this.delta
    const pixels = this.pixels, out = this.image.data, stride = WIDTH * 4
    const x0 = p[i], y0 = p[i + 1]
    const x1 = p[j], y1 = p[j + 1]
    const x2 = p[k], y2 = p[k + 1]
    const det = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
    if (Math.abs(det) < EDGE_EPSILON) return
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2)))
    const right = Math.min(WIDTH - 1, Math.floor(Math.max(x0, x1, x2)))
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2)))
    const bottom = Math.min(HEIGHT - 1, Math.floor(Math.max(y0, y1, y2)))
    const ux = (y2 - y0) / det, uy = (x0 - x2) / det
    const vx = (y0 - y1) / det, vy = (x1 - x0) / det
    const dx0 = d[i], dy0 = d[i + 1]
    const dx1 = d[j] - dx0, dy1 = d[j + 1] - dy0
    const dx2 = d[k] - dx0, dy2 = d[k + 1] - dy0

    // One displacement field supplies inverse coordinates for both textures.
    // Include shared edges in both triangles so round-off never leaves holes.
    for (let y = top; y <= bottom; y++) {
      let u = (left - x0) * ux + (y - y0) * uy
      let v = (left - x0) * vx + (y - y0) * vy
      for (let x = left; x <= right; x++, u += ux, v += vx) {
        if (u < -EDGE_EPSILON || v < -EDGE_EPSILON || u + v > 1 + EDGE_EPSILON) continue
        const dx = dx0 + u * dx1 + v * dx2, dy = dy0 + u * dy1 + v * dy2
        const ax = x - mix * dx, ay = y - mix * dy
        sample(pixels, stride, out, 4 * (y * WIDTH + x),
          tileA, tileB, ax, ay, ax + dx, ay + dy, mix)
      }
    }
  }
}
