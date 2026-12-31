import { useEffect, useState } from 'react'
import { RefreshCw, Clock3, Sun, Moon, Heart } from 'lucide-react'
import { summarize, groupSlots } from './analyticsMath.js'
import './analytics.css'

const card='rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'
const control='max-w-full rounded-lg border border-slate-300 bg-white p-2 text-sm'
const percent=(n,d)=>d?(100*n/d).toFixed(1)+'%':'—'
const monthLabel=m=>new Date(m+'-01T12:00:00').toLocaleDateString('uk-UA',{month:'long',year:'numeric'})

function Chart({slots}) {
  const [day,setDay]=useState(0)
  const [selected,setSelected]=useState(null)
  const bars=groupSlots(slots,day)
  const peak=Math.max(1,...bars.flatMap(b=>[b.required,b.planned]))
  const worst=Math.max(...bars.map(b=>b.missing ?? 0))
  const item=bars[selected] ?? bars.find(b=>b.missing===worst) ?? bars[0]
  const units=day?'осіб':'люд.-год'
  function selectDay(value){setDay(value);setSelected(null)}
  return <section className={card}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold">Потреба й призначення</h2>
      <select className={control} aria-label="Деталізація" value={day} onChange={e=>selectDay(Number(e.target.value))}>
        <option value="0">За днями місяця</option>
        {Array.from({length:slots.length/24},(_,i)=><option key={i} value={i+1}>{i+1} число · за годинами</option>)}
      </select>
    </div>
    <div className="sf-legend"><span>Потреба</span><span>Призначено</span><span>{units}</span></div>
    <div className="sf-scroller">
      <div className="sf-bars">{bars.map((b,i)=>
        <button key={i} aria-pressed={b===item} aria-label={(day?b.label+':00':b.label+' число')+' · потреба '+(b.required??'невідома')+' · призначено '+b.planned}
          onFocus={()=>setSelected(i)} onMouseEnter={()=>setSelected(i)} onClick={()=>day?setSelected(i):selectDay(i+1)}>
          <i style={{height:100*b.required/peak+'%'}}/><i style={{height:100*b.planned/peak+'%'}}/>
          <small>{b.label}</small>
        </button>)}</div>
    </div>
    <div className="mt-4 flex flex-wrap gap-4 rounded-xl bg-slate-50 p-4 text-sm" aria-live="polite">
      <b>{day?item.label+':00':item.label+' число'}</b><span>Потреба · {item.required??'Неповні дані'}</span>
      <span>Призначено · {item.planned}</span><b className="text-orange-800">Бракує · {item.missing??'—'} {units}</b>
      {!!item.unknown && <span>Без прогнозу · {item.unknown} год</span>}
    </div>
    <p className="mt-3 text-sm text-slate-600">{!day && 'Натисніть день, щоб переглянути години. '}Дефіцит рахується окремо за годинами й посадами. Надлишок в інший час його не компенсує.</p>
  </section>
}

