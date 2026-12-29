import {publication,shortage} from './notifications.js'
import {readSettings,staffing} from './settings.js'
import express from 'express'
import { createHash, randomUUID } from 'node:crypto'
import { adminOnly } from './auth.js'
import { today } from './forecast.js'
import { monthlyDemand } from './analytics.js'
import { plan } from './planner.js'
import { positions } from './staff.js'

function fail(message,status=400) {
  throw Object.assign(new Error(message),{status})
}

async function generate(tx,month,body,fixed) {
  const {source}=body ?? {}
  if (!['demo','manual'].includes(source)) fail('Перевірте джерело прогнозу.')
  const config=await readSettings(tx)
  const {productivity}=config
  const {rest,limit,consecutive}=fixed ? body : config
  const rules=staffing(config)
  const current=today()
  if (month<current.slice(0,7)) fail('Генерація за минулі місяці недоступна.')
  const [year,m]=month.split('-').map(Number)
  const monthAt=delta=>new Date(Date.UTC(year,m-1+delta,1)).toISOString().slice(0,7)
  const adjacent=[monthAt(-1),monthAt(1)]
  const employees=await tx.user.findMany({
    where:{active:true,role:'EMPLOYEE'},orderBy:{id:'asc'},
    select:{id:true,email:true,fullName:true,position:true,
      preferences:{where:{month:{in:[month,adjacent[1]]}}},
      schedules:{where:{month:{in:adjacent}},include:{assignments:{include:{template:true}}}}}
  })
  const templates=await tx.shiftTemplate.findMany({where:fixed?{OR:[{active:true},{id:{in:fixed.map(s=>s.templateId)}}]}:{active:true},orderBy:{id:'asc'}})
  if (!templates.length) fail('Немає шаблонів змін.')
  const demand=await monthlyDemand(tx,month,source,productivity,current,rules)
  if (demand.every(v=>v===null)) fail('Немає історії для прогнозу. Додайте замовлення або виберіть демонстраційні дані.')
  const result=plan({month,demand,employees,templates,rest,limit,fixed,rules,consecutive})
  return {...result,demand,source,rest,limit,productivity,templates,rules,consecutive}
}

async function writeSchedules(tx,snapshot,published) {
  const {month}=snapshot
  await tx.schedule.deleteMany({where:{month}})
  await tx.schedule.createMany({data:snapshot.team.map(p=>({month,userId:p.id,published}))})
  const schedules=await tx.schedule.findMany({where:{month}})
  const ids=new Map(schedules.map(s=>[s.userId,s.id]))
  if (snapshot.shifts.length) await tx.assignment.createMany({data:snapshot.shifts.map(
    ({day,templateId,userId})=>({day,templateId,scheduleId:ids.get(userId)}))})
}

const transaction={isolationLevel:'Serializable',timeout:20000}
const fingerprint=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

