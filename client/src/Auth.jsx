import Admin from './Admin.jsx'
import { useEffect, useState } from 'react'

async function request(path, body) {
  const res = await fetch('/api/' + path, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  } : {})
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status })
  return data
}

function Field({ name, label, type = 'password', autoComplete }) {
  return <label className="block text-sm font-medium text-slate-700">{label}
    <input required type={type} name={name} autoComplete={autoComplete}
      className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-teal-600"/>
  </label>
}

export default function Auth({ children }) {
  const [user, setUser] = useState(null)
  const [changing, setChanging] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const check = () => request('me').then(setUser).catch(e => {
      if (e.status === 401) {
        setUser(null)
        setChanging(false)
      } else setError('Не вдалося перевірити сеанс. Перевірте підключення.')
    })
    check().finally(() => setBusy(false))
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [])

  async function submit(action, fields) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (action === 'password' && fields.password !== fields.confirm)
        return setError('Нові паролі не збігаються.')
      const result = await request(action, fields)
      if (action === 'login') setUser(result)
      else {
        setUser(null)
        setChanging(false)
        if (action === 'password') setNotice('Пароль змінено. Увійдіть із новим паролем.')
      }
    } catch (e) {
      if (action !== 'login' && e.status === 401) {
        setUser(null)
        setChanging(false)
      }
      setError(e.status ? e.message : 'Сервер недоступний. Спробуйте ще раз.')
    } finally {
      setBusy(false)
    }
  }

  const message = error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>
  if (user?.role === 'ADMIN' && !changing) return <Admin user={user} message={message}
    change={() => {setChanging(true); setError('')}} logout={() => submit('logout', {})}>{children}</Admin>
  if (user && !changing) return <>
    <nav className="bg-slate-950 text-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-4 p-6 text-sm">
        <b className="mr-auto text-xl">Shift<span className="text-teal-300">Flow</span></b>
        <div className="break-all">{user.email}<div className="text-teal-300">{user.role === 'ADMIN' ? 'Адміністратор' : 'Працівник'}</div></div>
        <button disabled={busy} onClick={() => {setChanging(true); setError('')}}>Змінити пароль</button>
        <button disabled={busy} onClick={() => submit('logout', {})} className="rounded-lg border border-slate-600 px-4 py-2">Вийти з усіх пристроїв</button>
        {message}
      </div>
    </nav>
    {user.role === 'ADMIN' ? children : <p className="mx-auto max-w-4xl p-6">Ви увійшли як працівник. Шаблони змін доступні адміністратору.</p>}
  </>

  return <main className="grid min-h-dvh place-items-center bg-slate-100 p-5">
    <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-xl md:grid-cols-[4fr_5fr]">
      <aside className="flex flex-col justify-between bg-slate-950 p-7 text-white md:p-10">
        <b className="text-2xl tracking-tight">Shift<span className="text-teal-300">Flow</span></b>
        <div className="hidden md:block">
          <svg viewBox="0 0 300 180" aria-hidden="true" className="mb-9">
            {[0,1,2,3,4,5,6,7,8].map(i => <path key={i} d={`M${i*36+6} 0v180`} stroke="#233449" strokeDasharray="4 5"/>)}
            {[0,1,2,3].map(i => <rect key={i} x={[6,78,150,42][i]} y={i*44+6} width={i%2?144:108} height="30" rx="9" fill={['#5eead4','#0d9488','#e2e8f0','#2dd4bf'][i]}/>)}
          </svg>
          <p className="text-3xl font-semibold">Планування змін</p>
          <p className="mt-2 text-slate-300">Склад · 24/7</p>
        </div>
      </aside>
      <form key={String(changing)} className="space-y-5 p-7 md:p-12" onSubmit={e => {
        e.preventDefault()
        submit(changing ? 'password' : 'login', Object.fromEntries(new FormData(e.currentTarget)))
      }}>
        <h1 className="text-3xl font-bold text-slate-900">{changing ? 'Зміна пароля' : 'Вхід у ShiftFlow'}</h1>
        {notice && <p role="status" className="text-teal-800">{notice}</p>}
        {changing ? <Field name="current" label="Поточний пароль" autoComplete="current-password"/> :
          <Field name="email" label="Електронна пошта" type="email" autoComplete="username"/>}
        <Field name="password" label={changing ? 'Новий пароль' : 'Пароль'} autoComplete={changing ? 'new-password' : 'current-password'}/>
        {changing && <>
          <Field name="confirm" label="Повторіть новий пароль" autoComplete="new-password"/>
          <p className="text-sm text-slate-600">Від 12 символів до 72 байтів. Після зміни пароля всі сеанси завершаться.</p>
        </>}
        {message}
        <button disabled={busy} className="w-full rounded-xl bg-teal-700 py-3 font-semibold text-white hover:bg-teal-800 disabled:opacity-60">
          {busy ? 'Зачекайте…' : changing ? 'Зберегти пароль' : 'Увійти'}
        </button>
        {changing ? <button type="button" disabled={busy} onClick={() => {setChanging(false); setError('')}}>Скасувати</button> :
          <p className="text-sm text-slate-500">Дані для входу надає адміністратор складу.</p>}
      </form>
    </div>
  </main>
}
