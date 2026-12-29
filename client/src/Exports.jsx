import {useState} from 'react'
import {Download, Printer} from 'lucide-react'
import {table,calendar,workbook,pdf} from './scheduleExport'

function printFile(url) {
  const frame=document.createElement('iframe')
  frame.style.cssText='position:fixed;width:1px;height:1px;bottom:0;right:0;border:0'
  frame.onload=()=>frame.contentWindow.print()
  frame.src=url
  document.body.append(frame)
  setTimeout(()=>frame.remove(),120000)
}

export default function Exports(props) {
  const [busy,setBusy]=useState('')
  const [error,setError]=useState(false)
  const {personal,month}=props
  async function run(format) {
    setBusy(format)
    setError(false)
    try {
      const data=table(props)
      const file=format==='ics'?calendar(personal.shifts,personal.owner):
        format==='xlsx'?await workbook(data):await pdf(data,!!personal)
      const url=URL.createObjectURL(file)
      setTimeout(()=>URL.revokeObjectURL(url),120000)
      if(format==='print') return printFile(url)
      const link=document.createElement('a')
      link.href=url
      link.download='ShiftFlow-'+month+'.'+format
      link.click()
    } catch {
      setError(true)
    } finally {
      setBusy('')
    }
  }
  const formats=personal?[['pdf','PDF'],['ics','Google Calendar (.ics)']]:
    [['xlsx','Excel'],['pdf','PDF'],['print','Друк']]
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <span className="text-slate-600">{personal?'Мій графік':'Експорт за вибраними фільтрами'}</span>
    {formats.map(([id,label])=>{
      const Icon=id==='print'?Printer:Download
      return <button type="button" key={id} onClick={()=>run(id)}
        disabled={!!busy || (id==='ics' && !personal.shifts.length)}
        className="flex items-center gap-2 rounded-lg border border-teal-200 bg-white px-3 py-2 font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50">
        <Icon size={16}/>{busy===id?'Підготовка…':label}</button>
    })}
    {personal && <p className="w-full text-xs text-slate-500">Файл .ics можна імпортувати в Google Календар. Подальші зміни графіка автоматично не оновлюються.</p>}
    {error && <p role="alert">Не вдалося створити файл. Спробуйте ще раз.</p>}
  </div>
}
