import test from 'node:test'
import assert from 'node:assert/strict'
import {changes,reminders,publication} from './notifications.js'

test('Publication compares shift additions, replacements and removals by day',()=>{
  const shifts=items=>items.map(([day,templateId])=>({day,templateId}))
  assert.deepEqual(changes(shifts([[8,1],[4,1],[1,2]]),shifts([[4,1],[1,3],[7,2]])),[1,7,8])
})

test('Unchanged publication does not notify the employee',async()=>{
  const db={schedule:{findMany:async()=>[{userId:7,assignments:[{day:4,templateId:2}]}]}}
  await publication(db,{month:'2027-01',team:[{id:7}],shifts:[{userId:7,day:4,templateId:2}]})
})

test('Reminder includes the next 24 hours across New Year, excluding started shifts',async()=>{
  const data=[]
  const db={user:{count:async()=>0},notification:{createMany:async q=>data.push(...q.data)},
    assignment:{findMany:async()=>[
      {day:31,schedule:{month:'2026-12'},template:{startHour:23,duration:8}},
      {day:1,schedule:{month:'2027-01'},template:{startHour:23,duration:8}}
    ]}}
  await reminders(db,{id:1,role:'EMPLOYEE'},new Date('2026-12-31T21:00:00Z'))
  assert.deepEqual(data.map(n=>n.key),['shift-2027-01-01 23:00'])
})
