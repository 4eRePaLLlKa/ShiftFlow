import { randomBytes } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '../generated/warehouse-v4/index.js'

const db = new PrismaClient()
try {
  for (const role of ['ADMIN', 'EMPLOYEE']) {
    const email = role.toLowerCase() + '@shiftflow.test'
    if (await db.user.findUnique({ where: { email } })) continue
    const password = randomBytes(15).toString('base64url')
    const passwordHash = await bcrypt.hash(password, 12)
    await db.user.create({ data: { email, role, passwordHash } })
    appendFileSync('server/.env.demo', email + '  ' + password + '\n', { mode: 0o600 })
    console.log('Створено', email)
  }
} finally {
  await db.$disconnect()
}
