export function summarize(data,role) {
  const matches=i=>role==='' || i===Number(role)
  const team=data.people.filter(p=>matches(p.role)).sort((a,b)=>b.hours-a.hours)
  const sum=key=>team.reduce((n,p)=>n+p[key],0)
  const hours=sum('hours')
  const average=team.length?hours/team.length:0
  const deviation=team.length?Math.sqrt(team.reduce((n,p)=>n+(p.hours-average)**2,0)/team.length):0
  const slots=data.hours.map(({need,assigned})=>{
    let required=0,planned=0,missing=0
    assigned.forEach((n,i)=>{
      if(!matches(i)) return
      planned+=n
      if(need){
        required+=need[i]
        missing+=Math.max(0,need[i]-n)
      }
    })
    return {required:need?required:null,planned,missing:need?missing:null}
  })
  return {team,slots,hours,average,deviation,night:sum('night'),day:sum('day'),met:sum('met'),total:sum('total')}
}

export function groupSlots(slots,day) {
  const groups=day?slots.slice((day-1)*24,day*24).map(s=>[s]):
    Array.from({length:slots.length/24},(_,i)=>slots.slice(i*24,i*24+24))
  return groups.map((list,i)=>{
    const known=list.filter(s=>s.required!==null)
    const sum=(rows,key)=>rows.reduce((v,s)=>v+s[key],0)
    return {label:day?String(i).padStart(2,'0'):String(i+1),planned:sum(list,'planned'),
      required:known.length===list.length?sum(list,'required'):null,
      missing:known.length?sum(known,'missing'):null,unknown:list.length-known.length}
  })
}
