import express from 'express'
import { adminOnly } from './auth.js'

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone:'Europe/Kyiv' })
const iso = d => d.toISOString().slice(0,10)
const weekday = date => new Date(date).getUTCDay()
const valid = date => typeof date === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(date)
  && Number.isFinite(Date.parse(date)) && iso(new Date(date)) === date

export function startDate(end) {
  const d = new Date(end)
  const day = d.getUTCDate()
  d.setUTCMonth(d.getUTCMonth()-3,1)
  const last = new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0))
  d.setUTCDate(Math.min(day,last.getUTCDate()))
  return iso(d)
}

export function demoHistory(end) {
  const rows = []
  const curve = [13,10,9,8,11,22,40,61,86,112,138,127,108,126,159,144,122,101,94,83,65,45,30,19]
  for (let d=new Date(startDate(end)); iso(d)<end; d.setUTCDate(d.getUTCDate()+1)) {
    const factor = [0.65,1.13,1,0.96,1.04,1.18,0.8][d.getUTCDay()]
    curve.forEach((base,hour) => {
      const variation = 1 + 0.1*Math.sin(d.getTime()/86400000*13+hour*7)
      rows.push({demo:true,date:iso(d),hour,orders:Math.round(base*factor*variation)})
    })
  }
  return rows
}

export function historyDates(date,current) {
  const last = new Date(date < current ? date : current)
  const distance = (last.getUTCDay()-weekday(date)+7)%7 || 7
  last.setUTCDate(last.getUTCDate()-distance)
  return Array.from({length:4},(_,i)=>iso(new Date(last.getTime()-i*7*86400000)))
    .filter(d=>d>='1900-01-01')
}

export function predict(history, date, productivity) {
  const samples = Array.from({length:24},()=>[])
  for (const row of history) {
    if (row.date < date && weekday(row.date) === weekday(date)) samples[row.hour].push(row)
  }
  const rows = samples.map((list,hour) => {
    const recent = list.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,4)
    const n = recent.length
    if (!n) return {hour,orders:null,staff:null,n}
    const weighted = recent.reduce((sum,r,i)=>sum+r.orders*(n-i),0)
    const orders = Math.round(weighted/(n*(n+1)/2))
    return {hour,orders,staff:Math.ceil(orders/productivity),n}
  })
  const max = Math.max(...rows.map(r=>r.orders ?? 0))
  return rows.map(r=>({...r,peak:max>0 && r.orders===max}))
}

export function forecast(db) {
  const router = express.Router()
  router.use(adminOnly)
  router.get('/', async (req,res)=>{
    const { date, source } = req.query
    if (!valid(date) || !['demo','manual'].includes(source)) return res.sendStatus(400)
    const demo = source === 'demo'
    const current = today()
    const end = date < current ? date : current
    const from = startDate(end)
    const [history,actual,setting] = await Promise.all([
      db.hourlyOrder.findMany({where:{demo,date:{gte:from,lt:end}}}),
      db.hourlyOrder.findMany({where:{demo,date},orderBy:{hour:'asc'}}),
      db.forecastSetting.findUnique({where:{id:1}})
    ])
    const productivity = setting?.productivity ?? 10
    res.json({current,from,end,actual,productivity,suggestions:historyDates(date,current),rows:predict(history,date,productivity)})
  })
  router.put('/history', async (req,res)=>{
    const {date,values} = req.body ?? {}
    if (!valid(date) || date>=today() || !Array.isArray(values) || values.length!==24 ||
        !values.every(v=>v===null || (Number.isInteger(v) && v>=0 && v<=1000000)))
      return res.status(400).json({error:'Вкажіть минулу дату та цілі значення від 0 до 1 000 000.'})
    const data = values.flatMap((orders,hour)=>orders===null?[]:[{date,hour,orders,demo:false}])
    await db.$transaction([
      db.hourlyOrder.deleteMany({where:{demo:false,date}}),
      ...(data.length ? [db.hourlyOrder.createMany({data})] : [])
    ])
    res.json({saved:data.length})
  })
  router.put('/productivity', async (req,res)=>{
    const productivity = req.body?.productivity
    if (!Number.isInteger(productivity) || productivity<1 || productivity>1000000)
      return res.status(400).json({error:'Вкажіть ціле число від 1 до 1 000 000.'})
    res.json(await db.forecastSetting.upsert({where:{id:1},create:{id:1,productivity},update:{productivity}}))
  })
  router.post('/demo', async (req,res)=>{
    const data = demoHistory(today())
    const result = await db.hourlyOrder.createMany({data,skipDuplicates:true})
    res.json({added:result.count})
  })
  router.use((err,req,res,next)=>res.status(500).json({error:'Не вдалося обробити дані прогнозу.'}))
  return router
}
