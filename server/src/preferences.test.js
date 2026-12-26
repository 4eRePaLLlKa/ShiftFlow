import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { staff } from './staff.js'
import { summarize } from '../../client/src/preferences.js'

const people = [
  { fullName:'Іван', email:'one@test', position:'Вантажник', preference:{period:'DAY',duration:8} },
  { fullName:'Анна', email:'two@test', position:'Вантажник', preference:null },
  { fullName:null, email:'three@test', position:null, preference:{period:'ANY',duration:null} },
  { fullName:'Олег', email:'four@test', position:'Пакувальник', preference:{period:'NIGHT',duration:12} }
]

test('Counts explicit choices separately from flexible and missing submissions', () => {
  assert.deepEqual(summarize(people,'',''), {rows:people,submitted:3,missing:1,day:1,night:1,eight:1,twelve:1})
  assert.equal(summarize(people,' ІВАН ','Вантажник').day,1)
  assert.equal(summarize(people,'TWO@','Вантажник').missing,1)
  assert.equal(summarize(people,'','none').submitted,1)
  assert.equal(summarize(people,'Олег','Вантажник').rows.length,0)
})

test('Admin receives only selected month and employees without preferences remain visible', async t => {
  let role = 'EMPLOYEE'
  const app = express()
  const db = {user:{findMany:async ({where,select})=>{
    assert.deepEqual(where,{role:'EMPLOYEE',active:true})
    const month = select.preferences.where.month
    return people.map(({preference,...row})=>({...row,preferences:preference && month==='2027-01'?[preference]:[]}))
  }}}
  app.use((req,res,next)=>{req.user={role}; next()},staff(db))
  const server = app.listen(0,'127.0.0.1')
  t.after(()=>server.close())
  await new Promise(resolve=>server.once('listening',resolve))
  const get = month=>fetch('http://127.0.0.1:'+server.address().port+'/preferences/'+month)
  assert.equal((await get('2027-01')).status,403)
  role='ADMIN'
  assert.equal((await get('2027-13')).status,400)
  assert.deepEqual((await (await get('2027-01')).json()).employees,people)
  assert.ok((await (await get('2027-02')).json()).employees.every(p=>p.preference===null))
})
