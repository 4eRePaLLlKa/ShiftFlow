import Exports from './Exports'
import { useEffect, useState, useRef } from 'react'
import { CalendarDays, Save, WandSparkles } from 'lucide-react'

const clock = n => String(n).padStart(2,'0')+':00'
const card = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'
const field = 'mt-2 w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-base'
const action = 'flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50'
const monthNow = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Kyiv'}).slice(0,7)
function nextMonth() {
  const d = new Date(monthNow()+'-01')
  d.setUTCMonth(d.getUTCMonth()+1)
  return d.toISOString().slice(0,7)
}
async function request(month,body,method='POST') {
  const res=await fetch('/api/plans/'+month,body ? {
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  } : {})
  if (res.status===401) location.reload()
  const result=await res.json()
  if (!res.ok) throw Error(result.error)
  return result
}

function Review({report,cell,close,done,published}) {
  const dialog=useRef(null)
  const [value,setValue]=useState(String(cell.shift?.templateId ?? ''))
  const [check,setCheck]=useState(null)
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const publish=!cell.person
  const unchanged=!publish && value===String(cell.shift?.templateId ?? '')
  const payload={action:publish?'publish':'edit',revision:report.revision ?? null,
    userId:cell.person?.id,day:cell.day,templateId:value?Number(value):null}
  useEffect(()=>{dialog.current.showModal()},[])
  useEffect(()=>{
    let live=true
    setCheck(null);setError('')
    if (!unchanged) request(report.month,payload,'PATCH').then(result=>{
      if (live) setCheck(result)
    }).catch(e=>{if(live) setError(e.message)})
    return ()=>{live=false}
  },[value])
  async function commit(){
    setSaving(true)
    try {done(await request(report.month,{...payload,token:check.token},'PATCH'))}
    catch(e){setError(e.message);setSaving(false)}
  }
  return <dialog ref={dialog} aria-label={publish?'Публікація графіка':'Редагування зміни'}
    onCancel={e=>{e.preventDefault();if(!saving)close()}}
    className="m-auto w-[min(94vw,480px)] rounded-2xl p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
    <div className="space-y-4 text-sm">
      <h2 className="text-xl font-bold">{publish?'Публікація графіка':'Редагування зміни'} · {report.month}{!publish && '-'+String(cell.day).padStart(2,'0')}</h2>
      {publish ? <p>Працівники побачать свої зміни за цей місяць. {published && 'Ця версія замінить попередню.'}</p> : <>
        <p className="break-words font-semibold">{cell.person.name} · {cell.person.hours} год за місяць</p>
        <label className="block">Зміна
          <select className={field} value={value} disabled={saving} onChange={e=>{setCheck(null);setValue(e.target.value)}}>
            <option value="">Вихідний · без зміни</option>
            {report.templates.filter(t=>t.active || t.id===cell.shift?.templateId).map(t=><option disabled={!t.active} key={t.id} value={t.id}>{t.name} · {clock(t.startHour)}–{clock((t.startHour+t.duration)%24)} · {t.duration} год</option>)}
          </select>
        </label>
        {published && <p>Правка залишиться в чернетці до повторної публікації.</p>}
      </>}
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p> :
        check ? <div className="space-y-2 rounded-xl bg-slate-50 p-4">
          {!publish && <b>Після зміни · {check.hours} з {report.limit} год</b>}
          {check.warnings.map(w=><p key={w} className="text-amber-800">Відхилення від побажань · {w}</p>)}
          <p>Дефіцит за місяць · {report.shortage} → {check.shortage} людино-год.</p>
          {publish && <p>Відхилення від побажань · {check.issues}</p>}
          {!!check.unknown && <p>Годин без прогнозу · {check.unknown}</p>}
        </div> : !unchanged && <p>Перевіряємо графік…</p>}
      <div className="flex flex-wrap justify-end gap-4">
        <button disabled={saving} onClick={close}>Скасувати</button>
        <button className={action} disabled={!check || saving || !!error || unchanged} onClick={commit}>
          {publish?'Підтвердити публікацію':value?'Зберегти зміну':'Видалити зміну'}
        </button>
      </div>
    </div>
  </dialog>
}

