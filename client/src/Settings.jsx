import { useEffect, useState } from 'react'
import { Save, RotateCcw, Pencil, Plus } from 'lucide-react'

const section='rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5'
const field='mt-2 w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5 text-base outline-teal-700'
const button='inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50'
const primary='inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50'
const heading='text-lg font-semibold'
const layout='grid gap-4 sm:grid-cols-2'
const time=n=>String(n%24).padStart(2,'0')+':00'
const range=t=>time(+t.startHour)+' – '+time(+t.startHour + +t.duration)+(+t.startHour + +t.duration>=24?' (+1)':'')
const roles=['Комплектувальники','Пакувальники','Вантажники']
const fields=[
  ['productivity','Замовлень на працівника за годину',1,1000000],
  ['rest','Мінімальний відпочинок, год',1,48],
  ['limit','Ліміт годин на місяць',8,744],
  ['consecutive','Максимум робочих днів поспіль',1,31],
  ['minimum','Мінімум працівників на годину',0,500],
  ['leaders','Із них старших зміни щонайменше',0,500]
]
async function request(path='',method='GET',body){
  const res=await fetch('/api/settings'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(res.status===401) location.reload()
  const result=await res.json()
  if(!res.ok) throw Error(result.error)
  return result
}

export default function Settings({onName}) {
  const [data,setData]=useState(null)
  const [config,setConfig]=useState(null)
  const [edit,setEdit]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  useEffect(()=>{
    request().then(r=>{setData(r);setConfig(r.config)}).catch(e=>setError(e.message))
  },[])
  const dirty=JSON.stringify(data?.config)!==JSON.stringify(config) || !!edit
  useEffect(()=>{
    if(!dirty) return
    function warn(e){e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function update(changes){setConfig({...config,...changes});setMessage('');setError('')}
  async function submit(type,template){
    const isTemplate=type==='template'
    const reset=type==='reset'
    if(reset && !confirm('Відновити початкові контакти, правила і п’ять шаблонів? Наявні призначення збережуться.')) return
    setBusy(true);setError('');setMessage('')
    try{
      const body=reset?{reset:true}:isTemplate?{...template,startHour:+template.startHour,duration:+template.duration}:
        {...config,...Object.fromEntries(fields.map(([key])=>[key,+config[key]])),weights:config.weights.map(Number)}
      const result=await request(isTemplate?'/templates':'',isTemplate?'POST':'PUT',body)
      setData(result)
      if(!isTemplate){setConfig(result.config);onName(result.config.name)}
      if(isTemplate || reset) setEdit(null)
      setMessage(reset?'Початкові налаштування відновлено.':isTemplate?'Шаблони оновлено.':'Налаштування збережено.')
    }catch(e){setError(e.message)}
    finally{setBusy(false)}
  }
  if(!config) return <p className={error?'':'loading'}>{error || 'Завантаження…'}</p>
  const numeric=([key,title,min,max])=><label key={key}>{title}
    <input required type="number" className={field} min={min} max={max} value={config[key]} onChange={e=>update({[key]:e.target.value})}/></label>
  const total=config.weights.reduce((n,w)=>n+Number(w),0)
  return <fieldset disabled={busy} className="min-w-0 space-y-5 text-sm">
    <form className="space-y-5" onSubmit={e=>{e.preventDefault();submit('config')}}>
      <section className={section}>
        <h2 className={heading}>Загальна інформація</h2>
        <div className={layout}>{[['name','Назва складу','text'],['address','Адреса','text'],['phone','Контактний телефон','tel'],['email','Електронна пошта','email']].map(([key,label,type])=>
          <label key={key}>{label}<input className={field} required={key==='name'} maxLength={key==='name'?80:200} type={type} value={config[key]} onChange={e=>update({[key]:e.target.value})}/></label>)}</div>
      </section>
      <section className={section}>
        <h2 className={heading}>Параметри планування</h2>
        <div className={layout}>{fields.slice(0,4).map(numeric)}</div>
        <p className="text-slate-600">Нові ліміти діятимуть під час наступної генерації. Робочий день рахується за датою початку зміни.</p>
      </section>
      <section className={section}>
        <h2 className={heading}>Потреба в персоналі</h2>
        <div className={layout}>{fields.slice(4).map(numeric)}</div>
        <p className="text-slate-600">Спочатку виділяємо місця для старших. Решту розподіляємо за вагами. Наприклад, 2 : 1 : 1 означає 50%, 25% і 25%.</p>
        <div className="grid gap-4 sm:grid-cols-3">{roles.map((r,i)=><label key={r}>{r}
          <input type="number" className={field} required min="0" max="100" value={config.weights[i]}
            onChange={e=>update({weights:config.weights.map((w,j)=>i===j?e.target.value:w)})}/>
          <span className="text-teal-700">{total?(100*config.weights[i]/total).toFixed(1)+'%':'—'}</span></label>)}</div>
        <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">{config.weights.map((w,i)=>
          <span key={i} style={{flex:Number(w),background:['#0d9488','#6366d8','#f59e0b'][i]}}/>)}</div>
      </section>
      <div className="flex flex-wrap gap-3">
        <button className={primary}><Save size={16}/>Зберегти налаштування</button>
        <button type="button" className={button} onClick={()=>submit('reset')}><RotateCcw size={16}/>Відновити початкові налаштування</button>
      </div>
    </form>
    {(error || message) && <p role={error?'alert':'status'} className={error?'text-red-700':'text-teal-700'}>{error || message}</p>}
    <section className={section}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={heading}>Шаблони змін</h2>
        <button disabled={!!edit} className={button} onClick={()=>{setEdit({name:'',startHour:8,duration:8,active:true});setMessage('')}}><Plus size={16}/>Новий шаблон</button>
      </div>
      <p className="text-slate-600">Шаблони зберігаються окремо. Редагування та деактивація не змінюють попередніх призначень.</p>
      {edit && <form className="space-y-4 rounded-xl bg-slate-50 p-4" onSubmit={e=>{e.preventDefault();submit('template',edit)}}>
        <div className={layout}>
          <label>Назва зміни<input className={field} required maxLength={60} value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>
          <label>Початок<select className={field} value={edit.startHour} onChange={e=>setEdit({...edit,startHour:+e.target.value})}>
            {Array.from({length:24},(_,h)=><option key={h} value={h}>{time(h)}</option>)}</select></label>
          <label>Тривалість<select className={field} value={edit.duration} onChange={e=>setEdit({...edit,duration:+e.target.value})}>
            <option value="8">8 год</option><option value="12">12 год</option></select></label>
          <p className="self-end py-3 font-semibold text-teal-800">{range(edit)}</p>
        </div>
        <button className={primary}>Зберегти шаблон</button> <button type="button" className={button} onClick={()=>{setEdit(null);setError('')}}>Скасувати</button>
      </form>}
      {data.templates.map(t=><div key={t.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        <div className="mr-auto min-w-0 break-words"><b>{t.name}</b><p className="text-slate-600">{range(t)} · {t.duration} год</p></div>
        <span className={t.active?'text-teal-700':'text-slate-500'}>{t.active?'Активний':'Неактивний'}</span>
        <button disabled={!!edit} className={button} onClick={()=>{setEdit(t);setMessage('');setError('')}}><Pencil size={14}/>Редагувати</button>
        <button disabled={!!edit} className={button} onClick={()=>submit('template',{...t,active:!t.active})}>{t.active?'Деактивувати':'Активувати'}</button>
      </div>)}
    </section>
  </fieldset>
}
