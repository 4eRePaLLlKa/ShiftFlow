import test from 'node:test'
import assert from 'node:assert/strict'
import { withEndTime } from './shift.js'

for (const [startHour, duration, endHour, nextDay] of [
  [6,8,14,false], [22,8,6,true], [20,12,8,true], [12,12,0,true]
]) {
  test(`Start ${startHour}, duration ${duration}`, () => {
    assert.deepEqual(withEndTime({startHour, duration}), {startHour, duration, endHour, nextDay})
  })
}
