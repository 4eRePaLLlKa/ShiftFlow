import express from 'express'
import { PrismaClient } from '@prisma/client'
import { fileURLToPath } from 'node:url'
import { withEndTime } from './shift.js'

const db = new PrismaClient()
const app = express()
app.get('/api/shifts', async (req, res) => {
  try {
    const shifts = await db.shiftTemplate.findMany({ orderBy: { id: 'asc' } })
    res.json(shifts.map(withEndTime))
  } catch (error) {
    console.error(error)
    res.status(503).json({ error: 'База даних недоступна' })
  }
})
app.use(express.static(fileURLToPath(new URL('../../client/dist/', import.meta.url))))
app.listen(3000, '127.0.0.1', () => console.log('http://127.0.0.1:3000'))
