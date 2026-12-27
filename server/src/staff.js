import express from 'express'
import bcrypt from 'bcryptjs'
import { adminOnly } from './auth.js'

export const positions = ['Комплектувальник замовлень', 'Пакувальник', 'Вантажник', 'Старший зміни']
const select = { id: true, fullName: true, email: true, position: true, active: true }
const clean = value => typeof value === 'string' ? value.trim() : ''

export function staff(db) {
  const router = express.Router()
  router.use(adminOnly)
  router.get('/preferences/:month', async (req, res) => {
    const { month } = req.params
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
      return res.status(400).json({ error: 'Некоректний місяць.' })
    const rows = await db.user.findMany({
      where: { role: 'EMPLOYEE', active: true },
      select: {
        ...select,
        preferences: { where: { month }, select: { duration: true, period: true, daysOff: true, workDays: true, overrides: true } }
      },
      orderBy: [{ fullName: 'asc' }, { email: 'asc' }]
    })
    const employees = rows.map(({ preferences, ...person }) =>
      ({ ...person, preference: preferences[0] ?? null }))
    res.json({ employees, positions })
  })
  router.get('/', async (req, res) => {
    const employees = await db.user.findMany({
      where: { role: 'EMPLOYEE' }, select, orderBy: [{ fullName: 'asc' }, { email: 'asc' }]
    })
    res.json({ employees, positions })
  })

  function details(req, res, next) {
    const fullName = clean(req.body?.fullName)
    const email = clean(req.body?.email).toLowerCase()
    const position = req.body?.position
    if (!fullName || fullName.length > 120 || !positions.includes(position) ||
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: 'Перевірте ПІБ, пошту та посаду.' })
    req.details = { fullName, email, position }
    next()
  }
  router.post('/', details, async (req, res) => {
    const { password } = req.body
    if (typeof password !== 'string' || [...password].length < 12 || Buffer.byteLength(password) > 72)
      return res.status(400).json({ error: 'Пароль має містити від 12 символів до 72 байтів.' })
    const passwordHash = await bcrypt.hash(password, 12)
    const employee = await db.user.create({ data: { ...req.details, passwordHash, role: 'EMPLOYEE' }, select })
    res.status(201).json(employee)
  })

  async function update(req, res) {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.sendStatus(400)
    const employee = await db.user.update({
      where: { id, role: 'EMPLOYEE' },
      data: { ...req.details, sessionVersion: { increment: 1 } }, select
    })
    res.json(employee)
  }
  router.put('/:id', details, update)
  router.patch('/:id/status', (req, res, next) => {
    const active = req.body?.active
    if (typeof active !== 'boolean') return res.sendStatus(400)
    req.details = { active }
    next()
  }, update)
  router.use((error, req, res, next) => {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Ця пошта вже використовується.' })
    if (error.code === 'P2025') return res.status(404).json({ error: 'Працівника не знайдено.' })
    res.status(500).json({ error: 'Не вдалося виконати запит до бази.' })
  })
  return router
}
