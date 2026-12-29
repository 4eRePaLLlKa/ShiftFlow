import { positions } from './staff.js'

// Largest remainders distribute integer places without rounding the total up.
export function splitDemand(staff,rules) {
  if (!staff) return [0,0,0,0]
  const leaders=Math.min(staff,rules?.leaders ?? 1)
  const k=staff-leaders
  const weights=rules?.weights ?? [2,1,1]
  if(weights.join() === '2,1,1') return [Math.ceil(k/2),Math.floor((k+2)/4),Math.floor(k/4),leaders]
  const total=weights.reduce((a,b)=>a+b)
  const result=weights.map(w=>Math.floor(k*w/total))
  const order=[0,1,2].sort((a,b)=>(k*weights[b])%total-(k*weights[a])%total)
  const leftover=k-result.reduce((a,b)=>a+b)
  for(let i=0;i<leftover;i++) result[order[i]]++
  return [...result,leaders]
}

function exceedsRun(u,day,limit){
  let count=1
  for(const step of [-1,1]){
    for(let d=day+step;u.starts.has(d);d+=step) count++
  }
  return count>limit
}

const zone = new Intl.DateTimeFormat('en-GB',{ timeZone:'Europe/Kyiv',hour:'2-digit',hourCycle:'h23' })

// Slot indices describe local clock hours. Rest uses elapsed hours across clock changes.
function elapsedClock(month) {
  const base = Date.parse(month+'-01') / 3600000
  const cache = new Map()
  return slot => {
    if (!cache.has(slot)) {
      const utc = base + slot - 2
      const hour = Number(zone.format(new Date(utc*3600000)))
      cache.set(slot,utc - (hour - slot%24 + 48)%24)
    }
    return cache.get(slot)
  }
}