function Report({report:r,edit,status}) {
  const [hour,setHour]=useState('')
  const [query,setQuery]=useState('')
  const matches=p=>(role==='' || p.role===Number(role)) && p.name.toLowerCase().includes(query.trim().toLowerCase())
  const grid=useRef(null)
  function scrollWeek(direction) {
    const el=grid.current
    const days=el.querySelectorAll('th')
    el.scrollBy({left:direction*(days[8].offsetLeft-days[1].offsetLeft)})
  }
  const [tab,setTab]=useState(0)
  const [role,setRole]=useState('')
  const [day,setDay]=useState('')
  const days=new Date(Date.UTC(...r.month.split('-').map(Number),0)).getUTCDate()
  const people=new Map(r.team.map(p=>[p.id,p]))
  const team=r.team.filter(matches)
  const shifts=r.shifts.filter(s=>!day || s.day===Number(day))
  const cells=new Map(shifts.map(s=>[s.userId+'-'+s.day,s]))
  const dates=Array.from({length:days},(_,i)=>i+1).filter(d=>!day || d===Number(day))
  const gaps=r.gaps.filter(g=>(!day || g.day===Number(day)) && (!role || g.role===Number(role)) &&
    (hour==='' || (g.start<=Number(hour) && Number(hour)<g.end)))
  const issues=[...shifts,...(r.unmet ?? [])].filter(s=>s.issues.length && (!day || s.day===Number(day)) &&
    matches(people.get(s.userId))).sort((a,b)=>a.day-b.day)
  const th='whitespace-nowrap p-3 text-left font-semibold'
  return <>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {[['Працівники',r.team.length],['Призначені зміни',r.shifts.length],['Покриття потреби',r.required?((1-r.shortage/r.required)*100).toFixed(1)+'%':'—'],['Бракує людино-годин',r.shortage]].map(([title,value])=>
        <div key={title} className={card}><div className="mb-2 text-sm text-slate-600">{title}</div>
          <b className="text-2xl">{value}</b></div>)}
    </div>
    <div className="space-y-2 text-sm text-slate-600">
      <p>{r.source==='demo'?'Демонстраційний прогноз':'Власні дані'} · {r.productivity} замовлень/год на людину · Відпочинок від {r.rest} год · Ліміт {r.limit} год · Понад потребу {r.surplus} людино-год.</p>
      {!!r.excluded.length && <p className="break-words text-amber-800">Без посади, не включено до графіка — {r.excluded.join(', ')}</p>}
      {!!r.unknown.length && <details className="rounded-lg bg-amber-50 p-3 text-amber-900">
        <summary className="cursor-pointer">Неповний прогноз. Годин без даних — {r.unknown.length}. Їх не враховано в покритті.</summary>
        {dates.map(d=>{
          const times=r.unknown.filter(i=>Math.floor(i/24)+1===d).map(i=>clock(i%24))
          return times.length>0 && <p key={d}>{d} число · {times.join(', ')}</p>
        })}
      </details>}
    </div>
    <section className={card+' space-y-4'}>
      <div className="flex flex-wrap gap-2">{['Графік','Нестача персоналу','Відхилення від побажань'].map((t,i)=>
        <button key={i} onClick={()=>setTab(i)} aria-pressed={tab===i} className="rounded-lg bg-slate-100 px-3 py-2 text-sm aria-pressed:bg-slate-900 aria-pressed:text-white">{t}</button>)}</div>
      <div className="flex flex-wrap gap-3 text-sm">
        {tab===1 && <select aria-label="Година" className="rounded-lg border border-slate-200 p-2" value={hour} onChange={e=>setHour(e.target.value)}>
          <option value="">Усі години</option>{Array.from({length:24},(_,i)=><option key={i} value={i}>{clock(i)} – {clock(i+1)}</option>)}
        </select>}
        {tab!==1 && <input type="search" aria-label="Пошук працівника" placeholder="Пошук працівника" className="min-w-0 rounded-lg border border-slate-200 p-2" value={query} onChange={e=>setQuery(e.target.value)}/>}
        <select aria-label="Посада" className="max-w-full rounded-lg border border-slate-200 p-2" value={role} onChange={e=>setRole(e.target.value)}>
          <option value="">Усі посади</option>{r.positions.map((p,i)=><option key={p} value={i}>{p}</option>)}
        </select>
        <select aria-label="День" className="rounded-lg border border-slate-200 p-2" value={day} onChange={e=>setDay(e.target.value)}>
          <option value="">Увесь місяць</option>{Array.from({length:days},(_,i)=><option key={i} value={i+1}>{i+1} число</option>)}
        </select>
      </div>
      {!tab && team.length>0 && <Exports month={r.month} positions={r.positions} team={team} dates={dates} cells={cells} status={status}/>}
      {!tab && <p className="text-sm text-slate-600">{edit?'Натисніть клітинку для редагування.':'Збережіть чернетку для редагування.'} Вих. — немає початку зміни · бірюзові зміни денні, фіолетові нічні · +1 означає наступний день · * позначає відхилення від побажань. Години підсумовано за місяць.</p>}
      {!tab && !day && team.length>0 && <div className="flex justify-between gap-2 text-sm font-semibold text-teal-800">
        <button className="rounded-lg bg-teal-50 px-3 py-2" onClick={()=>scrollWeek(-1)}>← 7 днів</button>
        <button className="rounded-lg bg-teal-50 px-3 py-2" onClick={()=>scrollWeek(1)}>7 днів →</button>
      </div>}
      <div ref={grid} className="plan-grid max-h-[65vh] overflow-auto">
        {tab===0 && (team.length ? <table className="w-full border-separate border-spacing-1 text-sm">
          <thead className="sticky top-0 z-20 bg-white"><tr><th className="sticky left-0 bg-white p-2 text-left">Працівник</th>{dates.map(d=><th key={d} className={'min-w-24 py-2 '+([0,6].includes(new Date(r.month+'-'+String(d).padStart(2,'0')).getUTCDay())?'bg-amber-50 text-amber-900':'')}>{d}<small className="block font-normal uppercase">{new Date(r.month+'-'+String(d).padStart(2,'0')).toLocaleDateString('uk-UA',{weekday:'short',timeZone:'UTC'})}</small></th>)}</tr></thead>
          <tbody>{team.map(p=><tr key={p.id}>
            <td className="sticky left-0 z-10 max-w-48 min-w-36 break-words bg-white py-2 pr-2"><b>{p.name}</b><p className="text-xs text-slate-500">{r.positions[p.role]} · {p.hours} год</p></td>
            {dates.map(d=>{
              const s=cells.get(p.id+'-'+d)
              return <td key={d} className="text-center"><button disabled={!edit}
                aria-label={p.name+' · '+d+' число · '+(s?clock(s.start):'Вихідний')}
                onClick={()=>edit({person:p,day:d,shift:s})}
                className="w-full rounded-lg enabled:hover:ring-2 enabled:hover:ring-teal-600">{s?<div title={s.issues.join(', ')} className={'rounded-lg p-2 text-xs '+((s.start>=20 || s.start<6)?'bg-indigo-50 text-indigo-800':'bg-teal-50 text-teal-800')}>
                <b>{clock(s.start)}–{clock((s.start+s.duration)%24)}</b>
                <div>{s.duration} год {s.start+s.duration>=24?'+1':''}{s.issues.length?' *':''}</div>
              </div>:<span className="block rounded-lg bg-slate-100 p-3 text-xs text-slate-500">Вих.</span>}</button></td>
            })}
          </tr>)}</tbody>
        </table>:<p>Немає активних працівників із відповідною посадою.</p>)}
        {tab!==0 && <table className="w-full text-sm">
          <thead className="sticky top-0 bg-slate-50"><tr>{['День','Години',tab===1?'Посада':'Працівник',tab===1?'Бракує людей':'Побажання'].map(h=><th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody>{tab===1 ? gaps.map((g,i)=><tr key={i} className="border-b border-slate-100">
            <td className="p-3">{g.day}</td><td className="whitespace-nowrap">{clock(g.start)} – {clock(g.end)}</td><td className="p-3">{r.positions[g.role]}</td><td className="p-3 font-bold text-orange-700">{g.missing}</td>
          </tr>) : issues.map((s,i)=><tr key={i} className="border-b border-slate-100">
            <td className="p-3">{s.day}</td><td className="whitespace-nowrap">{s.duration ? clock(s.start)+' · '+s.duration+' год' : '—'}</td><td className="p-3">{people.get(s.userId).name}</td><td className="p-3">{s.issues.join(', ')}</td>
          </tr>)}</tbody>
        </table>}
        {tab===1 && !gaps.length && <p className="p-3">За відомим прогнозом нестачі не виявлено.</p>}
        {tab===2 && !issues.length && <p className="p-3">Відхилень не виявлено.</p>}
      </div>
    </section>
  </>
}

export default function Planner() {
  const [month,setMonth]=useState(nextMonth)
  const [source,setSource]=useState('manual')
  const [state,setState]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [cell,setCell]=useState(null)
  const [preview,setPreview]=useState(null)
  useEffect(()=>{
    let live=true
    setState(null); setPreview(null); setError('')
    if (/^20\d\d-\d\d$/.test(month)) request(month).then(result=>{
      if (!live) return
      setState(result)
      if (result.saved) {
        setSource(result.saved.source)
      }
    }).catch(e=>{if(live) setError(e.message)})
    return ()=>{live=false}
  },[month])
  async function run(save) {
    if (save && preview.exists && !confirm('Замінити збережену чернетку за '+month+'? Попередні призначення цього місяця буде замінено.')) return
    setBusy(true); setError('')
    try {
      const result=await request(month,{source,save,token:preview?.token,replace:preview?.exists})
      if (save) {setState({...state,saved:result.snapshot,exists:true});setPreview(null)}
      else setPreview(result)
    } catch(e) {setError(e.message)}
    finally {setBusy(false)}
  }
  const report=preview?.snapshot ?? state?.saved
  return <>
    <form className={card} onSubmit={e=>{e.preventDefault();run(false)}}>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <label className="min-w-0">Місяць<input required type="month" min={monthNow()} max="2099-12" className={field} value={month} onChange={e=>setMonth(e.target.value)}/></label>
        <label>Джерело прогнозу<select disabled={state?.locked} className={field} value={source} onChange={e=>{setPreview(null);setSource(e.target.value)}}>
          <option value="manual">Власні дані</option><option value="demo">Демонстраційні дані</option></select></label>
        {state?.settings && <p className="self-end rounded-lg bg-teal-50 p-3 text-teal-950 sm:col-span-2">
          Для генерації · Відпочинок від {state.settings.rest} год · До {state.settings.limit} год на місяць · До {state.settings.consecutive} днів поспіль
        </p>}
        <details className="sm:col-span-2 xl:col-span-4 text-slate-600">
          <summary className="cursor-pointer">Як розподіляються зміни?</summary>
          <p className="mt-2">Мінімум працівників — {state?.settings.minimum}, старших — {state?.settings.leaders}. Ваги для комплектувальників, пакувальників і вантажників — {state?.settings.weights.join(' : ')}. Параметри змінюються в налаштуваннях складу. Алгоритм добирає зміни на 8 та 12 годин, надаючи перевагу менш завантаженим працівникам і враховуючи їхні побажання. Ліміт і відпочинок обов’язкові. Нічна зміна зараховується до місяця початку.</p>
        </details>
        <button className={action+' sm:col-span-2 xl:col-span-2'} disabled={!state || state.locked}><WandSparkles size={17}/>{busy?'Обробка…':'Згенерувати графік'}</button>
      </fieldset>
    </form>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
    {state?.locked && <p className="rounded-xl bg-teal-50 p-4 text-teal-900">{report?.pending?'Працівники бачать попередню версію. Опублікуйте правки, коли завершите редагування.':'Графік опубліковано. Ручні зміни зберігатимуться як чернетка.'}</p>}
    {!!report?.added && <p className="rounded-xl bg-amber-50 p-4 text-amber-900">Нових працівників поза збереженим графіком — {report.added}. Їм можна призначити зміни вручну. Для автоматичного розподілу перегенеруйте неопубліковану чернетку.</p>}
    {report && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><CalendarDays size={20}/>{preview?'Попередній перегляд':report.pending?'Чернетка правок':state.locked?'Опубліковано':'Збережена чернетка'} · {month}</h2>
        {!preview && (!state.locked || report.pending) && <button className={action} disabled={busy} onClick={()=>setCell({})}>{report.pending?'Опублікувати повторно':'Опублікувати графік'}</button>}
        {preview && <button className={action} disabled={busy || !report.team.length} onClick={()=>run(true)}><Save size={17}/>Зберегти чернетку</button>}
      </div>
      <Report status={preview?'Попередній перегляд':report.pending?'Чернетка правок':state.locked?'Опубліковано':'Чернетка'} key={month+preview?.token} report={report} edit={preview || busy ? null : setCell}/>
      {cell && <Review report={report} cell={cell} published={state.locked} close={()=>setCell(null)}
        done={result=>{setState({...state,...result});setCell(null);setError('')}}/>}
    </>}
    {state && !report && !state.locked && <p className="text-slate-600">Виберіть прогноз і сформуйте попередній перегляд. Збережена чернетка буде доступна лише адміністратору.</p>}
  </>
}
