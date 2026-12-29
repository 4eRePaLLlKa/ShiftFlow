import { splitDemand } from './planner.js'
import { predict, startDate, today } from './forecast.js'
import { adminOnly } from './auth.js'
import express from 'express'

export async function monthlyDemand(db,month,source,productivity,current=today(),rules={}) {
  const first=month+'-01'
  const days=new Date(Date.UTC(...month.split('-').map(Number),0)).getUTCDate()
  const history=await db.hourlyOrder.findMany({where:{demo:source==='demo',
    date:{gte:startDate(first<current?first:current),lt:current}}})
  const demand=[]
  for (let day=1;day<=days;day++) {
    const date=month+'-'+String(day).padStart(2,'0')
    const from=startDate(date<current?date:current)
    const rows=predict(history.filter(r=>r.date>=from),date,productivity,rules)
    demand.push(...rows.map(r=>r.staff))
  }
  return demand
}

export function analyze({team,shifts,demand,positions,rules},preferences,prior) {
  const people=new Map(team.map(({id,name,role})=>[id,{id,name,role,hours:0,night:0,day:0,
    met:0,total:0,starts:new Set(),worked:new Set()}]))
  const prefs=new Map(preferences.map(p=>[p.userId,p]))
  const hours=demand.map(n=>({need:n===null?null:splitDemand(n,rules),assigned:positions.map(()=>0)}))
  function cover(p,start,end) {
    for(let i=Math.max(0,start);i<Math.min(hours.length,end);i++){
      hours[i].assigned[p.role]++
      p.worked.add(Math.floor(i/24)+1)
    }
  }
  function check(p,ok) {
    p.total++
    if(ok) p.met++
  }
  for(const a of prior) {
    const p=people.get(a.userId)
    if(p) cover(p,0,a.start+a.duration-24)
  }
  for(const s of shifts) {
    const p=people.get(s.userId)
    const start=(s.day-1)*24+s.start
    cover(p,start,start+s.duration)
    const night=s.start>=20 || s.start<6
    p[night?'night':'day']++
    p.starts.add(s.day)
    p.hours+=s.duration
    const pref=prefs.get(p.id)
    if(!pref || pref.daysOff.includes(s.day)) continue
    const choice=pref.overrides?.[s.day] ?? pref
    if(choice.duration) check(p,choice.duration===s.duration)
    if(choice.period!=='ANY') check(p,choice.period===(night?'NIGHT':'DAY'))
  }
  for(const p of people.values()){
    const pref=prefs.get(p.id)
    for(const d of pref?.workDays ?? []) check(p,p.starts.has(d))
    for(const d of pref?.daysOff ?? []) check(p,!p.worked.has(d))
    delete p.starts
    delete p.worked
  }
  return {people:[...people.values()],hours,positions}
}

export function analytics(db) {
  const router=express.Router()
  router.use(adminOnly)
  router.get('/',async(req,res)=>{
    const months=await db.planReport.findMany({select:{month:true},orderBy:{month:'desc'}})
    res.json(months.map(m=>m.month))
  })
  router.get('/:month',async(req,res)=>{
    const {month}=req.params
    if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return res.sendStatus(400)
    const report=await db.planReport.findUnique({where:{month}})
    if(!report) return res.status(404).json({error:'За цей місяць немає збереженого графіка.'})
    const s=report.snapshot
    const previous=new Date(Date.parse(month+'-01')-86400000)
    const [published,preferences,carry,demand]=await Promise.all([
      db.schedule.count({where:{month,published:true}}),
      db.preference.findMany({where:{month}}),
      db.assignment.findMany({where:{day:previous.getUTCDate(),schedule:{month:previous.toISOString().slice(0,7)}},
        select:{schedule:{select:{userId:true}},template:{select:{startHour:true,duration:true}}}}),
      s.demand ?? monthlyDemand(db,month,s.source,s.productivity)
    ])
    const prior=carry.map(a=>({userId:a.schedule.userId,start:a.template.startHour,duration:a.template.duration}))
    res.json({...analyze({...s,demand},preferences,prior),source:s.source,reconstructed:!s.demand,
      status:s.pending?'Чернетка правок':published?'Опубліковано':'Чернетка'})
  })
  router.use((err,req,res,next)=>res.status(500).json({error:'Не вдалося розрахувати аналітику.'}))
  return router
}
