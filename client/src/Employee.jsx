import Notifications from './Notifications.jsx'
import Exports from './Exports'
import Profile from './Profile.jsx'
import { useEffect, useState } from 'react'
import { Warehouse, LayoutDashboard, CalendarDays, CalendarHeart, UserRound, LogOut, ChevronLeft, ChevronRight, Moon, Sun, ArrowRight } from 'lucide-react'

const pages = [['Огляд', LayoutDashboard], ['Мій графік', CalendarDays], ['Мої побажання', CalendarHeart], ['Мій профіль', UserRound]]
const panel = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'
const primary = 'flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50'
const initial = { daysOff: [], workDays: [], overrides: {}, period: 'ANY', duration: null }
const pad = n => String(n).padStart(2,'0')
const current = () => new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Kyiv'}).slice(0,7)
const dateLabel = date => new Date(date + 'T12:00:00').toLocaleDateString('uk-UA',{day:'numeric',month:'long',year:'numeric'})
const hours = s => pad(s.startHour) + ':00 – ' + pad(s.endHour) + ':00' + (s.nextDay ? ' (+1)' : '')
const night = s => s.startHour >= 20 || s.startHour < 6
const countDays = month => new Date(...month.split('-').map(Number),0).getDate()

async function request(month, body) {
  const res = await fetch('/api/employee/' + month, body ? {
    method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  } : {})
  if (res.status === 401) location.reload()
  if (!res.ok) throw Error('Не вдалося обробити запит. Перевірте з’єднання та повторіть спробу.')
  return res.json()
}

function Choices({label, options, value, choose}) {
  return <fieldset><legend className="mb-3 font-semibold">{label}</legend>
    <div className="flex flex-wrap gap-2">{options.map(([id, text]) =>
      <button key={text} aria-pressed={id === value} onClick={() => choose(id)}
        className="rounded-lg border border-slate-200 px-3 py-2 text-sm aria-pressed:border-teal-700 aria-pressed:bg-teal-50 aria-pressed:text-teal-800">{text}</button>)}</div>
  </fieldset>
}

function Calendar({month, today, shifts, days, workDays, draft, selectedDay, toggle, locked}) {
  const offset = (new Date(month + '-01T12:00:00').getDay()+6)%7
  return <div className="grid grid-cols-7 gap-1 text-center sm:gap-2">
    {['Пн','Вт','Ср','Чт','Пт','Сб','Нд'].map(d => <span key={d} className="py-2 text-xs font-semibold text-slate-500">{d}</span>)}
    {Array.from({length:countDays(month)},(_,i) => {
      const day = i+1
      const date = month+'-'+pad(day)
      const shift = shifts?.find(s => s.day === day)
      const work = workDays?.includes(day)
      const selected = work || days?.includes(day)
      const choice = draft?.overrides?.[day] ?? draft
      const summary = work ? (choice.duration ? choice.duration+'г':'∗')+' · '+({DAY:'Д',NIGHT:'Н',ANY:'∗'})[choice.period] : 'Вих.'
      const color = work ? 'bg-teal-700 text-white' : selected ? 'bg-amber-100 text-amber-950' : shift ?
        night(shift) ? 'bg-indigo-100 text-indigo-900' : 'bg-amber-100 text-amber-900' : 'bg-slate-50'
      const Icon = shift && night(shift) ? Moon : Sun
      return <button key={day} style={i===0 ? {gridColumnStart:offset+1} : undefined}
        disabled={!toggle || locked || date < today} aria-pressed={toggle ? day===selectedDay : undefined}
        aria-label={dateLabel(date)+(shift ? ' '+hours(shift) : selected ? work ? ' · Робочий день '+summary : ' · Вихідний' : '')}
        onClick={() => toggle(day)} className={'flex min-h-12 flex-col items-center justify-center rounded-lg text-sm enabled:hover:ring-2 enabled:hover:ring-teal-500 sm:min-h-16 '+color+
        (day===selectedDay ? ' ring-2 ring-slate-900 ring-offset-1' : today===date ? ' ring-2 ring-teal-500' : '')+(toggle && date<today && !selected ? ' opacity-40':'')}>
        {day}{selected && <small>{summary}</small>}{shift && <span className="flex items-center gap-1 text-xs"><Icon size={12}/>{shift.duration}г</span>}
      </button>
    })}
  </div>
}

