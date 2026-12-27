import test from 'node:test'
import assert from 'node:assert/strict'
import { predict, demoHistory, historyDates } from './forecast.js'

test('Four latest matching weekdays, weighted by recency, exclude target and other days',()=>{
  const rows = [1,8,15,22,29].map((d,i)=>({date:'2026-12-'+String(d).padStart(2,'0'),hour:9,orders:[999,10,20,30,40][i]}))
  rows.push({date:'2026-12-30',hour:9,orders:500},{date:'2027-01-05',hour:9,orders:999})
  const result = predict(rows,'2027-01-05',11)
  assert.deepEqual(result[9],{hour:9,n:4,orders:30,staff:3,peak:true})
  assert.equal(result[8].orders,null)
})
test('Sparse inputs, zeros and tied peaks',()=>{
  const result = predict([0,11,11].map((orders,hour)=>({orders,hour,date:'2026-12-01'})),'2026-12-08',10)
  assert.equal(result[0].staff,0)
  assert.equal(result[1].staff,2)
  assert.equal(result.filter(r=>r.peak).length,2)
  assert.equal(result[3].staff,null)
})
test('Demo covers three complete months of hourly observations including leap day',()=>{
  const rows = demoHistory('2024-04-01')
  assert.equal(rows.length,91*24)
  assert.ok(rows.every(r=>r.demo && r.orders>=0))
  assert.equal(rows.at(-1).date,'2024-03-31')
  assert.equal(demoHistory('2024-05-31')[0].date,'2024-02-29')
})

test('Forecast history opens the latest completed matching weekday, not today minus seven',()=>{
  assert.deepEqual(historyDates('2026-12-30','2026-12-27'),
    ['2026-12-23','2026-12-16','2026-12-09','2026-12-02'])
  assert.equal(historyDates('2027-01-06','2026-12-27')[0],'2026-12-23')
  assert.equal(historyDates('2026-12-30','2026-12-30')[0],'2026-12-23')
  assert.equal(historyDates('2026-12-30','2027-01-15')[0],'2026-12-23')
  assert.equal(historyDates('2028-03-07','2028-03-07')[0],'2028-02-29')
})
