import {useEffect,useRef,useState} from 'react'
import {Bell,CheckCheck,X} from 'lucide-react'

const when=new Intl.DateTimeFormat('uk-UA',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Kyiv'})
const api='/api/notifications'

export default function Notifications(){
  const dialog=useRef(null)
  const request=useRef(0)
  const [feed,setFeed]=useState(null)
  const [error,setError]=useState(false)
  const [busy,setBusy]=useState(false)
  const [skip,setSkip]=useState(0)
  async function load(){
    const id=++request.current
    try {
      const res=await fetch(api+'?skip='+skip)
      if(res.status===401) return location.reload()
      if(!res.ok) throw Error()
      const data=await res.json()
      if(id===request.current){setFeed(data);setError(false)}
    } catch {if(id===request.current) setError(true)}
  }
  useEffect(()=>{
    dialog.current.scrollTop=0
    load()
    const poll=()=>{if(!document.hidden) load()}
    const timer=setInterval(poll,60000)
    document.addEventListener('visibilitychange',poll)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',poll)}
  },[skip])
  async function mark(target){
    setBusy(true)
    try {
      const res=await fetch(api+'/'+target,{method:'PATCH',headers:{'Content-Type':'application/json'},body:'{}'})
      if(!res.ok) throw Error()
      await load()
    } catch {setError(true)}
    finally {setBusy(false)}
  }
  const count=feed?.unread || 0
  return <>
    <button aria-label={'Сповіщення · непрочитаних '+count} onClick={()=>{dialog.current.showModal();load()}}
      className="relative rounded-xl border border-slate-200 bg-white p-3 text-teal-800 hover:bg-teal-50">
      <Bell size={20}/>
      {(count>0 || error) && <span className="absolute -right-2 -top-2 min-w-5 rounded-full bg-rose-600 px-1 text-xs font-bold leading-5 text-white">{error?'!':count>99?'99+':count}</span>}
    </button>
    <dialog ref={dialog} aria-label="Сповіщення" onClose={()=>setSkip(0)}
      className="m-auto max-h-[85dvh] w-[min(30rem,92vw)] rounded-2xl bg-white text-slate-900 shadow-xl backdrop:bg-slate-950/40">
      <div className="sticky top-0 border-b border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Сповіщення</h2>
          <button aria-label="Закрити" className="rounded-lg p-2 hover:bg-slate-100" onClick={()=>dialog.current.close()}><X size={20}/></button>
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <span className="text-slate-500">Непрочитані · {count}</span>
          <button disabled={!count||busy} onClick={()=>mark('all')} className="flex items-center gap-1 font-semibold text-teal-700 disabled:opacity-40"><CheckCheck size={17}/>Прочитати всі</button>
        </div>
      </div>
      {error?<p role="alert" className="p-5">Не вдалося оновити сповіщення. <button className="underline" onClick={load}>Повторити</button></p>:
        !feed?.items.length && <p className="p-6 text-center text-slate-500">{feed?'Сповіщень поки немає':'Завантаження…'}</p>}
      {feed?.items.map(n=><article key={n.id} className={'border-b border-slate-100 p-5 text-sm '+(n.read?'text-slate-600':'bg-teal-50')}>
        <p className="break-words">{n.message}</p>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
          <time className="text-slate-500">{when.format(new Date(n.createdAt))}</time>
          {!n.read && <button className="font-semibold text-teal-800" disabled={busy} onClick={()=>mark(n.id)}>Позначити прочитаним</button>}
        </div>
      </article>)}
      {skip>0 && <button className="w-full p-3 text-teal-700" onClick={()=>setSkip(t=>t-20)}>Новіші</button>}
      {feed?.more && <button onClick={()=>setSkip(t=>t+20)} className="w-full p-4 font-semibold text-teal-700">Показати давніші</button>}
    </dialog>
  </>
}
