/** Local right-handed metres. Looking west from the drive, north is right and east is toward the viewer. */
export type Point = [north: number, east: number]
export type Category = 'Academic' | 'Landmark' | 'Food' | 'Sports' | 'Transport'
export interface Place {
  id: string
  name: string
  category: Category
  terms: string
  description: string
  entrance: Point
  pin: [number, number, number]
}

export const center = { latitude: 16.5560987, longitude: 81.9801313 }
export const gateURL = 'https://www.google.com/maps/dir/?api=1&destination=BVCITS+main+entrance+gate+Batlapalem+Amalapuram'
export const mapURL = 'https://www.google.com/maps/search/?api=1&query=BVC+Institute+of+Technology+and+Science+Batlapalem+Amalapuram'

/** Small-area WGS84 scale at 16.56° N. */
export function localPoint(latitude: number, longitude: number): Point {
  return [(latitude - center.latitude) * 110665, (longitude - center.longitude) * 106735]
}

export const places: Place[] = [
  { id:'cse', name:'CSE Block', category:'Academic', terms:'csc computer science engineering department b tech computers',
    description:'Computer Science & Engineering. The first long building on the right when facing the main entrance from the statue.',
    entrance:[-4,-12], pin:[5,16.5,-8] },
  { id:'admin', name:'Main Block', category:'Academic', terms:'administration administrative office principal reception admin building',
    description:'The administrative building at the end of the palm-lined drive. Look for the red roof above the main entrance.',
    entrance:[-47,-50], pin:[-47,18.5,-58] },
  { id:'cafe', name:'Cafeteria', category:'Food', terms:'canteen snacks meals lunch dining mess food court cafe',
    description:'The campus canteen on the south side, beyond the two-wheeler parking area.',
    entrance:[-94,61], pin:[-99,5,61] },
  { id:'grounds', name:'Sports Ground', category:'Sports', terms:'playground cricket pitch field bvcits ground sports games',
    description:'The large open playing field beside the main drive, across from the academic blocks.',
    entrance:[-40,88], pin:[-16,1,90] },
  { id:'statue', name:'Chalamayya Statue', category:'Landmark', terms:'founder statue monument garden vidyavetha chalamaya gari',
    description:'The statue in front of the landscaped courtyard, on the approach to the Main Block.',
    entrance:[-47,8], pin:[-47,5.1,3] },
  { id:'parking', name:'Student Parking', category:'Transport', terms:'two wheeler bike parking cycles motorcycles scooter 2 wheeler',
    description:'The covered two-wheeler parking area along the southern side of the drive.',
    entrance:[-59,130], pin:[-64,3.4,123] },
  { id:'gate', name:'Main Gate', category:'Landmark', terms:'main entrance gate college road security exit',
    description:'The outer college entrance on BVC College Road, northeast of the academic buildings.',
    entrance:[185,257], pin:[185,5,257] },
  { id:'bus', name:'Bus Parking', category:'Transport', terms:'transport bus stop buses stand',
    description:'The bus area on the north side of the sports ground. Parking positions can change.',
    entrance:[17,111], pin:[27,3.4,111] },
  { id:'north', name:'North Block', category:'Academic', terms:'academic northern wing courtyard',
    description:'The academic wing across the north drive from CSE. This is a descriptive map label.',
    entrance:[24,-13], pin:[32,16,-18] },
  { id:'south', name:'South Block', category:'Academic', terms:'academic southern wing garden',
    description:'The academic wing south of the main garden. This is a descriptive map label.',
    entrance:[-79,-18], pin:[-87,15,-15] },
]

export function placeById(id: string): Place {
  const place = places.find(p => p.id === id)
  if (!place) throw new Error('Unknown campus place')
  return place
}

export function search(query: string): Place[] {
  const words = query.toLowerCase().trim().replace(/[^a-z0-9 ]/g, '').split(/\s+/)
  if (query.trim() && !words[0]) return []
  return places.filter(p => words.every(w => (p.name+' '+p.terms+' '+p.category).toLowerCase().includes(w)))
}

// The drawing and the walking graph use the same junctions. All are approximate outdoor routes.
export const drives: Point[][] = [
  [[185,257],[175,238],[175,152],[132,156],[17,157],[-47,157],[-47,177]],
  [[-47,157],[-47,130],[-47,88],[-47,61],[-47,30],[-47,8]],
  [[-47,8],[-42,5],[-42,1],[-47,-3]],
  [[-47,8],[-52,5],[-52,1],[-47,-3]],
  [[-47,-3],[-47,-42],[-47,-50]],
  [[17,157],[17,111],[17,30],[17,-13],[17,-45]],
]
export const paths: Point[][] = [
  [[-47,130],[-59,130]],
  [[-47,61],[-59,61],[-82,61],[-94,61]],
  [[-59,61],[-59,130]],
  [[-47,88],[-40,88]],
  [[-47,30],[-13,30],[17,30]],
  [[-13,30],[-13,-12],[-13,-42]],
  [[-13,-12],[-4,-12]],
  [[-47,-3],[-35,-3],[-23,-12],[-13,-12]],
  [[-47,-3],[-67,-3],[-73,-12],[-73,-18]],
  [[-73,-18],[-79,-18]],
  [[-73,-18],[-73,-42],[-47,-42],[-13,-42],[17,-45],[57,-45],[86,-45]],
  [[17,-13],[24,-13]],
  [[57,-45],[57,-14],[73,-14]],
  [[-47,30],[-73,30],[-73,-12]],
]

export const walks = [...drives, ...paths]
