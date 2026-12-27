import express from 'express'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { rateLimit } from 'express-rate-limit'

const cookie = 'shiftflow'
const options = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api' }
const profile = ({ email, role }) => ({ email, role })
const valid = value => typeof value === 'string' && value.length > 0 && Buffer.byteLength(value) <= 72

export function auth(db, secret) {
  if (!secret || secret.length < 32) throw Error('Перевір JWT_SECRET у server/.env')
  const router = express.Router()
  const limit = rateLimit({
    windowMs: 15 * 60_000, limit: 15, skipSuccessfulRequests: true,
    message: { error: 'Забагато спроб. Спробуйте через 15 хвилин.' }
  })
  const dummyHash = bcrypt.hashSync('invalid login', 12)
  router.use(cookieParser(), (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'GET' && !req.is('application/json'))
      return res.status(415).json({ error: 'Очікується JSON' })
    next()
  }, express.json({ limit: '4kb', type: req => !/^\/profile\/?$/i.test(req.path) && req.is('application/json') }))

  router.post('/login', limit, async (req, res) => {
    const { email, password } = req.body ?? {}
    if (typeof email !== 'string' || !valid(password))
      return res.status(400).json({ error: 'Перевірте пошту та пароль.' })
    const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } })
    const match = await bcrypt.compare(password, user?.passwordHash ?? dummyHash)
    if (!user?.active || !match) return res.status(401).json({ error: 'Неправильна пошта або пароль.' })
    const token = jwt.sign({ id: user.id, version: user.sessionVersion }, secret, { expiresIn: '8h' })
    res.cookie(cookie, token, { ...options, maxAge: 8 * 3600_000 }).json(profile(user))
  })

  router.use(async (req, res, next) => {
    let claims
    try {
      claims = jwt.verify(req.cookies[cookie], secret, { algorithms: ['HS256'] })
    } catch {
      return res.status(401).json({ error: 'Увійдіть в обліковий запис.' })
    }
    const user = await db.user.findUnique({ where: { id: claims.id } })
    if (!user?.active || user.sessionVersion !== claims.version)
      return res.status(401).json({ error: 'Сеанс завершено. Увійдіть повторно.' })
    req.user = user
    next()
  })

  router.get('/me', (req, res) => res.json(profile(req.user)))

  async function endSessions(req, res, changes = {}) {
    const { id, sessionVersion } = req.user
    const result = await db.user.updateMany({
      where: { id, sessionVersion },
      data: { ...changes, sessionVersion: { increment: 1 } }
    })
    res.clearCookie(cookie, options)
    if (!result.count) return res.status(401).json({ error: 'Сеанс завершено.' })
    res.json({ ok: true })
  }

  router.post('/logout', (req, res) => endSessions(req, res))
  router.post('/password', limit, async (req, res) => {
    const { current, password } = req.body ?? {}
    if (!valid(current) || !await bcrypt.compare(current, req.user.passwordHash))
      return res.status(400).json({ error: 'Поточний пароль неправильний.' })
    if (!valid(password) || [...password].length < 12 || password === current)
      return res.status(400).json({ error: 'Оберіть інший пароль від 12 символів до 72 байтів.' })
    return endSessions(req, res, { passwordHash: await bcrypt.hash(password, 12) })
  })
  return router
}

export function adminOnly(req, res, next) {
  if (req.user.role !== 'ADMIN') return res.status(403).json({ error: 'Доступ лише для адміністратора.' })
  next()
}
