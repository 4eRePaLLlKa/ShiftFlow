import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react'
import { summarize } from './preferences.js'

const card = 'rounded-2xl border border-slate-200 bg-white'
const control = 'min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm'
const periods = { DAY:'Денна', NIGHT:'Нічна', ANY:'Будь-яка' }
const filters = [['all','Усі'],['sent','Подали'],['missing','Не подали']]

function Pair({title, first, second}) {
  return <section className={card+' p-5'}>
    <h2 className="mb-4 text-sm font-semibold text-slate-600">{title}</h2>
    <div className="grid grid-cols-2 divide-x divide-slate-200">
      {[first, second].map(([name, count], i) =>
        <div key={name} className={i ? 'pl-4' : ''}>
          <strong className={'block text-3xl '+(i ? '' : 'text-teal-700')}>{count}</strong>
          <span className="text-sm text-slate-600">{name}</span>
        </div>)}
    </div>
  </section>
}

export default function Preferences() {
  const [month,setMonth] = useState(() => new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Kyiv'}).slice(0,7))
  const [data,setData] = useState(null)
  const [error,setError] = useState(false)
  const [query,setQuery] = useState('')
  const [position,setPosition] = useState('')
  const [status,setStatus] = useState('all')
  const [revision,setRevision] = useState(0)
  const date = new Date(month+'-01T12:00:00')
  function move(delta) {
    date.setMonth(date.getMonth()+delta)
    setMonth(date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0'))
  }
  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    setData(null)
    fetch('/api/employees/preferences/'+month, {signal:controller.signal})
      .then(res => {
        if (res.status === 401) location.reload()
        if (!res.ok) throw Error()
        return res.json()
      })
      .then(result => { if (!controller.signal.aborted) setData(result) })
      .catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  },[month, revision])

  const stats = summarize(data?.employees ?? [],query,position)
  const visible = stats.rows.filter(p => status === 'all' || Boolean(p.preference) === (status === 'sent'))
  return <>
    <div className="flex flex-wrap items-center gap-3">
      <div className={control+' flex items-center gap-2'}>
        <button aria-label="Попередній місяць" onClick={()=>move(-1)}><ChevronLeft size={20}/></button>
        <b className="min-w-32 text-center capitalize">{date.toLocaleDateString('uk-UA',{month:'long',year:'numeric'})}</b>
        <button aria-label="Наступний місяць" onClick={()=>move(1)}><ChevronRight size={20}/></button>
      </div>
      <label className={control+' flex flex-auto items-center gap-2'}>
        <Search size={17}/><input type="search" className="w-full min-w-0" aria-label="Пошук працівника" placeholder="ПІБ або пошта" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <select aria-label="Посада" className={control+' max-w-full'} value={position} onChange={e=>setPosition(e.target.value)}>
        <option value="">Усі посади</option>
        {data?.positions.map(p=><option key={p}>{p}</option>)}
        <option value="none">Без посади</option>
      </select>
      <button aria-label="Оновити побажання" title="Оновити" className={control} onClick={()=>setRevision(n=>n+1)}><RefreshCw size={18}/></button>
    </div>
    {error ? <p role="alert">Не вдалося завантажити побажання. Натисніть «Оновити».</p> : !data ? <p role="status" className="loading">Завантаження…</p> : <>
      <div className="grid gap-3 md:grid-cols-3">
        <Pair title="Подання побажань" first={['Подали',stats.submitted]} second={['Не подали',stats.missing]}/>
        <Pair title="Бажаний час" first={['День',stats.day]} second={['Ніч',stats.night]}/>
        <Pair title="Тривалість зміни" first={['8 год',stats.eight]} second={['12 год',stats.twelve]}/>
      </div>
      <p className="text-sm text-slate-600">Статистика часу й тривалості враховує загальні побажання на місяць. Окремі налаштування дат наведено в колонці «Бажані робочі дні».</p>
      <section className={card+' overflow-hidden'}>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <h2 className="font-semibold">Працівники · {visible.length}</h2>
          <div className="flex flex-wrap gap-1">{filters.map(([id,name])=>
            <button key={id} onClick={()=>setStatus(id)} aria-pressed={status===id}
              className="rounded-lg px-3 py-2 text-sm aria-pressed:bg-teal-700 aria-pressed:text-white">{name}</button>)}</div>
        </div>
        {!visible.length ? <p className="p-5 text-slate-500">За цими умовами працівників немає.</p> :
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600"><tr>
              {['Працівник','Посада','Тривалість','Зміна','Бажані вихідні','Бажані робочі дні'].map(h=><th key={h} className="p-4">{h}</th>)}
            </tr></thead>
            <tbody>{visible.map(({id,fullName,email,position,preference:p})=>
              <tr key={id} className="border-t border-slate-100">
                <td className="min-w-44 max-w-64 break-words p-4"><b>{fullName || 'ПІБ не вказано'}</b><div className="break-all text-xs text-slate-500">{email}</div></td>
                <td className="p-4">{position || 'Без посади'}</td>
                {p ? <>
                  <td className="p-4">{p.duration ? p.duration+' год' : 'Будь-яка'}</td>
                  <td className="p-4">{periods[p.period]}</td>
                  <td className="min-w-36 p-4">{p.daysOff.join(', ') || 'Не вибрано'}</td>
                  <td className="min-w-48 p-4">
                    {p.workDays.filter(d=>!p.overrides?.[d]).join(', ') || (!p.workDays.length && 'Не вибрано')}
                    {Object.entries(p.overrides ?? {}).map(([day,s])=>
                      <div key={day} className="my-1 text-teal-800"><b>{day} число</b> · {s.duration ? s.duration+' год':'будь-яка тривалість'} · {periods[s.period]}</div>)}
                  </td>
                </> : <td colSpan={4} className="p-4"><span className="rounded-full bg-amber-50 px-3 py-1 text-amber-900">Не подано</span></td>}
              </tr>)}</tbody>
          </table>
        </div>}
      </section>
    </>}
  </>
}
