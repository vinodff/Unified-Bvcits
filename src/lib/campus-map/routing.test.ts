import assert from 'node:assert/strict'
import { test } from 'vitest'
import { center, localPoint, placeById, places, search, walks } from './campus'
import { atDistance, checkFix, directions, routeFrom, type Route } from './routing'

const cse = placeById('cse')
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} ≠ ${expected}`)

test('CSE search accepts names, abbreviations, extra whitespace and department terms', () => {
  for (const query of ['CSE Block', 'CSC', 'c.s.c. block', ' c.s.e. ', 'computer   SCIENCE', 'engineering computer']) {
    assert.deepEqual(search(query), [cse])
  }
  assert.deepEqual(search('canteen'), [placeById('cafe')])
  assert.deepEqual(search(''), places)
  assert.deepEqual(search('unknown building'), [])
  assert.deepEqual(search('???'), [])
})

test('campus coordinates use north and east in metres, in that order', () => {
  assert.deepEqual(localPoint(center.latitude, center.longitude), [0, 0])
  const [north, east] = localPoint(center.latitude + 0.001, center.longitude - 0.001)
  close(north, 110.665)
  close(east, -106.735)
})

test('only recent, sufficiently precise fixes near the walking network qualify', () => {
  const now = Date.now()
  const fix = { ...center, accuracy: 8.4 }
  assert.deepEqual(checkFix(fix, now), { status: 'good', accuracy: 9, point: [0, 0] })
  assert.equal(checkFix(fix, now - 31000).status, 'stale')
  assert.equal(checkFix(fix, now + 31000).status, 'stale')
  assert.equal(checkFix(fix, NaN).status, 'stale')
  for (const accuracy of [41, -1, NaN, Infinity]) {
    assert.equal(checkFix({ ...fix, accuracy }, now).status, 'weak')
  }
  assert.equal(checkFix({ ...fix, longitude: NaN }, now).status, 'weak')
  assert.equal(checkFix({ ...fix, latitude: 91 }, now).status, 'weak')
  assert.equal(checkFix({ ...fix, longitude: -181 }, now).status, 'weak')
  assert.equal(checkFix({ ...fix, latitude: center.latitude + 0.01 }, now).status, 'outside')
})

test('every place connects to every other entrance using only mapped segments', () => {
  const edges = new Set<string>()
  for (const path of walks) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      assert.notDeepEqual(a, b)
      edges.add(`${a}>${b}`).add(`${b}>${a}`)
    }
  }
  for (const { entrance: start } of places) {
    for (const { entrance: end } of places) {
      const route = routeFrom(start, end)
      assert.equal(route.offset, 0)
      assert.deepEqual(route.points[0], start)
      assert.deepEqual(route.points.at(-1), end)
      let total = 0
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1], b = route.points[i]
        assert.ok(edges.has(`${a}>${b}`), `Unmapped segment ${a} to ${b}`)
        total += Math.hypot(b[0] - a[0], b[1] - a[1])
      }
      close(route.length, total)
      close(directions(route).reduce((sum, step) => sum + step.metres, 0), total)
    }
  }
})

test('a location beside the CSE approach joins mid-segment without a detour or invented path', () => {
  const route = routeFrom([-9, -10], cse.entrance)
  assert.equal(route.offset, 2)
  assert.equal(route.length, 5)
  assert.deepEqual(atDistance(route, -1), [-9, -12])
  assert.deepEqual(atDistance(route, 2), [-7, -12])
  assert.deepEqual(atDistance(route, 8), cse.entrance)
  const arrived = routeFrom(cse.entrance, cse.entrance)
  assert.equal(arrived.length, 0)
  assert.deepEqual(directions(arrived), [])
  assert.throws(() => routeFrom(cse.entrance, [2000, 2000]), /disconnected/)
})

test('the statue to CSE route takes the short garden path', () => {
  const route = routeFrom(placeById('statue').entrance, cse.entrance)
  close(route.length, Math.hypot(5, 3) + 4 + Math.hypot(5, 4) + 12 + 15 + 10 + 9)
})

test('gate approach keeps the change from southwest to west', () => {
  const gate = placeById('gate').entrance
  const steps = directions(routeFrom(gate, cse.entrance))
  assert.match(steps[0].instruction, /southwest$/)
  assert.match(steps[1].instruction, /go west$/)
  close(steps[1].metres, 86)
  assert.equal(checkFix({latitude:16.55777,longitude:81.98254,accuracy:8}, Date.now()).status,'good')
})

test('instructions merge straight segments and distinguish right turns from left turns', () => {
  const route: Route = { points: [[0, 0], [4, 0], [7, 0], [7, 10], [9, 10]], length: 19, offset: 0 }
  assert.deepEqual(directions(route), [
    { instruction: 'Head north', metres: 7, point: [0, 0] },
    { instruction: 'Turn right and go east', metres: 10, point: [7, 0] },
    { instruction: 'Turn left and go north', metres: 2, point: [7, 10] },
  ])
})
