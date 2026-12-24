import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

const hour = n => String(n).padStart(2, '0') + ':00'

function ShiftRow({ shift: s }) {
  return <li className="grid grid-cols-[1fr_auto] items-center gap-2 px-5 py-5 sm:grid-cols-[2fr_2fr_1fr]">
    <strong>{s.name}</strong>
    <span className="tabular-nums text-slate-600 max-sm:row-start-2">
      {hour(s.startHour)} – {hour(s.endHour)} {s.nextDay && <small>наступного дня</small>}
    </span>
    <span className="justify-self-end rounded-full bg-teal-50 px-3 py-1 text-sm text-teal-800">{s.duration} год</span>
  </li>
}

function App() {
  const [shifts, setShifts] = useState(null)
  const [error, setError] = useState(false)
  const [filter, setFilter] = useState(0)
  useEffect(() => {
    fetch('/api/shifts').then(res => {
      if (!res.ok) throw Error()
      return res.json()
    }).then(setShifts).catch(() => setError(true))
  }, [])
  const visible = shifts?.filter(s => !filter || s.duration === filter)
  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="bg-slate-950 text-white">
      <div className="mx-auto flex max-w-4xl items-center justify-between p-6">
        <b className="text-xl">Shift<span className="text-teal-300">Flow</span></b>
        <span className="text-sm">Склад · 24/7</span>
      </div>
    </header>
    <section className="mx-auto max-w-4xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Шаблони змін</h1>
      <div className="my-6 flex gap-2">{[0,8,12].map(n =>
        <button key={n} aria-pressed={filter === n} onClick={() => setFilter(n)}
          className="cursor-pointer rounded-lg bg-white px-4 py-2 ring-1 ring-slate-200 aria-pressed:bg-teal-800 aria-pressed:text-white">
          {n ? n + ' год' : 'Усі'}
        </button>)}</div>
      {error ? 'Не вдалося завантажити зміни. Перевір підключення до сервера та бази даних.'
        : !visible ? 'Завантаження…' : !visible.length ? 'Шаблонів немає' :
        <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
          {visible.map(s => <ShiftRow key={s.id} shift={s} />)}
        </ul>}
    </section>
  </main>
}

createRoot(document.getElementById('root')).render(<App />)