function Dashboard({data}) {
  const [role,setRole]=useState('')
  const [selected,setSelected]=useState(null)
  const s=summarize(data,role)
  const max=Math.max(1,...s.team.map(p=>p.hours))
  const known=s.slots.filter(v=>v.required!==null)
  const required=known.reduce((n,v)=>n+v.required,0)
  const missing=known.reduce((n,v)=>n+v.missing,0)
  const person=s.team.find(p=>p.id===selected)
  return <>
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span className="rounded-lg bg-teal-100 px-3 py-2 font-semibold text-teal-900">{data.status}</span>
      <span>{data.source==='demo'?'Демонстраційний прогноз':'Власні дані'} · Працівників у графіку — {s.team.length}</span>
      <select className={control+' ml-auto'} value={role} aria-label="Посада" onChange={e=>{setRole(e.target.value);setSelected(null)}}>
        <option value="">Усі посади</option>{data.positions.map((title,i)=><option key={title} value={i}>{title}</option>)}
      </select>
    </div>
    {data.reconstructed && <p className="text-sm text-slate-600">Для цього графіка прогноз відновлено з доступної історії замовлень.</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[[Clock3,'Планові години',s.hours],[Sun,'Денні зміни',s.day],[Moon,'Нічні зміни',s.night],[Heart,'Виконані побажання',percent(s.met,s.total)]].map(([Icon,title,v])=>
        <section key={title} className={card}><Icon size={20} className="mb-3 text-teal-700"/><strong className="text-2xl">{v}</strong><p className="text-sm text-slate-600">{title}</p></section>)}
    </div>
    <details className="text-sm text-slate-600"><summary className="cursor-pointer">{s.total?'Виконано '+s.met+' із '+s.total+' побажань':'Немає побажань для оцінки'} · Методика</summary>
      <p className="mt-2">Кожна бажана дата, конкретна тривалість і час призначеної зміни дають по одному критерію. Індивідуальні налаштування замінюють місячні. Вихідний виконано, якщо жодна зміна не зачіпає дату. Використано актуальні побажання. Години й зміни зараховано до місяця початку.</p>
    </details>
    <div className="flex flex-wrap gap-4 text-sm"><b>Покриття · {percent(required-missing,required)}</b><span>Потреба · {required} люд.-год</span><span>Бракує · {missing} люд.-год</span>
      {known.length<s.slots.length && <span className="text-amber-800">Враховано лише {known.length} із {s.slots.length} год прогнозу</span>}</div>
    <Chart key={role} slots={s.slots}/>
    <section className={card+' space-y-4'}>
      <h2 className="text-lg font-bold">Навантаження працівників</h2>
      {!s.team.length ? <p>У графіку немає працівників цієї посади.</p> : <>
        <p className="text-sm text-slate-600">Середнє · {s.average.toFixed(1)} год &nbsp; Стандартне відхилення · {s.deviation.toFixed(1)} год &nbsp; Діапазон · {s.team.at(-1).hours}–{s.team[0].hours} год</p>
        <p className="text-sm text-slate-600">Що менше відхилення, то рівномірніший розподіл. Риска позначає середнє. Виберіть працівника для деталей.</p>
        {person && <p className="rounded-xl bg-teal-50 p-3 text-sm"><b>{person.name}</b> · {data.positions[person.role]} · Денних змін {person.day} · Нічних {person.night} · Побажання {percent(person.met,person.total)}</p>}
        <div className="max-h-96 overflow-auto">{s.team.map(p=><button key={p.id} className="sf-person" aria-pressed={p===person} onClick={()=>setSelected(p.id)}>
          <span>{p.name}</span><span className="sf-track"><i style={{width:100*p.hours/max+'%'}}/><b style={{left:100*s.average/max+'%'}}/></span><strong>{p.hours} год</strong>
        </button>)}</div>
      </>}
    </section>
  </>
}

async function read(path) {
  const res=await fetch('/api/analytics'+path)
  if(res.status===401) location.reload()
  if(!res.ok) throw Error('Не вдалося завантажити аналітику.')
  return res.json()
}

export default function Analytics({initialMonth=''}) {
  const [months,setMonths]=useState([])
  const [month,setMonth]=useState(initialMonth)
  const [version,refresh]=useState(0)
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  useEffect(()=>{
    let live=true
    setError('');setData(null)
    read('').then(async list=>{
      if(!live) return
      setMonths(list)
      if(!list.length) return setData(false)
      const selected=list.includes(month)?month:list[0]
      const report=await read('/'+selected)
      if(live) setData({...report,month:selected})
    }).catch(e=>{if(live)setError(e.message)})
    return ()=>{live=false}
  },[month,version])
  return <>
    <div className="flex flex-wrap gap-3">
      <select aria-label="Місяць графіка" className={control} value={month || data?.month || months[0] || ''} onChange={e=>setMonth(e.target.value)}>
        {months.map(m=><option key={m} value={m}>{monthLabel(m)}</option>)}
      </select>
      <button className={control+' flex items-center gap-2'} onClick={()=>refresh(v=>v+1)}><RefreshCw size={15}/>Оновити</button>
    </div>
    {error?<p role="alert">{error}</p>:data===false?<p>Спочатку збережіть чернетку в розділі «Графік змін».</p>:!data?<p role="status" className="loading">Завантаження…</p>:<Dashboard data={data}/>}
  </>
}
