import { walks, type Point, localPoint } from './campus'
import { tri, type Lang } from "@/shared/bridge/shared"

export const distance = (a: Point, b: Point): number => Math.hypot(a[0]-b[0],a[1]-b[1])
export function along(a: Point, b: Point, t: number): Point {
  return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t]
}
type Edge = [Point, Point]
const network: Edge[] = walks.flatMap(path => path.slice(1).map((p,i):Edge => [path[i],p]))
export function nearestPath(location: Point) {
  let best = Infinity
  let point = location
  let edge = network[0]
  for (const segment of network) {
    const [a,b] = segment
    const t = ((location[0]-a[0])*(b[0]-a[0]) + (location[1]-a[1])*(b[1]-a[1])) / distance(a,b)**2
    const p = along(a,b,Math.max(0, Math.min(1,t)))
    if (distance(p,location)<best) {
      best = distance(p,location)
      point = p
      edge = segment
    }
  }
  return {point, edge, offset:best}
}

export type Fix = { status:'good'; point:Point; accuracy:number } | {status:'outside'|'weak'|'stale'}
export function checkFix(coords: Pick<GeolocationCoordinates, 'latitude'|'longitude'|'accuracy'>, time: number): Fix {
  const {latitude,longitude,accuracy} = coords
  if (!Number.isFinite(time) || Math.abs(Date.now()-time) > 30000) return {status:'stale'}
  if (![latitude,longitude,accuracy].every(Number.isFinite) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0) return {status:'weak'}
  const point = localPoint(latitude,longitude)
  const separation = nearestPath(point).offset
  if (separation > Math.max(accuracy, 50)) return {status:'outside'}
  if (accuracy > 40 || separation > 40) return {status:'weak'}
  return {status:'good',point,accuracy:Math.ceil(accuracy)}
}

export interface Route {
  points: Point[]
  length: number
  offset: number
}
export function routeFrom(start: Point, end: Point): Route {
  const {point:first,edge:[a,b],offset} = nearestPath(start)
  const graph = new Map<string, Point[]>()
  const link = (p:Point,q:Point) => {
    const key = p.join()
    if (!graph.has(key)) graph.set(key,[])
    graph.get(key)!.push(q)
  }
  for (const [p,q] of network) {
    link(p,q)
    link(q,p)
  }
  // A live position may be partway along an edge. Only route on mapped paths.
  link(first,a)
  link(first,b)
  const queue = [{at:first,length:0,points:[first]}]
  const visited = new Set<string>()
  while(queue.length) {
    queue.sort((u,v) => v.length-u.length)
    const {at,length,points} = queue.pop()!
    if (visited.has(at.join())) continue
    visited.add(at.join())
    if (distance(at,end)<0.001) return {points,length,offset}
    for (const next of graph.get(at.join()) ?? []) {
      if (!visited.has(next.join())) queue.push({at:next, length:length+distance(at,next),points:[...points,next]})
    }
  }
  throw new Error('Destination is disconnected from the footpath network.')
}

export function atDistance(route: Route, metres: number): Point {
  const points = route.points
  for(let i=1; i<points.length; i++) {
    const span = distance(points[i-1],points[i])
    if (metres < span) return along(points[i-1],points[i],Math.max(0,metres/span))
    metres -= span
  }
  return points[points.length-1]
}
export type Step = {instruction:string; metres:number; point:Point}
const headings = ['north','northeast','east','southeast','south','southwest','west','northwest']
export function directions(route: Route, lang: Lang = "en"): Step[] {
  const steps:Step[] = []
  let previous = 0
  let previousHeading = ''
  route.points.slice(1).forEach((b,i) => {
    const a = route.points[i]
    const angle = Math.atan2(b[1]-a[1],b[0]-a[0])
    const turn = Math.atan2(Math.sin(angle-previous),Math.cos(angle-previous))
    const index = (Math.round(angle*4/Math.PI)+8)%8
    const heading = headings[index]
    const span = distance(a,b)
    if(heading===previousHeading) steps[steps.length-1].metres+=span
    else {
      const action = i===0?'Head':(Math.abs(turn)<.7?'Bear ':'Turn ')+(turn>0?'right and go':'left and go')
      const te = ['ఉత్తరం','ఈశాన్యం','తూర్పు','ఆగ్నేయం','దక్షిణం','నైరుతి','పడమర','వాయవ్యం'][index]
      const hi = ['उत्तर','उत्तर-पूर्व','पूर्व','दक्षिण-पूर्व','दक्षिण','दक्षिण-पश्चिम','पश्चिम','उत्तर-पश्चिम'][index]
      const instruction = tri(lang, action+' '+heading,
        (i === 0 ? '' : turn > 0 ? 'కుడివైపు తిరిగి ' : 'ఎడమవైపు తిరిగి ') + te + ' వైపు నడవండి',
        (i === 0 ? '' : turn > 0 ? 'दाएँ मुड़कर ' : 'बाएँ मुड़कर ') + hi + ' की ओर चलें')
      steps.push({instruction,metres:span,point:a})
    }
    previous=angle
    previousHeading=heading
  })
  return steps
}
