import Overview from './Overview'
import Sidebar from './Sidebar'
import Notifications from './Notifications.jsx'
import Settings from './Settings.jsx'
import Analytics from './Analytics.jsx'
import Planner from './Planner.jsx'
import Forecast from './Forecast.jsx'
import { useEffect, useRef, useState } from 'react'
import { LayoutDashboard, Users, Clock3, UserPlus, Pencil, Search, X } from 'lucide-react'

import { Settings as Gear, ChartPie, CalendarDays, ChartColumn, CalendarHeart } from 'lucide-react'
import Preferences from './Preferences.jsx'

const pages = [['Огляд', LayoutDashboard], ['Працівники', Users], ['Шаблони змін', Clock3], ['Побажання', CalendarHeart], ['Прогнозування', ChartColumn], ['Графік змін', CalendarDays], ['Аналітика', ChartPie], ['Налаштування', Gear]]
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50'
const panel = 'rounded-2xl border border-slate-200 bg-white p-5 sm:p-6'
const field = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base outline-teal-600'

async function api(path = '', method = 'GET', data) {
  const response = await fetch('/api/employees' + path, {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  })
  if (response.status === 401) location.reload()
  const result = await response.json()
  if (!response.ok) throw Error(result.error)
  return result
}

function Editor({ person, status, positions, close, saved }) {
  const ref = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { ref.current.showModal() }, [])
  const action = person.active ? 'Деактивувати' : 'Активувати'
  async function save(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    try {
      const row = status ? await api('/' + person.id + '/status', 'PATCH', { active: !person.active })
        : person.id ? await api('/' + person.id, 'PUT', data) : await api('', 'POST', data)
      saved(row)
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return <dialog ref={ref} onCancel={e => {e.preventDefault(); if (!busy) close()}}
    className="m-auto w-[min(94vw,460px)] rounded-2xl p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
    <form onSubmit={save} className="grid gap-4 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">{status ? action + ' акаунт?' : person.id ? 'Редагування працівника' : 'Новий працівник'}</h2>
        <button type="button" aria-label="Закрити" disabled={busy} onClick={close}><X size={20}/></button>
      </div>
      {status ? <p className="break-words">{person.email} {person.active ? 'втратить доступ. Усі сеанси завершаться.' : 'знову отримає доступ із попереднім паролем.'}</p> : <>
        <label>ПІБ<input className={field} required maxLength={120} name="fullName" defaultValue={person.fullName ?? ''}/></label>
        <label>Електронна пошта<input className={field} required maxLength={254} type="email" name="email" defaultValue={person.email}/></label>
        <label>Посада<select required className={field} name="position" defaultValue={person.position ?? ''}>
          <option value="">Виберіть посаду</option>{positions.map(p => <option key={p}>{p}</option>)}
        </select></label>
        {person.id ? <p>Збереження завершить усі сеанси працівника.</p> :
          <label>Початковий пароль · від 12 символів<input className={field} required minLength={12} type="password" autoComplete="new-password" name="password"/></label>}
      </>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button className={primary} disabled={busy}>{busy ? 'Збереження…' : status ? action : 'Зберегти'}</button>
    </form>
  </dialog>
}

export default function Admin({ user, change, logout, message, children }) {
  const [warehouse,setWarehouse]=useState('Склад')
  useEffect(()=>{
    fetch('/api/settings').then(r=>r.json()).then(r=>setWarehouse(r.config.name)).catch(()=>{})
  },[])
  const [page, setPage] = useState(0)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [editor, setEditor] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [notice, setNotice] = useState('')
  function load() {
    setError('')
    api().then(setData).catch(() => setError('Не вдалося завантажити працівників.'))
  }
  useEffect(() => { load() }, [])
  const people = data?.employees ?? []
  const visible = people.filter(p => (filter === 'all' || String(p.active) === filter) &&
    [p.email, p.fullName, p.position].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const [analyticsMonth,setAnalyticsMonth]=useState('')
  function navigate(index,month='') {
    setAnalyticsMonth(month)
    setPage(index)
    setQuery('')
    setFilter('all')
    setNotice('')
  }
  function saved(row) {
    setData({ ...data, employees: [...people.filter(p => p.id !== row.id), row]
      .sort((a,b) => (a.fullName || a.email).localeCompare(b.fullName || b.email, 'uk')) })
    navigate(1)
    setNotice('Збережено · ' + row.email)
    setEditor(null)
  }
  return <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[248px_1fr]">
    <Sidebar pages={pages} page={page} user={user} message={message} go={navigate} change={change} logout={logout}/>
    <main key={page} className="workspace mx-auto w-full min-w-0 max-w-6xl space-y-6 p-4 sm:p-7 lg:py-8">
      <header className="topbar flex flex-wrap items-center gap-3">
        <div><div className="mb-2 text-xs font-semibold uppercase tracking-widest text-teal-700">{warehouse} · 24/7</div>
          <h1 className="text-3xl font-bold tracking-tight">{pages[page][0]}</h1></div>
        {page < 2 && <button className={primary} disabled={!data} onClick={() => setEditor({ person: {} })}><UserPlus size={18}/>Додати працівника</button>}
        <Notifications/>
      </header>
      {page === 7 ? <Settings onName={setWarehouse}/> : page === 6 ? <Analytics initialMonth={analyticsMonth}/> : page === 5 ? <Planner/> : page === 4 ? <Forecast/> : page === 3 ? <Preferences/> : page === 2 ? children : error ? <p>{error} <button onClick={load}>Повторити</button></p> : !data ? <p role="status" className="loading">Завантаження…</p> : page === 0 ? <Overview people={people} positions={data.positions} navigate={navigate}/> : <section className={panel}>
        {notice && <p role="status" className="mb-4 break-all text-teal-700">{notice}</p>}
        <div className="flex flex-wrap gap-3 pb-5">
          <label className="flex min-w-0 flex-auto items-center gap-2 rounded-lg border border-slate-300 px-3 py-2">
            <Search size={18}/><input className="w-full min-w-0" type="search" placeholder="Ім’я, пошта або посада" aria-label="Пошук" value={query} onChange={e => setQuery(e.target.value)}/>
          </label>
          <select className="rounded-lg border border-slate-300 p-2" aria-label="Статус" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">Усі статуси</option><option value="true">Активні</option><option value="false">Деактивовані</option>
          </select>
        </div>
        {!visible.length && <p>Працівників не знайдено.</p>}
        {visible.map(p => <div key={p.id} className="person flex flex-wrap items-center gap-4 border-t border-slate-100 py-5 text-sm">
          <span className="grid size-10 place-items-center rounded-full bg-teal-50 font-bold uppercase text-teal-800">{(p.fullName||p.email)[0]}</span>
          <div className="min-w-0 flex-[1_1_190px] break-words"><b>{p.fullName || 'ПІБ не вказано'}</b><p className="break-all text-slate-500">{p.email}</p></div>
          <span className="flex-[1_1_150px]">{p.position || 'Без посади'}</span>
          <span className={p.active ? 'rounded-full bg-teal-50 px-3 py-1 text-teal-800' : 'rounded-full bg-slate-100 px-3 py-1 text-slate-600'}>{p.active ? 'Активний' : 'Деактивований'}</span>
          <button className="flex items-center gap-1" onClick={() => setEditor({person:p})}><Pencil size={15}/>Редагувати</button>
          <button className={p.active ? 'text-red-700' : 'text-teal-700'} onClick={() => setEditor({person:p,status:true})}>{p.active ? 'Деактивувати' : 'Активувати'}</button>
        </div>)}
      </section>}
      {editor && <Editor {...editor} positions={data.positions} close={() => setEditor(null)} saved={saved}/>}
    </main>
  </div>
}
