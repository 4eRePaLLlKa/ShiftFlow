import test from 'node:test'
import assert from 'node:assert/strict'
import {calendar,table} from './scheduleExport.js'

test('Night shift crosses the year boundary in Kyiv local time',async()=>{
  const ics=await calendar([{date:'2026-12-31',startHour:20,duration:12}],42).text()
  assert.ok(ics.includes('DTSTART;TZID=Europe/Kyiv:20261231T200000\r\n'))
  assert.ok(ics.includes('DTEND;TZID=Europe/Kyiv:20270101T080000\r\n'))
  assert.ok(ics.includes('UID:42-2026-12-31@shiftflow'))
})

test('Totals include only the visible dates',()=>{
  const data=table({month:'2026-12',dates:[2],team:[{id:1,name:'Тест',role:0}],
    positions:['Старший'],cells:new Map([['1-1',{start:8,duration:8}],['1-2',{start:20,duration:12}]])})
  assert.equal(data.rows[0][2].value,12)
  assert.deepEqual(data.rows[0][3],{value:'20:00–08:00 +1',kind:'night'})
})
