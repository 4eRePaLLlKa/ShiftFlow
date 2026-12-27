import './forecast.css'
import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Database, Settings2 } from 'lucide-react'

const today = () => new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Kyiv'})
const displayDate = date => date.split('-').reverse().join('.')
const weekday = date => new Date(date).toLocaleDateString('uk-UA',{weekday:'long',timeZone:'UTC'})
const offset = (date,n) => new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const time = h => String(h).padStart(2,'0')+':00'
const card = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'
const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium hover:border-teal-600 aria-pressed:bg-teal-800 aria-pressed:text-white disabled:opacity-50'
const primary = 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'
const input = 'min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-sm outline-teal-600'

function Graph({rows,actual}) {
  const [metric,setMetric] = useState('orders')
  const [hour,setHour] = useState(()=>rows.find(r=>r.peak)?.hour ?? rows.find(r=>r.n)?.hour ?? 0)
  const selected = rows[hour]
  const max = Math.max(1,...rows.map(r=>r[metric] ?? 0))
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.max(1, Math.ceil(max / (4 * unit)) * unit)
  const ceiling = step * 4
  const label = metric === 'orders' ? 'Замовлень за годину' : 'Потрібно працівників'
  const details = [
    ['Година', time(hour)+' – '+time((hour+1)%24)],
    ['Прогноз замовлень',selected.orders],
    ['Потрібно працівників',selected.staff],
    ['Фактичні замовлення',actual[hour]]
  ]
  return <section className={card+' forecast-graph'}>
    <div className="fg-head">
      <h2 className="text-lg font-semibold">Погодинний прогноз</h2>
      <div className="fg-tabs">{[['orders','Замовлення'],['staff','Персонал']].map(([key,text])=>
        <button key={key} aria-pressed={metric===key} onClick={()=>setMetric(key)}>{text}</button>)}</div>
    </div>
    <div className="fg-caption"><span>{label}</span><span>Пік замовлень</span></div>
    <div className="fg-plot" style={{marginLeft:String(ceiling).length+'ch'}}>
      {[0,1,2,3,4].map(i=><div key={i} className="fg-line" style={{bottom:i*25+'%'}}><span>{i*step}</span></div>)}
      {rows.map(r=><button key={r.hour} className="fg-column" data-peak={r.peak}
        onFocus={()=>setHour(r.hour)} onMouseEnter={()=>setHour(r.hour)} onClick={()=>setHour(r.hour)}
        aria-label={time(r.hour)+' · '+label+' · '+(r[metric] ?? 'немає даних')} aria-pressed={hour===r.hour}>
        <span className="fg-bar" style={{height:100*r[metric]/ceiling+'%',minHeight:r[metric]>0?2:0}}/>
        <span className="fg-hour">{time(r.hour).slice(0,2)}</span>
      </button>)}
    </div>
    <div className="fg-help">Виберіть годину на графіку, щоб побачити деталі.</div>
    <dl className="fg-details" aria-live="polite">{details.map(([title,value])=>
      <div key={title}><dt>{title}</dt><dd>{value ?? 'Немає даних'}</dd></div>)}</dl>
  </section>
}
export default function Forecast() {
  const [source,setSource] = useState('manual')
  const [history,setHistory] = useState(false)
  const [date,setDate] = useState(today)
  const [target,setTarget] = useState(null)
  const [data,setData] = useState(null)
  const [values,setValues] = useState([])
  const [rate,setRate] = useState('')
  const [busy,setBusy] = useState(false)
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const [revision,setRevision] = useState(0)
  const demo = source==='demo'
  const current = today()
  useEffect(()=>{
    const ctrl = new AbortController()
    setData(null)
    fetch('/api/forecast?date='+date+'&source='+source,{signal:ctrl.signal})
      .then(res=>{
        if (res.status===401) location.reload()
        if (!res.ok) throw Error()
        return res.json()
      }).then(result=>{
        if (ctrl.signal.aborted) return
        const actual = Array(24).fill('')
        for (const item of result.actual) actual[item.hour]=String(item.orders)
        setData({...result,actual})
        setRate(String(result.productivity))
        setValues(actual)
      }).catch(()=>{if (!ctrl.signal.aborted) setError('Не вдалося завантажити дані.')})
    return ()=>ctrl.abort()
  },[source,date,revision])
  const dirty = data && values.some((v,i)=>v!==data.actual[i])
  function switchView(nextDate,nextSource=source,nextHistory=history,linked=false) {
    if (!nextDate || nextDate<'1900-01-01' || nextDate>'2099-12-31' || (nextHistory && nextDate>=current)) return
    if (dirty && !confirm('Відкинути незбережені зміни замовлень?')) return
    if (nextHistory && !history) setTarget({date,suggestions:data?.suggestions ?? [],linked})
    if (!nextHistory) setTarget(null)
    setError(''); setNotice(''); setDate(nextDate); setSource(nextSource); setHistory(nextHistory)
    setRevision(v=>v+1)
  }
  async function save(path,body) {
    setBusy(true); setNotice(''); setError('')
    try {
      const response = await fetch('/api/forecast/'+path,{
        method:path==='demo'?'POST':'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
      })
      if (response.status===401) location.reload()
      const result = await response.json()
      if (!response.ok) throw Error(result.error)
      if (path==='history' && target?.linked && target.suggestions.includes(date)) {
        setHistory(false); setDate(target.date); setTarget(null)
        setNotice('Замовлення за '+displayDate(date)+' збережено. Прогноз на '+displayDate(target.date)+' оновлено.')
        setRevision(v=>v+1)
        return
      }
      setNotice(path==='demo'?'Демоісторія готова. Додано годин: '+result.added :
        path==='history'?'Збережено годин: '+result.saved:'Продуктивність оновлено.')
      setRevision(v=>v+1)
    } catch(e) { setError(e.message) }
    finally { setBusy(false) }
  }
  const rows = data?.rows ?? []
  const known = rows.filter(r=>r.n)
  const peaks = rows.filter(r=>r.peak)
  const total = known.reduce((sum,r)=>sum+r.orders,0)
  return <fieldset disabled={busy} className="min-w-0 space-y-5">
    <div className="flex flex-wrap justify-between gap-3">
      <div className="flex flex-wrap gap-1">
        <button className={button} aria-pressed={!history} onClick={()=>switchView(target?.date ?? date,source,false)}>Прогноз</button>
        <button className={button} aria-pressed={history} onClick={()=>switchView(history?date:offset(current,-1),source,true)}>Історія замовлень</button>
      </div>
      <div className="flex gap-1">
        <button className={button} aria-label="Попередній день" onClick={()=>switchView(offset(date,-1))}><ChevronLeft size={16}/></button>
        <input className={input} aria-label="Дата" type="date" min="1900-01-01" max={history?offset(current,-1):'2099-12-31'} value={date} onChange={e=>switchView(e.target.value)}/>
        <button className={button} aria-label="Наступний день" disabled={history && date>=offset(current,-1)} onClick={()=>switchView(offset(date,1))}><ChevronRight size={16}/></button>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Database size={18}/><select className={input} aria-label="Джерело даних" value={source} onChange={e=>switchView(date,e.target.value)}>
        <option value="manual">Власні дані</option><option value="demo">Демонстраційні дані</option>
      </select>
      {demo && <button className={primary} onClick={()=>save('demo',{})}>Згенерувати 3 місяці</button>}
      <span className="text-slate-500">{demo?'Демоісторія зберігається окремо.':'Враховано лише внесені вручну замовлення.'}</span>
    </div>
    {history && target && <section className="space-y-3 rounded-xl bg-teal-50 p-4 text-sm">
      <button className="font-semibold text-teal-800 underline" onClick={()=>switchView(target.date,source,false)}>← До прогнозу на {displayDate(target.date)}</button>
      {!!target.suggestions.length && <>
        <p>Для прогнозу на {displayDate(target.date)} ({weekday(target.date)}) підходять попередні дати з таким самим днем тижня.</p>
        <div className="flex flex-wrap gap-2">{target.suggestions.map(d=>
          <button key={d} className={button} aria-pressed={date===d} onClick={()=>{if(d!==date) switchView(d)}}>{displayDate(d)}</button>)}</div>
      </>}
    </section>}
    {notice && <p role="status" className="text-teal-700">{notice}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!data ? !error && <p>Завантаження…</p> : history ?
      <form className={card+' space-y-5'} onSubmit={event=>{
        event.preventDefault()
        if (data.actual.some((v,i)=>v!=='' && values[i]==='') && !confirm('Видалити значення очищених годин?')) return
        save('history',{date,values:values.map(v=>v===''?null:Number(v))})
      }}>
        <h2 className="text-lg font-semibold">Замовлення за {displayDate(date)} · {weekday(date)} · {values.filter(v=>v!=='').length} із 24 год</h2>
        <p className="text-sm text-slate-600">Час київський. Порожнє поле означає відсутність даних, 0 — відсутність замовлень. Доступні завершені дні.</p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
          {values.map((value,i)=><label key={i} className="text-sm text-slate-600">{time(i)}
            <input className={input+' mt-1 w-full'} type="number" min="0" max="1000000" readOnly={demo} placeholder="—" value={value}
              onChange={e=>setValues(values.map((v,h)=>h===i?e.target.value:v))}/></label>)}
        </div>
        {!demo && <button className={primary} disabled={!dirty}>{target?.linked && target.suggestions.includes(date)?'Зберегти й повернутися до прогнозу':'Зберегти замовлення'}</button>}
      </form> : <>
      <form className={card+' flex flex-wrap items-center gap-3 text-sm'} onSubmit={e=>{e.preventDefault();save('productivity',{productivity:Number(rate)})}}>
        <Settings2 size={18}/><label htmlFor="rate" className="font-semibold">Продуктивність складу</label>
        <input id="rate" type="number" className={input+' w-24'} required min="1" max="1000000" value={rate} onChange={e=>setRate(e.target.value)}/>
        <span>замовлень на працівника за годину</span><button className={button} disabled={Number(rate)===data.productivity}>Застосувати</button>
      </form>
      {!demo && data.suggestions?.length>0 && <div className="flex flex-wrap items-center gap-3 rounded-xl bg-teal-50 p-4 text-sm">
        <span>Прогноз на <b>{displayDate(date)} ({weekday(date)})</b> використовує історію за цей самий день тижня.</span>
        <button className={primary} onClick={()=>switchView(data.suggestions[0],source,true,true)}>Внести замовлення за {displayDate(data.suggestions[0])}</button>
      </div>}
      {!known.length ? <section className={card+' space-y-3'}>
        <h2 className="text-lg font-semibold">Для прогнозу бракує історії</h2>
        <p>Потрібні дані за такий самий день тижня протягом попередніх трьох місяців.</p>
        {!demo && <p className="text-sm text-slate-600">Для прикладу виберіть «Демонстраційні дані» та натисніть «Згенерувати 3 місяці».</p>}
      </section> : <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[[known.length===24?'Замовлень за добу':'Замовлень за '+known.length+' год',total],['Піковий час',peaks.map(r=>time(r.hour)).join(', ') || 'Немає'],['Максимум працівників',Math.max(...known.map(r=>r.staff))]].map(([title,value])=>
            <div key={title} className={card}><p className="mb-2 text-sm text-slate-600">{title}</p><strong className="text-2xl">{value}</strong></div>)}
        </div>
        <Graph key={date+source} rows={rows} actual={data.actual.map(v=>v===''?null:v)}/>
        <section className={card}>
          <h2 className="text-lg font-semibold">Розрахунок за годинами</h2>
          <p className="my-3 text-sm text-slate-600">Використано до 4 останніх однакових днів тижня з {data.from} до {offset(data.end,-1)}. Новіші дані мають більшу вагу. Прочерк означає відсутність даних. Пік — найбільша кількість замовлень.</p>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr>{['Час','Прогноз','Факт','Працівники','Спостереження'].map(t=><th className="p-2" key={t}>{t}</th>)}</tr></thead>
            <tbody>{rows.map(r=><tr key={r.hour} className={'border-t border-slate-100 '+(r.peak?'bg-orange-50 font-semibold':'')}>
              <td className="p-2">{time(r.hour)} {r.peak && '· Пік'}</td>
              {[r.orders,data.actual[r.hour] || null,r.staff,r.n].map((v,i)=><td key={i} className="p-2">{v ?? '—'}</td>)}
            </tr>)}</tbody>
          </table></div>
        </section>
      </>}
    </>}
  </fieldset>
}
