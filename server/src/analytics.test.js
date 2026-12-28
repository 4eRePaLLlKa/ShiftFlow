import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from './analytics.js'
import {summarize,groupSlots} from '../../client/src/analyticsMath.js'

const plan={positions:['A','B','C','D'],demand:Array(48).fill(1),
  team:[{id:1,name:'A',role:3},{id:2,name:'B',role:0},{id:3,name:'C',role:3}],
  shifts:[{userId:1,day:1,start:20,duration:12},{userId:2,day:1,start:6,duration:8}]}
test('Hours, role-specific gaps, overnight carry, missing preferences and idle staff',()=>{
  const result=analyze(plan,[],[{userId:1,start:22,duration:8}])
  const s=summarize(result,'')
  assert.deepEqual([s.hours,s.day,s.night,s.total],[20,1,1,0])
  assert.equal(s.slots[0].missing,0)
  assert.equal(s.slots[6].missing,1)
  assert.equal(s.slots[24].missing,0)
  assert.equal(summarize(result,'3').deviation,6)
  assert.equal(summarize(result,'3').average,6)
  assert.equal(groupSlots(s.slots,0)[0].missing,14)
  assert.equal(groupSlots(s.slots,2).length,24)
})
test('Daily override, night crossing a requested day off, and unknown demand',()=>{
  const pref={userId:1,daysOff:[2],workDays:[1],duration:8,period:'DAY',overrides:{1:{duration:12,period:'NIGHT'}}}
  const result=analyze({...plan,demand:Array(48).fill(null)},[pref],[])
  const s=summarize(result,'')
  assert.deepEqual([s.met,s.total],[3,4])
  assert.equal(groupSlots(s.slots,0)[0].required,null)
  assert.equal(groupSlots(s.slots,1)[20].planned,1)
})
