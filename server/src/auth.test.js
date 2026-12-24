import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { auth, adminOnly } from './auth.js'

test('Login, roles, password change and session revocation', async t => {
  const user = { id: 1, active: true, email: 'test@example.test', role: 'EMPLOYEE',
    passwordHash: await bcrypt.hash('initial-password', 4), sessionVersion: 0 }
  const db = { user: {
    findUnique: async () => ({ ...user }),
    updateMany: async ({ data }) => {
      user.sessionVersion++
      if (data.passwordHash) user.passwordHash = data.passwordHash
      return { count: 1 }
    }
  } }
  const app = express()
  app.use('/api', auth(db, randomBytes(32).toString('hex')))
  app.get('/api/shifts', adminOnly, (_, res) => res.json([]))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening', resolve))
  let cookie = ''
  async function check(path, status, body) {
    const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method: body ? 'POST' : 'GET', body: JSON.stringify(body),
      headers: { cookie, 'Content-Type': 'application/json' }
    })
    assert.equal(res.status, status, path)
    if (path === 'login' && res.ok) {
      const header = res.headers.get('set-cookie')
      assert.match(header, /HttpOnly/)
      cookie = header.split(';')[0]
      assert.deepEqual(await res.json(), { email: user.email, role: user.role })
    }
  }
  const credentials = { email: user.email, password: 'initial-password' }
  await check('shifts', 401)
  await check('login', 401, { ...credentials, password: 'bad' })
  await check('login', 200, credentials)
  await check('me', 200)
  await check('shifts', 403)
  await check('password', 400, { current: 'bad', password: 'updated-password' })
  await check('password', 400, { current: credentials.password, password: 'tiny' })
  await check('password', 200, { current: credentials.password, password: 'updated-password' })
  await check('me', 401)
  await check('login', 401, credentials)
  user.role = 'ADMIN'
  await check('login', 200, { ...credentials, password: 'updated-password' })
  await check('shifts', 200)
  await check('logout', 200, {})
  await check('me', 401)
})