export function plan({month,demand,employees,templates,rest,limit,fixed,rules,consecutive=31}) {
  const clock = elapsedClock(month)
  const length = demand.length
  const need = demand.map(n=>splitDemand(n,rules))
  const team = []
  const excluded = []
  const shifts = []
  const gaps = []
  let shortage = 0, required = 0, surplus = 0

  function cover(role,start,end) {
    for (let i=Math.max(0,start);i<Math.min(length,end);i++) need[i][role]--
  }
  for (const user of employees) {
    const role = positions.indexOf(user.position)
    const name = user.fullName || user.email
    if (role<0) { excluded.push(name); continue }
    const pref = user.preferences.find(p=>p.month===month)
    const next = user.preferences.find(p=>p.month>month)
    const person = {id:user.id,name,role,hours:0,nights:0,issues:0,days:0}
    const starts=new Set()
    let last = -Infinity, following = Infinity
    for (const schedule of user.schedules) {
      for (const {day,template:t} of schedule.assignments) {
        if (schedule.month<month) {
          const prevDays = new Date(Date.parse(month+'-01')-86400000).getUTCDate()
          starts.add(day-prevDays)
          const end = (day-prevDays-1)*24+t.startHour+t.duration
          if (end>=-48) {
            last = Math.max(last,clock(end))
            cover(role,0,end)
          }
        } else {
          starts.add(length/24+day)
          const start = length+(day-1)*24+t.startHour
          following = Math.min(following,clock(start))
        }
      }
    }
    team.push({person,pref,next,last,following,starts,booked:[]})
  }

  function preferences({pref,next},day,{t,end,night}) {
    const issues = []
    const tomorrowOff = day===length/24 ? next?.daysOff.includes(1) : pref?.daysOff.includes(day+1)
    const off = pref?.daysOff.includes(day) || (end>day*24 && tomorrowOff)
    const choice = pref?.daysOff.includes(day) ? null : (pref?.overrides?.[day] ?? pref)
    const duration = choice?.duration && choice.duration!==t.duration
    const period = choice?.period && choice.period!=='ANY' && choice.period!==(night?'NIGHT':'DAY')
    if (off) issues.push('Бажаний вихідний')
    if (duration) issues.push('Тривалість')
    if (period) issues.push('Час доби')
    return {issues,off,duration,period}
  }
  function assign(u,day,{t,start,end,night,beginAt,endAt},issues) {
    const p=u.person
    cover(p.role,start,end)
    p.hours+=t.duration
    p.nights+=Number(night)
    p.days++
    p.issues+=Number(issues.length>0)
    u.starts.add(day)
    u.booked.push({day,beginAt,endAt})
    shifts.push({userId:p.id,day,templateId:t.id,start:t.startHour,duration:t.duration,issues})
  }
  function interval(day,t) {
    const start=(day-1)*24+t.startHour
    const end=start+t.duration
    return {t,start,end,beginAt:clock(start),endAt:clock(end),night:t.startHour>=20 || t.startHour<6}
  }
  function fillDay(day,priority) {
    const options=templates.map(t=>interval(day,t))
    for (let role=0;role<positions.length;role++) {
      const pool = team.filter(u=>u.person.role===role)
      const used = new Set(pool.filter(u=>u.booked.some(s=>s.day===day)).map(u=>u.person.id))
      while (used.size<pool.length) {
        let best
        for (const option of options) {
          const {t,start,end,beginAt,endAt,night} = option
          let gain=0, excess=0
          for (let i=start;i<Math.min(length,end);i++) {
            if (need[i][role]>0) gain++
            else if (demand[i]!==null) excess++
          }
          if (!gain || (priority && gain<t.duration*0.75)) continue
          for (const u of pool) {
            const {person:p,pref,next} = u
            if (used.has(p.id) || exceedsRun(u,day,consecutive) || p.hours+t.duration>limit ||
                beginAt-u.last<rest || u.following-endAt<rest ||
                u.booked.some(s=>beginAt-s.endAt<rest && s.beginAt-endAt<rest)) continue
            const {issues,off,duration,period} = preferences(u,day,option)
            // Compare only feasible assignments. Every accepted shift removes a deficit.
            const score = gain*4 - excess*2 - p.hours*0.25 - (night?p.nights:0)
              + (pref?.workDays?.includes(day) ? 16 : 0)
              - (off?32:0) - (duration?7:0) - (period?8:0)
            if (!best || score>best.score) best={u,option,score,issues}
          }
        }
        if (!best) break
        used.add(best.u.person.id)
        assign(best.u,day,best.option,best.issues)
      }
    }
  }
  if (fixed) {
    const people=new Map(team.map(u=>[u.person.id,u]))
    const reject=message=>{ throw Object.assign(new Error(message),{status:409}) }
    for (const {userId,day,templateId} of fixed) {
      const u=people.get(userId)
      const t=templates.find(item=>item.id===templateId)
      if (!u || !t || !Number.isInteger(day) || day<1 || day>length/24)
        reject('Працівник або шаблон недоступний. Оновіть графік.')
      const slot=interval(day,t)
      const {person:p,booked}=u
      if (booked.some(s=>s.day===day)) reject('На цю дату вже призначено зміну.')
      if (exceedsRun(u,day,consecutive)) reject(p.name+' · Перевищено ліміт робочих днів поспіль: '+consecutive)
      const hours=p.hours+t.duration
      if (hours>limit) reject(p.name+' · '+hours+' год перевищують місячний ліміт '+limit+' год.')
      const pause=Math.min(slot.beginAt-u.last,u.following-slot.endAt,
        ...booked.map(s=>Math.max(slot.beginAt-s.endAt,s.beginAt-slot.endAt)))
      if (pause<rest) reject(p.name+' · '+day+' число. '+(pause<0?'Зміни перетинаються.':
        'Недостатній відпочинок між змінами. Доступно '+pause+' год, потрібно '+rest+' год.'))
      assign(u,day,slot,preferences(u,day,slot).issues)
    }
  } else for (const priority of [true,false]) {
    for (let day=1;day<=length/24;day++) fillDay(day,priority)
  }
  shifts.sort((a,b)=>a.day-b.day || a.start-b.start || a.userId-b.userId)
  for (let role=0;role<positions.length;role++) {
    for (let i=0;i<length;i++) {
      if (demand[i]===null) continue
      const missing=need[i][role]
      required+=splitDemand(demand[i],rules)[role]
      surplus+=Math.max(0,-missing)
      if (missing<=0) continue
      shortage+=missing
      const day=Math.floor(i/24)+1, hour=i%24
      const last=gaps.at(-1)
      if (last && last.day===day && last.role===role && last.end===hour && last.missing===missing) last.end++
      else gaps.push({role,day,start:hour,end:hour+1,missing})
    }
  }
  gaps.sort((a,b)=>a.day-b.day || a.start-b.start)
  const unmet = team.flatMap(({person,pref,booked}) => (pref?.workDays ?? [])
    .filter(day=>!booked.some(s=>s.day===day))
    .map(day=>({day,userId:person.id,issues:['Бажаний робочий день без зміни']})))
  return {month,positions,team:team.map(u=>u.person),excluded,shifts,unmet,gaps,required,shortage,surplus,
    unknown:demand.flatMap((v,i)=>v===null?[i]:[])}
}
