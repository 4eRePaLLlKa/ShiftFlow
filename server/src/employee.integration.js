import { PrismaClient } from '../generated/warehouse-v4/index.js'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'

const db = new PrismaClient()
const password = randomUUID()
const month = '2096-02'
const ids = []
async function create() {
  const email = randomUUID()+'@example.test'
  const u = await db.user.create({data:{email,passwordHash:await bcrypt.hash(password,12)}})
  ids.push(u.id)
  const login = await fetch('http://127.0.0.1:5173/api/login',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})
  })
  assert.equal(login.status,200)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  return async (data, status=200, key=month) => {
    const response = await fetch('http://127.0.0.1:5173/api/employee/'+key,{
      headers:{cookie,'Content-Type':'application/json'}, method:data?'PUT':'GET',body:JSON.stringify(data)
    })
    assert.equal(response.status,status)
    return response.json()
  }
}
try {
  const a = await create()
  const b = await create()
  const preference = {duration:12,period:'NIGHT',daysOff:[1,29],workDays:[3,8],overrides:{3:{duration:8,period:'DAY'},8:{duration:null,period:'ANY'}}}
  await a({...preference,overrides:{1:{duration:8,period:'DAY'}}},400)
  await a({...preference,overrides:{3:{duration:9,period:'DAY'}}},400)
  await a({...preference,workDays:[1]},400)
  await a({...preference,workDays:[30]},400)
  await a({...preference,daysOff:[30]},400)
  await a({...preference,daysOff:[1,1]},400)
  await a({...preference,duration:7},400)
  await a({...preference,userId:ids[1]})
  assert.deepEqual((await a()).preference,preference)
  assert.equal((await b()).preference,null)
  preference.duration = 8
  await a(preference)
  assert.deepEqual((await a()).preference,preference)
  assert.equal((await a(undefined,200,'2096-03')).preference,null)
  const template = await db.shiftTemplate.findFirstOrThrow({where:{startHour:20}})
  const schedule = await db.schedule.create({data:{userId:ids[0],month,
    assignments:{create:{day:28,templateId:template.id}}}})
  assert.equal((await a()).shifts,null)
  assert.equal((await a()).next,null)
  await db.schedule.update({where:{id:schedule.id},data:{published:true}})
  const result = await a()
  assert.equal(result.shifts[0].endHour,8)
  assert.equal(result.next.date,month+'-28')
  assert.equal((await b()).next,null)
  assert.equal((await b()).shifts,null)
  console.log('Employee API OK')
} finally {
  await db.user.deleteMany({where:{id:{in:ids}}})
  await db.$disconnect()
}
