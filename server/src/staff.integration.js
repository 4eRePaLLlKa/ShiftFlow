// Run only with the local development server and database.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '../generated/warehouse-v4/index.js'

const db = new PrismaClient()
const password = randomUUID()
const email = randomUUID() + '@example.test'
const adminEmail = 'admin-' + email
async function call(path, status, cookie = '', method = 'GET', body) {
  const res = await fetch('http://127.0.0.1:5173/api/' + path, {
    method, headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  })
  assert.equal(res.status, status, path)
  if (path === 'login' && res.ok) return res.headers.get('set-cookie').split(';')[0]
  return res.json()
}
const login = (email, status = 200) => call('login', status, '', 'POST', { email, password })
try {
  const admin = await db.user.create({data: {email: adminEmail, passwordHash: await bcrypt.hash(password, 12), role: 'ADMIN'}})
  const token = await login(adminEmail)
  const { positions } = await call('employees', 200, token)
  const body = { email, password, fullName: 'Тест', position: positions[0], role: 'ADMIN' }
  await call('employees', 400, token, 'POST', { ...body, position: 'invalid' })
  const row = await call('employees', 201, token, 'POST', body)
  assert.ok(!('passwordHash' in row))
  await call('employees', 409, token, 'POST', body)
  await call('employees/' + admin.id, 404, token, 'PUT', body)
  const path = 'employees/' + row.id
  const edited = await call(path, 200, token, 'PUT', { ...body, position: positions[1] })
  assert.equal(edited.position, positions[1])
  const employee = await login(email)
  await call('employees', 403, employee)
  await call(path + '/status', 200, token, 'PATCH', {active:false})
  await call('me', 401, employee)
  await login(email, 401)
  await call(path + '/status', 200, token, 'PATCH', {active:true})
  await login(email)
  await call('me', 401, employee)
  console.log('Staff API OK')
} finally {
  await db.user.deleteMany({where:{email:{in:[adminEmail,email]}}})
  await db.$disconnect()
}
