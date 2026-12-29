import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults,validateSettings } from './settings.js'
import { plan,splitDemand } from './planner.js'
import { predict } from './forecast.js'

test('Warehouse validation rejects invalid limits and zero total weight',()=>{
  assert.deepEqual(validateSettings(defaults),defaults)
  for(const change of [{weights:[0,0,0]},{minimum:-1},{consecutive:0},{limit:5},{rest:49},{email:'invalid'}])
    assert.throws(()=>validateSettings({...defaults,...change}))
})

test('Hourly floors only apply to known forecasts and staff weights conserve totals',()=>{
  const rules={minimum:5,leaders:2,weights:[0,1,2]}
  const rows=predict([{date:'2026-12-01',hour:8,orders:0}],'2026-12-08',10,rules)
  assert.equal(rows[8].staff,5)
  assert.equal(rows[9].staff,null)
  assert.deepEqual(splitDemand(rows[8].staff,rules),[0,1,2,2])
  for(let n=2;n<50;n++) assert.equal(splitDemand(n,rules).reduce((a,b)=>a+b),n)
})

test('Consecutive-day limit spans adjacent months and manual gap filling',()=>{
  const template={id:1,startHour:6,duration:8}
  const employees=[{id:1,fullName:'Test',position:'Старший зміни',preferences:[],
    schedules:[{month:'2026-12',assignments:[{day:31,template}]}]}]
  const options={month:'2027-01',employees,templates:[template],rest:12,limit:168,
    consecutive:2,demand:Array(96).fill(1)}
  assert.deepEqual(plan(options).shifts.map(s=>s.day),[1,3,4])
  const fixed=[1,3,2].map(day=>({day,userId:1,templateId:1}))
  assert.throws(()=>plan({...options,fixed}),/поспіль/)
})
