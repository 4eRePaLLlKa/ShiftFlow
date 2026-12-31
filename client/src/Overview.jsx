import {useState,useEffect} from 'react'
import {Users,Clock3,Sun,Moon,ArrowRight} from 'lucide-react'
import {summarize,groupSlots} from './analyticsMath'

const palette=['#0d9488','#6366df','#eda33c','#449add','#94a3b8']
const card='min-w-0 rounded-2xl border border-slate-200 bg-white p-5'
const label=m=>new Date(m+'-01T12:00:00').toLocaleDateString('uk-UA',{month:'long',year:'numeric'})
async function get(url){
  const r=await fetch('/api/analytics'+url)
  if(!r.ok) throw Error()
  return r.json()
}

export default function Overview({people,positions,navigate}){
  const [months,setMonths]=useState([])
  const [month,select]=useState('')
  const [data,set]=useState()
  const [day,choose]=useState(0)
  useEffect(()=>{
    let live=true
    get('').then(list=>{
      if(!live)return
      setMonths(list)
      const current=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Kyiv'}).slice(0,7)
      if(list.length)select(list.includes(current)?current:list[0])
      else set(null)
    }).catch(()=>set(false))
    return ()=>{live=false}
  },[])
  useEffect(()=>{
    if(!month)return
    let live=true
    get('/'+month).then(d=>{if(live)set(d)}).catch(()=>{if(live)set(false)})
    return ()=>{live=false}
  },[month])
  const active=people.filter(p=>p.active)
  let offset=0
  const roles=[...positions,null].map((role,i)=>{
    const count=active.filter(p=>p.position===role).length
    const start=offset
    offset+=100*count/(active.length||1)
    return {name:role||'Без посади',count,color:palette[i%palette.length],stop:start+'% '+offset+'%'}
  }).filter(r=>r.count)
  const stats=data && summarize(data,'')
  const bars=stats?groupSlots(stats.slots,0):[]
  const peak=Math.max(1,...bars.map(b=>b.planned))
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">Команда та графік</h2>
      <div className="flex items-center gap-3 text-sm">
        {data && <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-semibold text-teal-900">{data.status}</span>}
        {!!months.length && <select aria-label="Місяць огляду" className="rounded-xl border border-slate-200 bg-white p-2 capitalize" value={month} onChange={e=>{choose(0);set(undefined);select(e.target.value)}}>{months.map(m=><option key={m} value={m}>{label(m)}</option>)}</select>}
      </div>
    </div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[[Users,'Активні працівники',active.length,'bg-teal-50 text-teal-700'],[Clock3,'Години за графіком',stats?.hours,'bg-sky-50 text-sky-700'],[Sun,'Денні зміни',stats?.day,'bg-amber-50 text-amber-700'],[Moon,'Нічні зміни',stats?.night,'bg-indigo-50 text-indigo-700']].map(([Icon,title,value,color])=>
        <div key={title} className={card+' stat flex flex-col gap-2'}>
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-3xl tracking-tight">{value?.toLocaleString('uk-UA')??'—'}</strong><span className={'rounded-xl p-2 '+color}><Icon size={20}/></span></div>
          <p className="text-sm text-slate-600">{title}</p>
        </div>)}
    </div>
    <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
      <section className={card+' flex flex-col'}>
        <h2 className="text-lg font-semibold">Заплановані години за днями</h2>
        {data===undefined?<p className="loading">Завантаження…</p>:!data?<p className="my-8 text-slate-600">{data===false?'Не вдалося завантажити статистику.':'Збережіть перший графік, щоб побачити розподіл годин.'}</p>:<>
          <p className="mt-2 text-sm text-slate-600">{day+1} число · <b className="text-teal-800">{bars[day].planned} год</b> · Враховано зміни через північ</p>
          <div className="mt-6 flex h-48 items-end gap-0.5 bg-[linear-gradient(#e7edf4_1px,transparent_1px)] bg-[size:100%_25%] sm:gap-1">
            {bars.map((b,i)=><button key={i} className="flex h-full min-w-0 flex-1 items-end" aria-label={b.label+' число · '+b.planned+' год'} aria-pressed={i===day} onFocus={()=>choose(i)} onMouseEnter={()=>choose(i)} onClick={()=>choose(i)}>
              <span style={{height:Math.max(1,b.planned*100/peak)+'%'}} className={'w-full rounded-t transition-colors '+(i===day?'bg-teal-800':'bg-teal-400')}/></button>)}
          </div>
          <div className="mb-5 flex text-center text-xs text-slate-500">{bars.map((b,i)=><span className="flex-1" key={i}>{!i||!(b.label%5)?b.label:''}</span>)}</div>
        </>}
        <button className="mt-auto flex items-center gap-2 text-sm font-semibold text-teal-700" onClick={()=>navigate(data?6:5,month)}>{data?'Детальна аналітика':'Перейти до графіка'}<ArrowRight size={16}/></button>
      </section>
      <section className={card}>
        <h2 className="text-lg font-semibold">Команда за посадами</h2>
        <div className="mx-auto my-4 grid size-36 place-items-center rounded-full" style={{background:roles.length?'conic-gradient('+roles.map(r=>r.color+' '+r.stop).join(',')+')':'#eef2f7'}}>
          <div className="grid size-27 place-content-center rounded-full bg-white text-center"><b className="text-2xl">{active.length}</b><span className="text-xs text-slate-500">Активні</span></div></div>
        {roles.map(r=><div className="mb-2 flex items-center gap-2 text-sm" key={r.name}><span className="size-2.5 rounded-full" style={{background:r.color}}/>{r.name}<b className="ml-auto">{r.count}</b></div>)}
        <button onClick={()=>navigate(1)} className="mt-4 flex items-center gap-2 text-sm font-semibold text-teal-700">Усі працівники · {people.length}<ArrowRight size={16}/></button>
      </section>
    </div>
  </>
}
