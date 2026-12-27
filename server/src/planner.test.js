import test from 'node:test'
import assert from 'node:assert/strict'
import { plan,splitDemand } from './planner.js'
import { positions } from './staff.js'

const month='2027-01'
const templates=[[6,8],[14,8],[22,8],[8,12],[20,12]].map(([startHour,duration],id)=>({startHour,duration,id}))
const worker=(id,role=3,pref={})=>({id,fullName:String(id),position:positions[role],schedules:[],
  preferences:[{month,daysOff:[],period:'ANY',duration:null,...pref}]})
const run=(employees,demand,options={})=>plan({month,employees,templates,demand,rest:12,limit:168,...options})
const single=(start,duration)=>Array.from({length:24},(_,i)=>Number(i>=start && i<start+duration))

test('Staff mix preserves total, supervisor first, and reports missing positions',()=>{
  for (let n=0;n<100;n++) assert.equal(splitDemand(n).reduce((a,b)=>a+b),n)
  assert.deepEqual(splitDemand(5),[2,1,1,1])
  const result=run([worker(1,0)],single(6,8))
  assert.equal(result.shifts.length,0)
  assert.deepEqual(result.gaps,[{day:1,start:6,end:14,role:3,missing:1}])
})
test('Days off, duration and day/night preference break ties',()=>{
  const result=run([worker(1,3,{daysOff:[1]}),worker(2,3,{duration:12}),worker(3,3,{period:'NIGHT'}),worker(4)],single(6,8))
  assert.equal(result.shifts[0].userId,4)
  assert.equal(result.shifts[0].duration,8)
  assert.equal(run([worker(1)],single(8,12)).shifts[0].duration,12)
  assert.equal(run([worker(1,3,{daysOff:[1]})],single(6,8)).shifts[0].issues.length,1)
})
test('Rest and carry-over coverage across both month boundaries',()=>{
  const user=worker(1)
  user.schedules=[{month:'2026-12',assignments:[{day:31,template:templates[4]}]},
    {month:'2027-02',assignments:[{day:1,template:templates[0]}]}]
  const result=run([user],Array(31*24).fill(1))
  assert.ok(!result.gaps.some(g=>g.day===1 && g.start<8))
  assert.ok(!result.shifts.some(s=>s.day===1 && s.start<20))
  assert.equal(run([user],[...Array(30*24).fill(0),...single(22,2)]).shifts.length,0)
})
test('A month of assignments respects rest, one start per day, fair hours and limits',()=>{
  const team=Array.from({length:6},(_,i)=>worker(i))
  const result=run(team,Array(31*24).fill(1))
  const totals=result.team.map(p=>p.hours)
  assert.ok(Math.max(...totals)<=168)
  assert.ok(Math.max(...totals)-Math.min(...totals)<=12)
  for (const p of team) {
    const shifts=result.shifts.filter(s=>s.userId===p.id)
    assert.equal(shifts.length,new Set(shifts.map(s=>s.day)).size)
    for (let i=1;i<shifts.length;i++) {
      const a=shifts[i-1],b=shifts[i]
      assert.ok((b.day-a.day)*24+b.start-a.start-a.duration>=12)
    }
  }
})
test('Unknown hours stay separate from shortages; missing position is excluded',()=>{
  const result=run([worker(1,9)],Array(24).fill(null))
  assert.equal(result.unknown.length,24)
  assert.equal(result.shortage,0)
  assert.equal(result.excluded.length,1)
})
test('A night shift can conflict with a requested day off in the following month',()=>{
  const user=worker(1)
  user.preferences.push({month:'2027-02',daysOff:[1]})
  const result=run([user],[...Array(30*24).fill(0),...single(22,2)])
  assert.ok(result.shifts[0].issues.includes('Бажаний вихідний'))
})

test('Scarce monthly capacity goes to the fuller shift before isolated deficits',()=>{
  const result=run([worker(1)],[...single(6,1),...single(6,8)],{limit:8})
  assert.equal(result.shifts.length,1)
  assert.equal(result.shifts[0].day,2)
  assert.equal(result.shortage,1)
})

test('Requested work date wins a tie but does not create unnecessary shifts',()=>{
  const people=[worker(1),worker(2,3,{workDays:[1,2]})]
  const result=run(people,[...single(6,8),...Array(24).fill(0)])
  assert.equal(result.shifts.length,1)
  assert.equal(result.shifts[0].userId,2)
  assert.deepEqual(result.unmet.map(x=>x.day),[2])
})

test('Date-specific shift preferences override monthly settings only on the selected day',()=>{
  const user=worker(1,3,{workDays:[1,2,3],duration:12,period:'NIGHT',
    overrides:{1:{duration:8,period:'DAY'},2:{duration:null,period:'ANY'}}})
  const result=run([user],Array(3).fill(single(6,8)).flat(),{templates:[templates[0]]})
  assert.deepEqual(result.shifts.map(s=>s.issues),[[],[],['Тривалість','Час доби']])
})

test('Manual replacement recalculates hours, deficits and preference violations without autofill',()=>{
  const employees=[worker(1,3,{daysOff:[1]})]
  const demand=single(6,8)
  const manual=templateId=>run(employees,demand,{fixed:templateId===null?[]:[{userId:1,day:1,templateId}]})
  const first=manual(0)
  assert.equal(first.team[0].hours,8)
  assert.equal(first.shortage,0)
  assert.deepEqual(first.shifts[0].issues,['Бажаний вихідний'])
  const replacement=manual(3)
  assert.equal(replacement.team[0].hours,12)
  assert.equal(replacement.shortage,2)
  const empty=manual(null)
  assert.equal(empty.shifts.length,0)
  assert.equal(empty.team[0].hours,0)
  assert.equal(empty.shortage,8)
})
test('Manual shifts reject duplicate dates, rest violations, overlap and hour overflow',()=>{
  const check=(a,b,limit=168,day=2)=>run([worker(1)],Array(48).fill(1),{limit,fixed:[
    {userId:1,day,templateId:b},{userId:1,day:1,templateId:a}
  ]})
  assert.throws(()=>check(0,1,168,1),/вже призначено/)
  assert.throws(()=>check(1,0),/Недостатній/)
  assert.throws(()=>check(4,0),/перетинаються/)
  assert.throws(()=>check(0,0,12),/ліміт/)
  assert.equal(check(3,3).team[0].hours,24)
})
test('Manual edits enforce rest at both month boundaries',()=>{
  const u=worker(1)
  u.schedules=[{month:'2026-12',assignments:[{day:31,template:templates[2]}]},
    {month:'2027-02',assignments:[{day:1,template:templates[0]}]}]
  for (const [day,templateId] of [[1,3],[31,1]]) {
    assert.throws(()=>run([u],Array(744).fill(1),{fixed:[{userId:1,day,templateId}]}),/Недостатній/)
  }
})
