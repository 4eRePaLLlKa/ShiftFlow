import {notifications} from './notifications.js'
import { settings } from './settings.js'
import { analytics } from './analytics.js'
import { profiles } from './profile.js'
import { plans } from './plans.js'
import { forecast } from './forecast.js'
import { employee } from './employee.js'
import { staff } from './staff.js'
import { auth, adminOnly } from './auth.js'
process.loadEnvFile(new URL('../.env', import.meta.url))
import express from 'express'
import { PrismaClient } from '../generated/warehouse-v4/index.js'
import { fileURLToPath } from 'node:url'
import { withEndTime } from './shift.js'

const db = new PrismaClient()
const app = express()
app.use('/api', auth(db, process.env.JWT_SECRET))
app.use('/api/notifications', notifications(db))
app.use('/api/settings', settings(db))
app.use('/api/profile', profiles(db))
app.use('/api/analytics', analytics(db))
app.use('/api/plans', plans(db))
app.use('/api/forecast', forecast(db))
app.use('/api/employee', employee(db))
app.use('/api/employees', staff(db))
app.get('/api/shifts', adminOnly, async (req, res) => {
  try {
    const shifts = await db.shiftTemplate.findMany({ where:{active:true,archived:false}, orderBy: { id: 'asc' } })
    res.json(shifts.map(withEndTime))
  } catch (error) {
    console.error(error)
    res.status(503).json({ error: 'База даних недоступна' })
  }
})
app.use(express.static(fileURLToPath(new URL('../../client/dist/', import.meta.url))))
app.listen(3000, '127.0.0.1', () => console.log('http://127.0.0.1:3000'))
