import { dateKey, type Workspace } from './model'
import { cents, invoiceStatus, invoiceTotal, lineTotal, vendorData, type VendorInvoice } from './vendors'
import { downloadBlob } from './statements'

export type VendorEvent = {date:string;vendorId:string;clientId:string;service:string;reference:string;description:string;currency:string;charge:number;paid:number;status:string;source:'Invoice'|'Payment'|'Expense';due:string}

function allocate(total:number,weights:number[]) {
  const sum=weights.reduce((a,b)=>a+b,0)
  if(!sum)return weights.map((_,i)=>i===0?total:0)
  let used=0,cumulative=0
  return weights.map(weight=>{
    cumulative+=weight
    const next=Number((BigInt(total)*BigInt(cumulative)+BigInt(sum)/2n)/BigInt(sum))
    const portion=next-used
    used=next
    return portion
  })
}

function invoiceEvents(invoice:VendorInvoice,today:string):VendorEvent[] {
  const total=invoiceTotal(invoice)
  const weights=allocate(total,invoice.lines.map(lineTotal))
  const base={vendorId:invoice.vendorId,reference:invoice.number,currency:invoice.currency,status:invoiceStatus(invoice,today),due:invoice.due}
  const items=invoice.lines.map((line,index)=>({...base,clientId:line.clientId||invoice.clientId,service:line.serviceName,description:line.description,charge:weights[index],paid:0,date:invoice.date,source:'Invoice' as const}))
  let remaining=[...weights]
  const payments=[...invoice.payments].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id))
  return [...items,...payments.flatMap(payment=>{
    const paid=allocate(cents(payment.amount),remaining)
    remaining=remaining.map((value,i)=>value-paid[i])
    return items.flatMap((item,i)=>paid[i]?[{...item,reference:payment.reference||invoice.number,description:'Payment · '+item.description,charge:0,paid:paid[i],date:payment.date,source:'Payment' as const}]:[])
  })]
}

export function vendorEvents(workspace:Workspace,today=dateKey()):VendorEvent[] {
  return [...vendorData(workspace).invoices.flatMap(invoice=>invoiceEvents(invoice,today)),...workspace.payments.flatMap((row):VendorEvent[]=>{
    if(row.type!=='Expense'||!row.vendorId)return []
    const value=cents(row.amount)
    const due=row.dueDate||row.date
    const base={vendorId:row.vendorId,clientId:row.clientId,service:row.serviceName||'',reference:row.invoice||row.reference||'',currency:row.currency||workspace.profile.currency,due,description:row.title,status:row.status==='Paid'?'Paid':due<today?'Overdue':'Unpaid'}
    return [{...base,date:row.date,source:'Expense',charge:value,paid:0},...(row.status==='Paid'?[{...base,date:row.paidAt||row.date,source:'Payment' as const,charge:0,paid:value}]:[])]
  })].sort((a,b)=>a.date.localeCompare(b.date))
}

export function vendorBalances(events:VendorEvent[],start:string,end:string,today=dateKey()) {
  const summaries=new Map<string,{opening:number;invoiced:number;expenses:number;paid:number;closing:number;overdue:number}>()
  for(const row of events){
    if(end&&row.date>end)continue
    const total=summaries.get(row.currency)??{opening:0,invoiced:0,expenses:0,paid:0,closing:0,overdue:0}
    if(start&&row.date<start)total.opening+=row.charge-row.paid
    else {total.expenses+=row.charge;total.invoiced+=row.source==='Invoice'?row.charge:0;total.paid+=row.paid}
    total.closing+=row.charge-row.paid
    if(row.due<(end&&end<today?end:today))total.overdue+=row.charge-row.paid
    summaries.set(row.currency,total)
  }
  return summaries
}

export async function exportVendorReport(format:string,title:string,headers:string[],rows:string[][]) {
  const name='fijas-vendor-report'
  if(format==='CSV'){
    const cell=(value:string)=>'"'+(/^[\s]*[=+@-]/.test(value)?"'":'')+value.replaceAll('"','""')+'"'
    downloadBlob(new Blob(['\ufeff'+[headers,...rows].map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),name+'.csv')
  }
  if(format==='Excel'){
    const {default:write}=await import('write-excel-file/universal')
    const file=await write([headers,...rows].map(row=>row.map(value=>({value,type:String}))),{sheet:'Vendor report'}).toBlob()
    downloadBlob(file,name+'.xlsx')
  }
  if(format==='PDF'){
    const [{jsPDF},{default:autoTable}]=await Promise.all([import('jspdf'),import('jspdf-autotable')])
    const pdf=new jsPDF({orientation:'landscape',format:'a4'})
    pdf.text('Fijas Workspace',14,15);pdf.setFontSize(11);pdf.text(title,14,23)
    autoTable(pdf,{head:[headers],body:rows,startY:28,styles:{fontSize:8,overflow:'linebreak'}})
    pdf.save(name+'.pdf')
  }
  if(format==='Print'){
    const target=window.open('','_blank')
    if(!target)throw Error('Allow pop-ups to print the report.')
    target.opener=null
    const doc=target.document
    doc.title='Fijas Workspace · '+title
    const heading=doc.createElement('h1');heading.textContent=doc.title;doc.body.append(heading)
    const table=doc.createElement('table');table.style.cssText='width:100%;border-collapse:collapse;font:12px sans-serif'
    for(const [index,row] of [headers,...rows].entries()){
      const tr=table.insertRow()
      for(const value of row){const cell=doc.createElement(index?'td':'th');cell.textContent=value;cell.style.cssText='padding:5px;border:1px solid #ddd';tr.append(cell)}
    }
    doc.body.append(table);target.focus();target.print()
  }
}
