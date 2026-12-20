// The portal supplies the published exam context. The hosted invitation stays on the server.
const params = new URLSearchParams(location.search)
const id = params.get('exam') ?? ''
export const examId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ? id : ''
export const meetingTitle = params.get('title')?.trim().slice(0, 150) || 'Mock interview'
export const interviewTopics = params.get('topics')?.slice(0, 1800) ?? ''
export const hosted = true
let session = crypto.randomUUID().replaceAll('-', '')

export function resetStudentSession() {
  session = crypto.randomUUID().replaceAll('-', '')
}

export function accessHeaders(): Record<string, string> {
  return { 'X-Practice-Session': session }
}

const roomApi = `/api/placement/interview-session/${examId}`
export const serviceUrl = (endpoint: string) => `${roomApi}/service/${endpoint}`
export const mediaUrl = (file: string) => `${roomApi}/media/${file}?v=2`

export async function openRoom(signal: AbortSignal) {
  const result = await fetch(serviceUrl('cartesia'), { signal, headers: accessHeaders(), cache: 'no-store' })
  if (result.status === 401 || result.status === 403 || result.status === 404) return null
  if (!result.ok) throw new Error('Service unavailable')
  const { available } = await result.json()
  if (typeof available !== 'boolean') throw new Error('Invalid response')
  return { available }
}
