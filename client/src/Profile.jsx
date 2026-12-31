import { useEffect, useState } from 'react'
import { Camera, Pencil, KeyRound, Phone, Cake, MapPin, Mail, BriefcaseBusiness, UserRound } from 'lucide-react'

async function loadProfile(body) {
  const response=await fetch('/api/profile',body ? {
    method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  } : {})
  if (response.status===401) location.reload()
  const data=await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}

async function avatar(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024)
    throw Error('Оберіть JPG, PNG або WebP до 5 МБ.')
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=320
  const ctx=canvas.getContext('2d')
  const side=Math.min(bitmap.width,bitmap.height)
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,320,320)
  ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,320,320)
  bitmap.close()
  return canvas.toDataURL('image/jpeg',0.85)
}

const button='inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100'
const field='mt-2 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-3 text-base outline-teal-600'

function Item({icon:Icon,title,value}) {
  return <div className="flex min-w-0 gap-3 rounded-xl bg-slate-50 p-4">
    <Icon size={18} className="mt-1 shrink-0 text-teal-700"/>
    <div className="min-w-0"><dt className="text-sm text-slate-500">{title}</dt>
      <dd className="mt-1 break-words font-semibold">{value || 'Не вказано'}</dd></div>
  </div>
}

export default function Profile({user,fullName,position,change}) {
  const [profile,setProfile]=useState(null)
  const [draft,setDraft]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [saved,setSaved]=useState(false)
  useEffect(()=>{
    loadProfile().then(setProfile).catch(()=>setError('Не вдалося завантажити профіль.'))
  },[])
  if (!profile) return <p className={error?'':'loading'}>{error || 'Завантаження…'}</p>
  const photo=(draft ?? profile).photo
  const initials=(fullName || user.email).split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()
  async function choose(e) {
    const file=e.target.files[0]
    e.target.value=''
    if (!file) return
    setBusy(true);setError('')
    try {
      const photo=await avatar(file)
      setDraft(prev=>({...prev,photo}))
    } catch(e) {setError(e.name==='Error'?e.message:'Не вдалося відкрити фото.')}
    finally {setBusy(false)}
  }
  async function save(e) {
    e.preventDefault()
    setError('');setBusy(true)
    try {
      const {birthday,city,phone,photo}=draft
      setProfile(await loadProfile({birthday,city,phone,photo}))
      setDraft(null);setSaved(true)
    } catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  const years=profile.age
  const suffix=new Intl.PluralRules('uk').select(years)
  return <form onSubmit={save} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <fieldset disabled={busy} className="min-w-0">
      <section className="profile-cover flex flex-wrap items-center gap-5 border-b border-slate-200 bg-teal-50 p-6 sm:p-8">
        {photo ? <img className="size-24 rounded-full object-cover ring-4 ring-white" src={photo} alt="Фото профілю"/> :
          <div className="grid size-24 place-items-center rounded-full bg-teal-800 text-3xl font-semibold text-white ring-4 ring-white">{initials}</div>}
        <div className="mr-auto min-w-0">
          <h2 className="break-words text-xl font-bold">{fullName || 'Працівник'}</h2>
          <p className="mt-1 text-slate-600">{position || 'Посаду не вказано'}</p>
          {draft && <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className={button+' cursor-pointer focus-within:ring-2'}><Camera size={17}/>{photo?'Замінити фото':'Додати фото'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose}/></label>
            {photo && <button type="button" className="text-sm text-red-700" onClick={()=>setDraft({...draft,photo:''})}>Видалити фото</button>}
            <span className="text-xs text-slate-600">JPG, PNG, WebP до 5 МБ</span>
          </div>}
        </div>
        {!draft && <button type="button" className={button} onClick={()=>{setDraft(profile);setSaved(false)}}><Pencil size={16}/>Редагувати профіль</button>}
      </section>
      <section className="space-y-5 p-6 sm:p-8">
        <h3 className="text-lg font-semibold">Особисті дані</h3>
        {draft ? <div className="grid gap-5 text-sm sm:grid-cols-2">
          <label className="min-w-0">Дата народження<input className={field} type="date" min="1900-01-01" max={profile.today} value={draft.birthday} onChange={e=>setDraft({...draft,birthday:e.target.value})}/></label>
          <label>Телефон<input type="tel" autoComplete="tel" className={field} placeholder="+380 XX XXX XX XX" maxLength={30} value={draft.phone} onChange={e=>setDraft({...draft,phone:e.target.value})}/></label>
          <label>Місто<input className={field} maxLength={80} value={draft.city} onChange={e=>setDraft({...draft,city:e.target.value})}/></label>
        </div> : <dl className="grid gap-3 sm:grid-cols-2">
          <Item icon={Cake} title="Дата народження" value={profile.birthday && new Date(profile.birthday).toLocaleDateString('uk-UA',{timeZone:'UTC'})}/>
          <Item icon={UserRound} title="Вік" value={years!=null && years+' '+(suffix==='one'?'рік':suffix==='few'?'роки':'років')}/>
          <Item icon={Phone} title="Телефон" value={profile.phone}/>
          <Item icon={MapPin} title="Місто" value={profile.city}/>
        </dl>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        {saved && <p role="status" className="text-teal-700">Профіль оновлено.</p>}
        {draft && <div className="flex flex-wrap gap-3">
          <button className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white">Зберегти зміни</button>
          <button type="button" className={button} onClick={()=>{setDraft(null);setError('')}}>Скасувати</button>
        </div>}
      </section>
      <section className="space-y-5 border-t border-slate-100 p-6 sm:p-8">
        <h3 className="text-lg font-semibold">Робочий акаунт</h3>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Item icon={Mail} title="Електронна пошта" value={user.email}/>
          <Item icon={BriefcaseBusiness} title="Посада" value={position}/>
        </dl>
        {!draft && <button type="button" className={button} onClick={change}><KeyRound size={16}/>Змінити пароль</button>}
      </section>
    </fieldset>
  </form>
}
