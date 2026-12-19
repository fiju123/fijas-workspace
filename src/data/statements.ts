import { amount, rangeLabel, type DateRange, type Ledger, type Statement } from './finance'
import type { Row } from 'write-excel-file/universal'

const headers=['Date','Description','Reference','Debit','Credit','Running balance']
const formatted=(value:number)=>amount(value).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
const detail=(row:Ledger['rows'][number])=>[row.description,row.description===row.kind?'':row.kind,row.serviceName?'Service: '+row.serviceName:'',row.billingMonth,row.method,row.due?'Due '+row.due:'',row.status,row.overdue&&row.status==='Partially paid'?'Overdue':''].filter(Boolean).join(' · ')
const reference=(row:Ledger['rows'][number])=>[row.reference,row.invoice].filter(Boolean).join(' / ')
const formatRows=(ledger:Ledger)=>ledger.rows.map(row=>[row.date,detail(row),reference(row),row.debit?formatted(row.debit):'',row.credit?formatted(row.credit):'',formatted(row.balance)])
const figures=(row:Ledger)=>[['Opening balance',row.opening],['Total charges',row.charges],['Total payments',row.payments],['Discounts',row.discounts],['Net adjustments',row.adjustments],['Refunds',row.refunds],['Closing balance',row.closing],['Outstanding',row.outstanding],['Overdue',row.overdue],['Advance credit',row.advance]] as const
const contact=(statement:Statement)=>[statement.client.contact,statement.client.email,statement.client.phone].filter(Boolean).join(' | ')
const label=(statements:Statement[])=>statements.length===1?statements[0].client.name:'All clients'
export const statementName=(statements:Statement[],extension:string)=>'fijas-statement-'+(label(statements).replace(/[^\p{L}\p{N}]+/gu,'-').toLowerCase()||'client')+'.'+extension

