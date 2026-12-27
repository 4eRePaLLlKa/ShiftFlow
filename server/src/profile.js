import express from 'express'

export function ageAt(birthday, today) {
  if (!birthday) return null
  return Number(today.slice(0,4)) - Number(birthday.slice(0,4)) -
    Number(today.slice(5) < birthday.slice(5))
}

function view(profile) {
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Kyiv'})
  const {birthday='',phone='',city='',photo=''} = profile ?? {}
  return {birthday,phone,city,photo,today,age:ageAt(birthday,today)}
}

export function validate(data,today) {
  const {birthday,phone,city,photo} = data ?? {}
  if (![birthday,phone,city,photo].every(v=>typeof v==='string')) return 'Перевірте поля профілю.'
  if (birthday && (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || birthday<'1900-01-01' ||
      birthday>today || !Number.isFinite(Date.parse(birthday)) ||
      new Date(birthday).toISOString().slice(0,10)!==birthday)) return 'Перевірте дату народження.'
  if (phone && (phone.length>30 || !/^\+?\d{7,15}$/.test(phone.replace(/[ ()-]/g,''))))
    return 'Номер телефону має містити від 7 до 15 цифр.'
  if (city.length>80) return 'Назва міста задовга.'
  if (photo && (photo.length>180000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo)))
    return 'Не вдалося обробити фото.'
}

export function profiles(db) {
  const router = express.Router()
  router.use((req,res,next)=>req.user.role==='EMPLOYEE' ? next() : res.sendStatus(403))
  router.get('/',async(req,res)=>{
    res.json(view(await db.employeeProfile.findUnique({where:{userId:req.user.id}})))
  })
  router.put('/',express.json({limit:'192kb'}),async(req,res)=>{
    const error=validate(req.body,view().today)
    if (error) return res.status(400).json({error})
    const {birthday,phone,city,photo}=req.body
    const userId=req.user.id
    const data={birthday,phone:phone.trim(),city:city.trim(),photo}
    res.json(view(await db.employeeProfile.upsert({where:{userId},create:{userId,...data},update:data})))
  })
  router.use((err,req,res,next)=>res.status(err.status || 500).json({error:'Не вдалося обробити профіль.'}))
  return router
}