export default function Employee({user, change, logout, message}) {
  const [selectedDay,selectDay] = useState(null)
  function mark(mode) {
    const changes = {overrides:{...draft.overrides}}
    for (const key of ['daysOff','workDays']) {
      const dates = draft[key].filter(d=>d!==selectedDay)
      if (key===mode) dates.push(selectedDay)
      changes[key] = dates.sort((a,b)=>a-b)
    }
    if (mode!=='workDays') delete changes.overrides[selectedDay]
    edit(changes)
  }
  function shiftChoice(changes) {
    if (!selectedDay) return edit(changes)
    const {duration,period} = choice
    edit({overrides:{...draft.overrides,[selectedDay]:{duration,period,...changes}}})
  }
  function resetChoice() {
    const overrides={...draft.overrides}
    delete overrides[selectedDay]
    edit({overrides})
  }
  const [page,setPage] = useState(0)
  const [month,setMonth] = useState(current)
  const [data,setData] = useState(null)
  const [draft,setDraft] = useState(initial)
  const choice = draft.overrides?.[selectedDay] ?? draft
  const mode = draft.daysOff.includes(selectedDay) ? 'daysOff' : draft.workDays.includes(selectedDay) ? 'workDays' : 'clear'
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  const [saved,setSaved] = useState(false)
  const [retry,setRetry] = useState(0)
  const dirty = page===2 && JSON.stringify(draft)!==JSON.stringify(data?.preference ?? initial)
  useEffect(() => {
    let live = true
    let loading=false
    async function refresh() {
      if (loading) return
      loading=true
      try {
        const result=await request(month)
        if (live) {setData(result);setDraft(result.preference ?? initial);setError('')}
      } catch(e) {if (live) setError(e.message)}
      finally {loading=false}
    }
    refresh()
    if (page>1) return ()=>{live=false}
    const timer=setInterval(()=>{if (!document.hidden) refresh()},30000)
    window.addEventListener('focus',refresh)
    return ()=>{live=false;clearInterval(timer);window.removeEventListener('focus',refresh)}
  },[month,retry,page])
  useEffect(() => {
    if (!dirty) return
    const warn = e => {e.preventDefault(); e.returnValue = true}
    window.addEventListener('beforeunload',warn)
    return () => window.removeEventListener('beforeunload',warn)
  },[dirty])
  const leave = () => !pending && (!dirty || confirm('Вийти без збереження побажань?'))
  function go(index, target=current()) {
    if (!leave()) return
    selectDay(null); setPage(index); setMonth(target); setData(null); setDraft(initial)
    setRetry(n=>n+1); setError(''); setSaved(false)
  }
  function move(delta) {
    const date = new Date(month+'-01T12:00:00')
    date.setMonth(date.getMonth()+delta)
    go(page,date.getFullYear()+'-'+pad(date.getMonth()+1))
  }
  function edit(changes) {
    setSaved(false); setError(''); setDraft({...draft,...changes})
  }
  async function save() {
    setPending(true); setError('')
    try {
      const preference = await request(month,draft)
      setData({...data,preference}); setDraft(preference); setSaved(true)
    } catch(e) {setError(e.message)}
    finally {setPending(false)}
  }
  const {fullName,position,shifts,next,today} = data ?? {}
  const monthName = new Date(month+'-01T12:00:00').toLocaleDateString('uk-UA',{month:'long',year:'numeric'})
  const past = month < today?.slice(0,7)
  const controls = <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold">
    <button className="p-2" aria-label="Попередній місяць" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
    <span className="min-w-32 text-center capitalize">{monthName}</span>
    <button className="p-2" aria-label="Наступний місяць" onClick={()=>move(1)}><ChevronRight size={18}/></button>
  </div>
  return <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[248px_1fr]">
    <aside className="flex flex-col gap-5 bg-slate-950 p-5 text-white lg:sticky lg:top-0 lg:h-dvh lg:gap-10 lg:py-8">
      <div className="flex items-center gap-3 px-2 text-2xl font-bold tracking-tight"><Warehouse className="text-teal-300"/><span>Shift<span className="text-teal-300">Flow</span></span></div>
      <nav className="grid grid-cols-2 gap-1 lg:grid-cols-1">{pages.map(([title,Icon],i) =>
        <button key={title} aria-current={page===i?'page':undefined} onClick={()=>go(i)}
          className="flex items-center gap-2 rounded-xl px-2 py-3 text-left text-sm text-slate-300 hover:bg-slate-800 aria-current:bg-teal-300 aria-current:text-slate-950"><Icon size={18}/>{title}</button>)}</nav>
      <div className="mt-auto flex flex-wrap items-center gap-4 border-t border-slate-700 pt-4 text-sm lg:grid">
        <div className="mr-auto break-all">{user.email}<p className="text-slate-400">Працівник</p></div>
        <button className="flex items-center gap-2" onClick={()=>leave() && logout()}><LogOut size={16}/>Вийти з усіх пристроїв</button>{message}
      </div>
    </aside>
    <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6 p-5 sm:p-9 lg:py-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-teal-700">Склад · 24/7</p>
          <h1 className="break-words text-3xl font-bold tracking-tight">{page===0 ? 'Вітаємо'+(fullName?', '+fullName:'')+'!' : pages[page][0]}</h1></div>
        {(page===1 || page===2) && controls}
        <Notifications/>
      </header>
      {!data ? error ? <p role="alert">{error} <button onClick={()=>go(page,month)}>Повторити</button></p> : <p>Завантаження…</p> :
      page===0 ? <>
        <section className="rounded-2xl bg-teal-900 p-6 text-white sm:p-8">
          <p className="flex items-center gap-2 text-sm text-teal-200"><CalendarDays size={18}/>Найближча зміна</p>
          <h2 className="my-5 text-2xl font-semibold">{next ? dateLabel(next.date)+' · '+hours(next) : 'Запланованих змін поки немає'}</h2>
          <button className="flex items-center gap-2 text-sm" onClick={()=>go(1,next?.date.slice(0,7))}>Мій графік <ArrowRight size={16}/></button>
        </section>
        <h2 className="text-xl font-semibold capitalize">{monthName}</h2>
        <div className="grid gap-3 sm:grid-cols-3">{[['Години',shifts?.reduce((sum,s)=>sum+s.duration,0)],['Зміни',shifts?.length],['Вихідні',shifts && countDays(month)-shifts.length]].map(([name,value]) =>
          <div key={name} className={panel}><p className="mb-2 text-sm text-slate-600">{name}</p><strong className="text-3xl">{value ?? '—'}</strong></div>)}</div>
        <p className="text-sm text-slate-600">{shifts ? 'Зміни й години враховано за датою початку зміни.' : 'Графік на цей місяць ще не опубліковано.'}</p>
        <button className={primary} onClick={()=>go(2)}><CalendarHeart size={18}/>Мої побажання</button>
      </> : page===1 ? <section className={panel+' space-y-5'}>
        <p className="text-sm text-slate-600">{!shifts ? 'Графік ще не опубліковано.' : !shifts.length ? 'На цей місяць змін немає.' : 'Денні зміни позначено жовтим, нічні — синім. +1 означає завершення наступного дня.'}</p>
        {shifts && <Exports month={month} status="Мій графік" personal={{fullName,position,shifts,owner:data.userId}}/>}
        <Calendar month={month} today={today} shifts={shifts}/>
        {shifts?.map(s=><div key={s.day} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
          <b>{dateLabel(s.date)}</b><span>{s.name} · {s.duration} год</span><span>{hours(s)}</span></div>)}
      </section> : page===2 ? <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <section className={panel+' space-y-4'}>
          <h2 className="text-lg font-semibold">Побажання за датами</h2>
          <p className="text-sm text-slate-600">{past?'Побажання доступні для перегляду.':'Натисніть на дату, щоб вибрати робочий день або вихідний.'}</p>
          <div className="flex flex-wrap gap-3 text-sm">
            <span className="rounded-lg bg-teal-700 px-3 py-2 text-white">Робочі · {draft.workDays.length}</span>
            <span className="rounded-lg bg-amber-100 px-3 py-2 text-amber-950">Вихідні · {draft.daysOff.length}</span>
          </div>
          <Calendar month={month} today={today} days={draft.daysOff} workDays={draft.workDays} draft={draft} selectedDay={selectedDay} locked={past || pending} toggle={selectDay}/>
          <p className="text-xs text-slate-600">8г / 12г — тривалість · Д — день · Н — ніч · ∗ — без обмежень</p>
        </section>
        <fieldset disabled={past || pending} className={panel+' min-w-0 space-y-5'}>
          <button className="text-sm font-semibold text-teal-800 underline underline-offset-4" onClick={()=>selectDay(null)} hidden={!selectedDay}>← Загальні побажання на місяць</button>
          <h2 className="text-lg font-semibold">{selectedDay ? dateLabel(month+'-'+pad(selectedDay)) : 'Загальні побажання на місяць'}</h2>
          {selectedDay && <Choices label="Тип дня" options={[['workDays','Робочий день'],['daysOff','Вихідний'],['clear','Без побажань']]} value={mode} choose={mark}/>}
          {(!selectedDay || mode==='workDays') && <>
            <p className="text-sm text-slate-600">{!selectedDay ? 'Діють для всіх змін, крім дат з окремими налаштуваннями.' : draft.overrides?.[selectedDay] ? 'Окремі налаштування лише для цієї дати.' : 'Діють загальні налаштування. Зміни тут стосуються лише цієї дати.'}</p>
            <Choices label="Тривалість зміни" options={[[null,'Будь-яка'],[8,'8 год'],[12,'12 год']]} value={choice.duration} choose={duration=>shiftChoice({duration})}/>
            <Choices label="Час роботи" options={[['ANY','Будь-який'],['DAY','День'],['NIGHT','Ніч']]} value={choice.period} choose={period=>shiftChoice({period})}/>
            {selectedDay && draft.overrides?.[selectedDay] && <button className="text-sm font-semibold text-teal-800" onClick={resetChoice}>Використати загальні налаштування</button>}
          </>}
          {selectedDay && mode!=='workDays' && <p className="text-sm text-slate-600">{mode==='daysOff'?'На цю дату ви просите вихідний.':'Генератор врахує загальні побажання, якщо призначить зміну.'}</p>}
          <p className="text-xs text-slate-500">Зберігаються всі зміни за місяць. Опублікований графік залишається без змін.</p>
          {!past && <button className={primary} onClick={save}>{pending?'Збереження…':'Зберегти побажання'}</button>}
          {saved && <p role="status" className="text-teal-700">Побажання збережено.</p>}
          {error && <p role="alert" className="text-red-700">{error}</p>}
        </fieldset>
      </div> : <Profile user={user} fullName={fullName} position={position} change={change}/>}
    </main>
  </div>
}
