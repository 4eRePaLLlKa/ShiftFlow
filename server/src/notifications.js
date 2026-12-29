import express from 'express'

export async function admins(db,message,key=null) {
  const users=await db.user.findMany({where:{active:true,role:'ADMIN'},select:{id:true}})
  await db.notification.createMany({data:users.map(u=>({userId:u.id,message,key})),skipDuplicates:true})
}

export async function shortage(db,plan,previous) {
  if(plan.shortage && plan.shortage!==previous?.shortage)
    await admins(db,`Графік на ${plan.month} · Бракує ${plan.shortage} людино-год. Перевірте години нестачі в календарі.`)
}

export function changes(before,after) {
  const old=new Map(before.map(a=>[a.day,a.templateId]))
  const next=new Map(after.map(a=>[a.day,a.templateId]))
  return [...new Set([...old.keys(),...next.keys()])].filter(d=>old.get(d)!==next.get(d)).sort((a,b)=>a-b)
}

export async function publication(db,{month,team,shifts}) {
  const previous=await db.schedule.findMany({where:{month,published:true},include:{assignments:true}})
  const data=[]
  for(const {id:userId} of team) {
    const old=previous.find(p=>p.userId===userId)
    if(!old) data.push({userId,message:`Опубліковано ваш графік на ${month}. Відкрийте «Мій графік», щоб переглянути зміни.`})
    else {
      const days=changes(old.assignments,shifts.filter(s=>s.userId===userId))
      if(days.length) data.push({userId,message:`Оновлено ваш графік на ${month}. Змінені дні — ${days.join(', ')}.`})
    }
  }
  for(const p of previous) if(!team.some(t=>t.id===p.userId))
    data.push({userId:p.userId,message:`Ваш графік на ${month} знято з публікації.`})
  if(data.length) await db.notification.createMany({data})
}

const kyiv=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'})
const pad=n=>String(n).padStart(2,'0')

export async function reminders(db,{id:userId,role},now=new Date()) {
  const time=kyiv.format(now)
  const today=time.slice(0,10)
  const [year,m,d]=today.split('-').map(Number)
  const month=new Date(Date.UTC(year,m,1)).toISOString().slice(0,7)
  const data=[]
  if(d>=20) {
    const key='preferences-'+month
    const missing={preferences:{none:{month}},schedules:{none:{month,published:true}}}
    if(role==='ADMIN') {
      const count=await db.user.count({where:{...missing,role:'EMPLOYEE',active:true}})
      if(count) data.push({userId,key,message:`Без побажань на ${month} · ${count}. Актуальний список у розділі «Побажання».`})
    } else if(await db.user.count({where:{id:userId,...missing}}))
      data.push({userId,key,message:`Подайте побажання на ${month} у розділі «Мої побажання».`})
  }
  if(role==='EMPLOYEE') {
    const end=kyiv.format(new Date(now.getTime()+86400000))
    const dates=[...new Set([today,new Date(Date.UTC(year,m-1,d+1)).toISOString().slice(0,10),end.slice(0,10)])]
    const rows=await db.assignment.findMany({where:{OR:dates.map(date=>({
      day:Number(date.slice(8)),schedule:{userId,published:true,month:date.slice(0,7)}
    }))},include:{template:true,schedule:true}})
    for(const {day,schedule,template} of rows) {
      const start=schedule.month+'-'+pad(day)+' '+pad(template.startHour)+':00'
      if(start+':00'>time && start+':00'<=end)
        data.push({userId,key:'shift-'+start,message:`Незабаром зміна · ${start} за Києвом, тривалість ${template.duration} год.`})
    }
  }
  if(data.length) await db.notification.createMany({data,skipDuplicates:true})
}

export function notifications(db) {
  const router=express.Router()
  router.get('/',async(req,res)=>{
    const userId=req.user.id
    const take=20, skip=Number(req.query.skip ?? 0)
    if(!Number.isInteger(skip)||skip<0||skip>2147483647) return res.sendStatus(400)
    await reminders(db,req.user)
    const [rows,unread]=await Promise.all([
      db.notification.findMany({where:{userId},orderBy:{id:'desc'},skip,take:take+1,select:{id:true,message:true,read:true,createdAt:true}}),
      db.notification.count({where:{userId,read:false}})
    ])
    res.json({items:rows.slice(0,take),more:rows.length>take,unread})
  })
  router.patch('/:target',async(req,res)=>{
    const id=Number(req.params.target)
    const all=req.params.target==='all'
    if(!all && (!Number.isInteger(id)||id<1||id>2147483647)) return res.sendStatus(400)
    await db.notification.updateMany({where:{userId:req.user.id,read:false,...(all?{}:{id})},data:{read:true}})
    res.json({ok:true})
  })
  return router
}
