import Notifications from './Notifications.jsx'
import Settings from './Settings.jsx'
import Analytics from './Analytics.jsx'
import Planner from './Planner.jsx'
import Forecast from './Forecast.jsx'
import { useEffect, useRef, useState } from 'react'
import { LayoutDashboard, Users, Clock3, UserPlus, Pencil, Search, X, KeyRound, LogOut, Warehouse, UserCheck, UserMinus, ArrowRight } from 'lucide-react'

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

function Metric({ title, count, icon: Icon, color }) {
  return <div className={panel}>
    <div className="flex items-center justify-between gap-2 text-sm text-slate-600">{title}
      <span className={'rounded-xl p-2 ' + color}><Icon size={20}/></span>
    </div>
    <strong className="text-4xl tracking-tight">{count}</strong>
  </div>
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
  const active = people.filter(p => p.active)
  const visible = people.filter(p => (filter === 'all' || String(p.active) === filter) &&
    [p.email, p.fullName, p.position].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  function navigate(index) {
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
    <aside className="flex flex-col gap-5 bg-slate-950 p-5 text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:gap-10 lg:py-8">
      <div className="flex items-center gap-3 px-2 text-2xl font-bold tracking-tight">
        <Warehouse className="text-teal-300"/><span>Shift<span className="text-teal-300">Flow</span></span>
      </div>
      <nav className="flex flex-wrap gap-1 lg:grid">{pages.map(([title, Icon], i) =>
        <button key={title} onClick={() => navigate(i)} aria-current={i === page ? 'page' : undefined}
          className="flex items-center gap-2 rounded-xl px-3 py-3 text-sm text-slate-300 hover:bg-slate-800 aria-current:bg-teal-300 aria-current:text-slate-950">
          <Icon size={18}/>{title}
        </button>)}</nav>
      <div className="mt-auto flex flex-wrap items-center gap-4 border-t border-slate-700 pt-4 text-sm lg:grid">
        <div className="mr-auto break-all">{user.email}<p className="text-slate-400">Адміністратор</p></div>
        <button className="flex items-center gap-2" onClick={change}><KeyRound size={16}/>Змінити пароль</button>
        <button className="flex items-center gap-2" onClick={logout}><LogOut size={16}/>Вийти з усіх пристроїв</button>
        {message}
      </div>
    </aside>
    <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6 p-5 sm:p-9 lg:py-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><div className="mb-2 text-xs font-semibold uppercase tracking-widest text-teal-700">{warehouse} · 24/7</div>
          <h1 className="text-3xl font-bold tracking-tight">{pages[page][0]}</h1></div>
        {page < 2 && <button className={primary} disabled={!data} onClick={() => setEditor({ person: {} })}><UserPlus size={18}/>Додати працівника</button>}
        <Notifications/>
      </header>
      {page === 7 ? <Settings onName={setWarehouse}/> : page === 6 ? <Analytics/> : page === 5 ? <Planner/> : page === 4 ? <Forecast/> : page === 3 ? <Preferences/> : page === 2 ? children : error ? <p>{error} <button onClick={load}>Повторити</button></p> : !data ? <p>Завантаження…</p> : page === 0 ? <>
        <div className="grid gap-4 sm:grid-cols-3">
          <Metric title="Усього працівників" count={people.length} icon={Users} color="bg-indigo-50 text-indigo-700"/>
          <Metric title="Активні" count={active.length} icon={UserCheck} color="bg-teal-50 text-teal-700"/>
          <Metric title="Деактивовані" count={people.length-active.length} icon={UserMinus} color="bg-orange-50 text-orange-700"/>
        </div>
        <section className={panel}>
          <h2 className="text-lg font-semibold">Активні працівники за посадами</h2>
          {[...data.positions, null].map(p => {
            const count = active.filter(a => a.position === p).length
            return <div key={p ?? 'empty'} className="my-5">
              <div className="mb-2 flex justify-between text-sm">{p ?? 'Без посади'}<b>{count}</b></div>
              <div className="h-2 rounded bg-slate-100"><div className="h-full rounded bg-teal-600" style={{width: 100*count/(active.length || 1)+'%'}}/></div>
            </div>
          })}
          <button onClick={() => navigate(1)} className="flex items-center gap-2 text-sm font-semibold text-teal-700">Усі працівники <ArrowRight size={16}/></button>
        </section>
      </> : <section className={panel}>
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
        {visible.map(p => <div key={p.id} className="flex flex-wrap items-center gap-4 border-t border-slate-100 py-5 text-sm">
          <div className="min-w-0 flex-[1_1_190px] break-words"><b>{p.fullName || 'ПІБ не вказано'}</b><p className="break-all text-slate-500">{p.email}</p></div>
          <span className="flex-[1_1_150px]">{p.position || 'Без посади'}</span>
          <span className={p.active ? 'text-teal-700' : 'text-slate-500'}>{p.active ? 'Активний' : 'Деактивований'}</span>
          <button className="flex items-center gap-1" onClick={() => setEditor({person:p})}><Pencil size={15}/>Редагувати</button>
          <button className={p.active ? 'text-red-700' : 'text-teal-700'} onClick={() => setEditor({person:p,status:true})}>{p.active ? 'Деактивувати' : 'Активувати'}</button>
        </div>)}
      </section>}
      {editor && <Editor {...editor} positions={data.positions} close={() => setEditor(null)} saved={saved}/>}
    </main>
  </div>
}
