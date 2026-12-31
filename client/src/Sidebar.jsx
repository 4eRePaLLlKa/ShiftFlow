import {useRef} from 'react'
import {Menu,X,Warehouse,KeyRound,LogOut} from 'lucide-react'

export default function Sidebar({pages,page,go,user,logout,change,message}){
  const drawer=useRef(null)
  const brand=<div className="flex items-center gap-3 text-2xl font-bold tracking-tight"><span className="grid size-10 place-items-center rounded-xl bg-teal-300 text-slate-950"><Warehouse size={23}/></span><span>Shift<span className="text-teal-300">Flow</span></span></div>
  const content=<>
    <div className="flex items-center justify-between px-2">{brand}<button className="p-2 lg:hidden" aria-label="Закрити меню" onClick={()=>drawer.current.close()}><X/></button></div>
    <nav className="grid gap-1.5">
      {pages.map(([title,Icon],i)=><div key={title}>
        {(i===0 || i===3 && change || i===7) && <p className="mb-3 mt-6 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-slate-400">{i===0?'Робочий простір':i===3?'Планування':'Система'}</p>}
        <button aria-current={i===page?'page':undefined} onClick={()=>{drawer.current.close();go(i);window.scrollTo(0,0)}}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-300 hover:bg-white/10 aria-current:bg-teal-300/15 aria-current:text-teal-200">
          <Icon size={19}/>{title}{i===page && <span className="ml-auto size-1.5 rounded-full bg-teal-300"/>}
        </button></div>)}
    </nav>
    <div className="mt-auto grid gap-4 border-t border-white/10 px-2 pt-5 text-sm text-slate-300">
      <div className="flex items-center gap-2"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-100 font-bold uppercase text-teal-900">{user.email[0]}</span>
      <div className="min-w-0"><p className="font-semibold text-white">{change?'Адміністратор':'Працівник'}</p><p className="truncate text-xs" title={user.email}>{user.email}</p></div></div>
      {change && <button className="flex items-center gap-2 hover:text-white" onClick={change}><KeyRound size={16}/>Змінити пароль</button>}
      <button className="flex items-center gap-2 hover:text-white" onClick={logout}><LogOut size={16}/>Вийти з усіх пристроїв</button>{message}
    </div>
  </>
  return <>
    <aside className="rail sticky top-0 hidden lg:flex">{content}</aside>
    <div className="flex items-center justify-between bg-[#101d33] px-4 py-3 text-white lg:hidden">{brand}
      <button className="rounded-xl bg-white/10 p-2" aria-label="Відкрити меню" onClick={()=>drawer.current.showModal()}><Menu/></button></div>
    <dialog ref={drawer} className="rail backdrop:bg-slate-950/50" onClick={e=>{if(e.clientX>e.currentTarget.offsetWidth) drawer.current.close()}}>{content}</dialog>
  </>
}
