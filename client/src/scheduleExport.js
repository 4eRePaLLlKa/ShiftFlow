const pad = n => String(n).padStart(2,'0')
const time = h => pad(h%24)+':00'
const colors = {header:'164E63', day:'CCFBF1', night:'E0E7FF', off:'F1F5F9', plain:'FFFFFF'}
const cell = (value,kind='plain') => ({value,kind})
const dateLabel = date => new Date(date+'T12:00:00').toLocaleDateString('uk-UA',{weekday:'short',day:'2-digit',month:'2-digit'})
const period = s => time(s.start)+'–'+time(s.start+s.duration)+(s.start+s.duration>=24?' +1':'')
const kind = s => s.start>=20 || s.start<6 ? 'night' : 'day'

export function table({month,team,dates,cells,positions,personal,status}) {
  const date = d => month+'-'+pad(d)
  const title = 'ShiftFlow   /   '+month+'   /   '+status
  if (personal) {
    const rows = personal.shifts.map(s=>{
      const shift = {...s,start:s.startHour}
      const type = kind(shift)
      return [dateLabel(s.date),type==='night'?'Нічна':'Денна',period(shift),s.duration].map(v=>cell(v,type))
    })
    return {title,subtitle:personal.fullName+' · '+personal.position+' · '+personal.shifts.reduce((n,s)=>n+s.duration,0)+' год',
      headers:['Дата','Зміна','Час','Години'],rows}
  }
  const rows = team.map(p=>{
    let hours=0
    const days=dates.map(d=>{
      const s=cells.get(p.id+'-'+d)
      if (!s) return cell('—','off')
      hours+=s.duration
      return cell(period(s),kind(s))
    })
    return [cell(p.name),cell(positions[p.role]),cell(hours),...days]
  })
  return {title,subtitle:'Працівників · '+team.length+'     Годин · '+rows.reduce((n,row)=>n+row[2].value,0),
    headers:['Працівник','Посада','Год',...dates.map(d=>dateLabel(date(d)))],rows}
}

const legend = 'Бірюзовий — день     •     Фіолетовий — ніч     •     +1 — завершення наступного дня     •     Час київський'

export async function workbook(data) {
  const {default:ExcelJS}=await import('exceljs')
  const book=new ExcelJS.Workbook()
  const sheet=book.addWorksheet('Графік',{views:[{state:'frozen',xSplit:3,ySplit:4}]})
  sheet.columns=data.headers.map((_,i)=>({width:[42,25,9][i]??19}))
  for (const label of [data.title,data.subtitle,legend]) {
    const row=sheet.addRow([label])
    sheet.mergeCells(row.number,1,row.number,data.headers.length)
    row.font={bold:row.number===1,size:row.number===1?15:11,color:{argb:'FF164E63'}}
    row.height=24
  }
  for (const line of [data.headers.map(h=>cell(h,'header')),...data.rows]) {
    const row=sheet.addRow(line.map(c=>c.value))
    row.height=32
    row.eachCell((c,i)=>{
      const type=line[i-1].kind
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+colors[type]}}
      c.font={bold:type==='header'||i===3,color:{argb:type==='header'?'FFFFFFFF':'FF14283F'}}
      c.alignment={vertical:'middle',horizontal:i<3?'left':'center',wrapText:true}
    })
  }
  return new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}

export async function pdf(data,personal) {
  const {jsPDF}=await import('jspdf')
  const {default:url}=await import('dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url')
  const response=await fetch(url)
  if (!response.ok) throw Error('font')
  const bytes=new Uint8Array(await response.arrayBuffer())
  let binary=''
  for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
  const doc=new jsPDF({orientation:personal?'portrait':'landscape',format:personal?'a4':'a3',unit:'pt'})
  doc.addFileToVFS('ua.ttf',btoa(binary))
  doc.addFont('ua.ttf','UA','normal')
  doc.setFont('UA')
  const width=doc.internal.pageSize.getWidth()-48
  const capacity=personal?31:22
  const blocks=personal?1:Math.ceil((data.headers.length-3)/14)
  let page=0
  for(let block=0;block<blocks;block++){
    const slice=row=>personal?row:[...row.slice(0,3),...row.slice(3+14*block,17+14*block)]
    const headers=slice(data.headers)
    const widths=personal?[130,110,width-330,90]:[180,110,38,...headers.slice(3).map(()=>Math.min(100,(width-328)/(headers.length-3)))]
    for(let start=0;start<Math.max(1,data.rows.length);start+=capacity){
      if(page++) doc.addPage()
      doc.setTextColor('#164E63').setFontSize(16).text(data.title,24,32)
      doc.setFontSize(10).text(data.subtitle,24,53,{maxWidth:width})
      doc.setFontSize(8).text(legend,24,83)
      doc.text(String(page),width+24,32,{align:'right'})
      if(!data.rows.length) doc.text('На цей місяць змін немає.',24,150)
      const lines=[headers.map(h=>cell(h,'header')),...data.rows.slice(start,start+capacity).map(slice)]
      const height=personal?22:31
      lines.forEach((line,j)=>{
        let x=24
        line.forEach(({kind,value},i)=>{
          const w=widths[i], y=94+j*height
          doc.setFillColor('#'+colors[kind]).setDrawColor('#CBD5E1').rect(x,y,w,height,'FD')
          doc.setTextColor(kind==='header'?'#FFFFFF':'#14283F').setFontSize(personal?10:7.5)
          let text=doc.splitTextToSize(String(value),w-5)
          while(text.length>3 && doc.getFontSize()>4){
            doc.setFontSize(doc.getFontSize()-0.5)
            text=doc.splitTextToSize(String(value),w-5)
          }
          doc.text(text,x+w/2,y+height/2+3-(text.length-1)*doc.getFontSize()*0.575,{align:'center'})
          x+=w
        })
      })
    }
  }
  return doc.output('blob')
}

export function calendar(shifts,owner) {
  const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z'
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ShiftFlow//Schedule//UK']
  for(const s of shifts){
    const local=h=>new Date(Date.parse(s.date+'T00:00:00Z')+h*3600000).toISOString().slice(0,19).replace(/[-:]/g,'')
    lines.push('BEGIN:VEVENT','UID:'+owner+'-'+s.date+'@shiftflow','DTSTAMP:'+stamp,
      'DTSTART;TZID=Europe/Kyiv:'+local(s.startHour),'DTEND;TZID=Europe/Kyiv:'+local(s.startHour+s.duration),
      'SUMMARY:ShiftFlow · '+(kind({start:s.startHour})==='night'?'Нічна':'Денна')+' зміна','END:VEVENT')
  }
  return new Blob([[...lines,'END:VCALENDAR',''].join('\r\n')],{type:'text/calendar;charset=utf-8'})
}
