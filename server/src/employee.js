import {admins} from './notifications.js'
import {isDeepStrictEqual} from 'node:util'
import express from 'express'
import { withEndTime } from './shift.js'

const pad = n => String(n).padStart(2, '0')
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
})
const now = () => clock.format(new Date())
const columns = { daysOff: true, workDays: true, duration: true, period: true, overrides: true }
const validShift = s => [null,8,12].includes(s?.duration) && ['ANY','DAY','NIGHT'].includes(s?.period)

export function validPreference(month, data, today) {
  const [y, m] = month.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const { daysOff, workDays=[], overrides={} } = data ?? {}
  if (!Array.isArray(daysOff) || !Array.isArray(workDays)) return false
  const dates = [...daysOff,...workDays]
  return month >= today.slice(0,7) && dates.length === new Set(dates).size &&
    dates.every(day => Number.isInteger(day) && day >= 1 && day <= last) &&
    validShift(data) && !!overrides && typeof overrides==='object' && !Array.isArray(overrides) &&
    Object.entries(overrides).every(([key,value]) =>
      String(Number(key))===key && workDays.includes(Number(key)) &&
      validShift(value) && Object.keys(value).length===2)
}

function formatShift(month, {day, template}) {
  return { ...withEndTime(template), date: month + '-' + pad(day), day }
}

export function employee(db) {
  const router = express.Router()
  router.use('/:month', (req, res, next) => {
    if (req.user.role !== 'EMPLOYEE') return res.sendStatus(403)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(req.params.month)) return res.sendStatus(400)
    next()
  })
  router.get('/:month', async (req, res) => {
    const { id: userId, fullName, position } = req.user
    const { month } = req.params
    const time = now()
    const [preference, schedule, upcoming] = await Promise.all([
      db.preference.findUnique({where: {userId_month: {userId, month}}, select: columns}),
      db.schedule.findFirst({where: {userId, month, published:true},
        include: {assignments: {include: {template:true}, orderBy: {day:'asc'}}}}),
      db.assignment.findFirst({
        where: {schedule: {userId, published:true}, OR: [
          { schedule: {month: {gt:time.slice(0,7)}} },
          { schedule: {month: time.slice(0,7)}, day: {gt:Number(time.slice(8,10))} },
          { schedule: {month: time.slice(0,7)}, day:Number(time.slice(8,10)),
            template: {startHour: {gt:Number(time.slice(11,13))}} }
        ]},
        orderBy: [{schedule: {month:'asc'}}, {day:'asc'}],
        include: {template:true, schedule:true}
      })
    ])
    res.json({ userId, fullName, position, preference, today: time.slice(0,10),
      shifts: schedule ? schedule.assignments.map(a => formatShift(month,a)) : null,
      next: upcoming ? formatShift(upcoming.schedule.month, upcoming) : null })
  })
  router.put('/:month', async (req, res) => {
    const userId = req.user.id
    const month = req.params.month
    if (!validPreference(month, req.body, now()))
      return res.status(400).json({error:'Перевірте дати, період та тривалість зміни.'})
    const { daysOff, workDays=[], duration, period, overrides={} } = req.body
    const data = {daysOff:daysOff.sort((a,b)=>a-b), workDays:workDays.sort((a,b)=>a-b), duration, period, overrides}
    const where={userId_month:{userId,month}}
    const result=await db.$transaction(async tx=>{
      const previous=await tx.preference.findUnique({where,select:columns})
      const saved=await tx.preference.upsert({where,create:{userId,month,...data},update:data,select:columns})
      if(!isDeepStrictEqual(previous,saved))
        await admins(tx,`${req.user.fullName || req.user.email} · ${previous?'Оновлено':'Подано'} побажання на ${month}.`)
      return saved
    })
    res.json(result)
  })
  router.use((err, req, res, next) => res.status(500).json({error:'Помилка роботи з базою даних.'}))
  return router
}
