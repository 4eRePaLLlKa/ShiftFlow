import express from 'express'
import { adminOnly } from './auth.js'

export const defaults = {name:'Склад',address:'',phone:'',email:'',productivity:10,rest:12,limit:168,
  consecutive:6,minimum:0,leaders:1,weights:[2,1,1]}
const original=[['Ранкова',6,8],['Денна',14,8],['Нічна',22,8],['Денна подовжена',8,12],['Нічна подовжена',20,12]]
const range=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
function requireValue(ok,message){
  if(!ok) throw Object.assign(Error(message),{status:400})
}
export function validateSettings(body){
  const values={}
  for(const key of ['name','address','phone','email']){
    requireValue(typeof body?.[key]==='string' && body[key].length<=200,'Перевірте контактні дані.')
    values[key]=body[key].trim()
  }
  requireValue(values.name && values.name.length<=80,'Вкажіть назву до 80 символів.')
  requireValue(!values.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email),'Невірна пошта.')
  requireValue(!values.phone || /^\+?\d{7,15}$/.test(values.phone.replace(/[ ()-]/g,'')),'Перевірте номер телефону.')
  for(const [key,min,max] of [['rest',1,48],['limit',8,744],['productivity',1,1000000],
    ['consecutive',1,31],['minimum',0,500],['leaders',0,500]]){
    requireValue(range(body[key],min,max),'Перевірте числові параметри.')
    values[key]=body[key]
  }
  const w=body.weights
  requireValue(Array.isArray(w)&&w.length===3&&w.every(v=>range(v,0,100))&&w.some(Boolean),'Задайте хоча б одну додатну вагу.')
  return {...values,weights:w}
}
export async function readSettings(db){
  const row=await db.forecastSetting.findUnique({where:{id:1}})
  return {...defaults,...row?.config,productivity:row?.productivity ?? defaults.productivity}
}
export function staffing({minimum,leaders,weights}){
  return {minimum,leaders,weights}
}
export function settings(db){
  const router=express.Router()
  router.use(adminOnly)
  const list=async tx=>({config:await readSettings(tx),
    templates:await tx.shiftTemplate.findMany({where:{archived:false},orderBy:{startHour:'asc'}})})
  router.get('/',async(req,res)=>res.json(await list(db)))
  router.put('/',async(req,res)=>{
    const reset=req.body?.reset===true
    const {productivity,...config}=reset?defaults:validateSettings(req.body)
    res.json(await db.$transaction(async tx=>{
      await tx.forecastSetting.upsert({where:{id:1},update:{config,productivity},create:{id:1,config,productivity}})
      if(reset){
        await tx.shiftTemplate.updateMany({where:{archived:false},data:{active:false,archived:true}})
        await tx.shiftTemplate.createMany({data:original.map(([name,startHour,duration])=>({name,startHour,duration}))})
      }
      return list(tx)
    },{isolationLevel:'Serializable'}))
  })
  router.post('/templates',async(req,res)=>{
    const {id,name,startHour,duration,active}=req.body ?? {}
    requireValue(typeof name==='string' && name.trim() && name.length<=60 && range(startHour,0,23) &&
      [8,12].includes(duration) && typeof active==='boolean','Перевірте назву, час і тривалість.')
    res.json(await db.$transaction(async tx=>{
      if(id!==undefined){
        requireValue(Number.isInteger(id),'Невідомий шаблон.')
        const changed=await tx.shiftTemplate.updateMany({where:{id,archived:false},data:{archived:true,active:false}})
        requireValue(changed.count,'Шаблон уже змінено. Оновіть сторінку.')
      }
      await tx.shiftTemplate.create({data:{name:name.trim(),startHour,duration,active}})
      requireValue(await tx.shiftTemplate.count({where:{active:true,archived:false}}),'Залиште хоча б один активний шаблон.')
      return list(tx)
    },{isolationLevel:'Serializable'}))
  })
  router.use((err,req,res,next)=>{
    if(err.code==='P2002') return res.status(409).json({error:'Таку назву вже використано.'})
    res.status(err.status||500).json({error:err.status?err.message:'Не вдалося обробити налаштування. Оновіть сторінку.'})
  })
  return router
}