export function plans(db) {
  const router=express.Router()
  router.use(adminOnly)
  router.param('month',(req,res,next,month)=>{
    if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({error:'Некоректний місяць.'})
    next()
  })
  router.get('/:month',async(req,res)=>{
    const {month}=req.params
    const report=await db.planReport.findUnique({where:{month}})
    const existing=await db.schedule.findMany({where:{month},select:{published:true}})
    const templates=await db.shiftTemplate.findMany({where:{OR:[{active:true},{id:{in:report?.snapshot.shifts.map(s=>s.templateId) ?? []}}]},orderBy:{id:'asc'}})
    const saved=report ? {...report.snapshot,templates} : null
    if (saved) {
      const users=await db.user.findMany({where:{role:'EMPLOYEE',active:true,position:{in:positions}},
        select:{id:true,fullName:true,email:true,position:true},orderBy:{id:'asc'}})
      const known=new Set(saved.team.map(p=>p.id))
      const added=users.filter(u=>!known.has(u.id))
      saved.added=added.length
      for (const u of added) saved.team.push({id:u.id,name:u.fullName || u.email,
        role:positions.indexOf(u.position),hours:0,nights:0,days:0,issues:0})
    }
    const {rest,limit,consecutive,minimum,leaders,weights}=await readSettings(db)
    res.json({settings:{rest,limit,consecutive,minimum,leaders,weights},saved,exists:existing.length>0,locked:existing.some(s=>s.published)})
  })
  router.post('/:month',async(req,res)=>{
    const {month}=req.params
    const response=await db.$transaction(async tx=>{
      const existing=await tx.schedule.findMany({where:{month},orderBy:{id:'asc'},include:{assignments:{orderBy:{day:'asc'}}}})
      if (existing.some(s=>s.published)) fail('Місяць уже опубліковано.',409)
      const snapshot=await generate(tx,month,req.body)
      const token=createHash('sha256').update(JSON.stringify({existing,snapshot})).digest('hex')
      if (!req.body.save) return {snapshot,token,exists:existing.length>0}
      if (req.body.token!==token) fail('Дані змінилися. Сформуйте новий перегляд.',409)
      if (!snapshot.team.length) fail('Спочатку додайте активних працівників із посадами.')
      if (existing.length && req.body.replace!==true) fail('Потрібне підтвердження заміни чернетки.',409)
      snapshot.revision=randomUUID()
      await shortage(tx,snapshot,(await tx.planReport.findUnique({where:{month}}))?.snapshot)
      await writeSchedules(tx,snapshot,false)
      await tx.planReport.upsert({where:{month},create:{month,snapshot},update:{snapshot}})
      return {snapshot}
    },{isolationLevel:'Serializable',timeout:20000})
    res.json(response)
  })
  router.patch('/:month',async(req,res)=>{
    const {month}=req.params
    const {action,revision,userId,day,templateId,token}=req.body ?? {}
    if (!['edit','publish'].includes(action)) fail('Невідома дія.')
    const response=await db.$transaction(async tx=>{
      const report=await tx.planReport.findUnique({where:{month}})
      const saved=report?.snapshot
      if (!saved || (saved.revision ?? null)!==revision)
        fail('Графік змінився. Відкрийте місяць повторно.',409)
      const published=await tx.schedule.count({where:{month,published:true}})>0
      if (action==='publish' && published && !saved.pending)
        fail('Ця версія вже опублікована.',409)
      let fixed=saved.shifts
      if (action==='edit') {
        if (!Number.isInteger(userId) || !Number.isInteger(day) || day<1 ||
            day>new Date(Date.UTC(...month.split('-').map(Number),0)).getUTCDate() ||
            !(templateId===null || Number.isInteger(templateId))) fail('Перевірте дату та зміну.')
        if(templateId!==null && !await tx.shiftTemplate.findFirst({where:{id:templateId,active:true}}))
          fail('Шаблон більше не активний.')
        fixed=fixed.filter(s=>s.userId!==userId || s.day!==day)
        if (templateId!==null) fixed.push({userId,day,templateId})
      }
      const base=saved.consecutive ? saved : {...saved,consecutive:31}
      const snapshot=await generate(tx,month,base,fixed)
      if (!snapshot.team.length) fail('Немає активних працівників із посадами.')
      const check=fingerprint({action,revision,snapshot,published})
      if (!token) {
        const changed=snapshot.shifts.find(s=>s.userId===userId && s.day===day)
        const person=snapshot.team.find(p=>p.id===userId)
        const warnings=changed?.issues ?? snapshot.unmet.find(s=>s.userId===userId && s.day===day)?.issues ?? []
        return {token:check,hours:person?.hours,warnings,shortage:snapshot.shortage,
          unknown:snapshot.unknown.length,issues:snapshot.unmet.length+snapshot.shifts.filter(s=>s.issues.length).length}
      }
      if (token!==check) fail('Умови змінилися. Перевірте графік ще раз.',409)
      snapshot.revision=randomUUID()
      snapshot.pending=published && action==='edit'
      await shortage(tx,snapshot,saved)
      if (action==='publish') await publication(tx,snapshot)
      if (!snapshot.pending) await writeSchedules(tx,snapshot,action==='publish')
      await tx.planReport.update({where:{month},data:{snapshot}})
      return {saved:snapshot,exists:true,locked:published || action==='publish'}
    },transaction)
    res.json(response)
  })
  router.use((err,req,res,next)=>{
    if (err.status) return res.status(err.status).json({error:err.message})
    if (err.code==='P2034') return res.status(409).json({error:'Графік змінився. Повторіть генерацію.'})
    console.error(err)
    res.status(500).json({error:'Не вдалося обробити графік.'})
  })
  return router
}