export function downloadBlob(blob:Blob,name:string){
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

const csvCell=(value:string|number)=>{
  const text=typeof value==='string'&&/^(?:\s*[=+@-]|[\t\r\n])/.test(value)?"'"+value:String(value)
  return '"'+text.replaceAll('"','""')+'"'
}
export function statementCsv(statements:Statement[],range:DateRange){
  const lines:(string|number)[][]=[['Fijas Workspace — Client financial statement'],['Period',rangeLabel(range)]]
  for(const statement of statements)for(const ledger of statement.money){
    lines.push([],['Client',statement.client.name],['Contact',contact(statement)],['Currency',ledger.currency])
    lines.push(...figures(ledger).map(([name,value])=>[name,amount(value)]))
    lines.push(headers,...ledger.rows.map(row=>[row.date,detail(row),reference(row),amount(row.debit),amount(row.credit),amount(row.balance)]))
  }
  return '\uFEFF'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
}

export async function statementWorkbook(statements:Statement[],range:DateRange){
  const {default:writeXlsx}=await import('write-excel-file/universal')
  const header=(cells:string[]):Row=>cells.map(value=>({value,type:String,fontWeight:'bold',color:'#FFFFFF',backgroundColor:'#111A30'}))
  const text=(value:string)=>({value,type:String})
  const number=(value:number)=>({value:amount(value),type:Number,format:'#,##0.00;[Red]-#,##0.00'})
  const sheet:Row[]=[header(['Fijas Workspace','Client financial statement']),['Period',rangeLabel(range)].map(text)]
  for(const statement of statements)for(const ledger of statement.money){
    sheet.push([],header(['Client',statement.client.name,ledger.currency]))
    if(contact(statement))sheet.push(['Contact',contact(statement)].map(text))
    for(const [name,value] of figures(ledger))sheet.push([text(name),number(value)])
    sheet.push(header(headers))
    for(const row of ledger.rows){
      sheet.push([text(row.date),{...text(detail(row)),wrap:true},text(reference(row)),number(row.debit),number(row.credit),number(row.balance)])
    }
  }
  return writeXlsx(sheet,{sheet:'Client statements',columns:[20,50,24,17,17,20].map(width=>({width}))}).toBlob()
}

export async function statementPdf(statements:Statement[],range:DateRange){
  const [{jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
  const pdf=new jsPDF({format:'a4',orientation:'portrait',unit:'mm'})
  pdf.setProperties({title:'Fijas Workspace - Client financial statement',author:'Fijas Workspace'})
  let first=true
  for(const statement of statements)for(const ledger of statement.money){
    if(!first)pdf.addPage()
    first=false
    pdf.setFillColor('#111a30')
    pdf.rect(0,0,210,35,'F')
    pdf.setTextColor('#ffffff')
    pdf.setFontSize(17)
    pdf.text('Fijas Workspace',14,15)
    pdf.setFontSize(11)
    pdf.text('Client financial statement',14,24)
    pdf.setTextColor('#111a30')
    pdf.setFontSize(14)
    const name=pdf.splitTextToSize(statement.client.name,182)
    pdf.text(name,14,45)
    const metaStart=46+name.length*5
    pdf.setFontSize(9)
    const meta=pdf.splitTextToSize([contact(statement),rangeLabel(range),ledger.currency].filter(Boolean).join(' | '),182)
    pdf.text(meta,14,metaStart)
    autoTable(pdf,{startY:metaStart+meta.length*4,head:[['Summary',ledger.currency]],body:figures(ledger).map(([name,value])=>[name,formatted(value)]),theme:'striped',headStyles:{fillColor:'#5947cf'},styles:{fontSize:8,cellPadding:1.6},columnStyles:{1:{halign:'right'}}})
    const previous=pdf as typeof pdf & {lastAutoTable?:{finalY:number}}
    autoTable(pdf,{startY:(previous.lastAutoTable?.finalY||110)+8,head:[headers],body:formatRows(ledger).length?formatRows(ledger):[['','No transactions in this period','','','','']],theme:'striped',headStyles:{fillColor:'#111a30'},styles:{fontSize:8,overflow:'linebreak',cellPadding:2},columnStyles:{0:{cellWidth:22},2:{cellWidth:28},3:{halign:'right'},4:{halign:'right'},5:{halign:'right'}},margin:{top:14,bottom:17}})
  }
  const count=pdf.getNumberOfPages()
  for(let page=1;page<=count;page++){
    pdf.setPage(page)
    pdf.setFontSize(8)
    pdf.setTextColor('#555b70')
    pdf.text('Fijas Workspace',14,288)
    pdf.text(page+' / '+count,196,288,{align:'right'})
  }
  return pdf
}

const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]||char))
export function printableStatement(statements:Statement[],range:DateRange){
  const table=(columns:string[],rows:string[][])=>'<table><thead><tr>'+columns.map(text=>'<th>'+escape(text)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(text=>'<td>'+escape(text)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
  const sections=statements.flatMap(statement=>statement.money.map(ledger=>'<section><h2>'+escape(statement.client.name)+'</h2><p>'+escape([contact(statement),rangeLabel(range),ledger.currency].filter(Boolean).join(' | '))+'</p>'+table(['Summary',ledger.currency],figures(ledger).map(([name,value])=>[name,formatted(value)]))+table(headers,formatRows(ledger))+'</section>')).join('')
  return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Fijas Workspace statement</title><style>@page{size:A4;margin:14mm}body{font:10pt system-ui;color:#111a30}h1{font-size:20pt;margin:0}h2{margin:0}section{margin-top:18px}section+section{break-before:page}table{border-collapse:collapse;width:100%;margin:12px 0}thead{display:table-header-group}th,td{text-align:left;padding:5px;border-bottom:1px solid #d5d7e0;overflow-wrap:anywhere}tr{break-inside:avoid}th{background:#ecebfa}</style><h1>Fijas Workspace</h1><p>Client financial statement</p>'+sections+'</html>'
}

export function printStatement(statements:Statement[],range:DateRange){
  const frame=document.createElement('iframe')
  frame.title='Print client statement'
  frame.style.cssText='position:fixed;width:0;height:0;border:0'
  frame.onload=()=>{
    const target=frame.contentWindow
    if(!target)return
    target.addEventListener('afterprint',()=>frame.remove(),{once:true})
    target.print()
  }
  frame.srcdoc=printableStatement(statements,range)
  document.body.append(frame)
}

