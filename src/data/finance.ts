import { dateKey, fromKey, paymentDue, paymentPaid, type FinanceKind, type Payment, type Workspace } from './model'

export const periods = ['This month','Last month','Last 3 months','Last 6 months','This year','All time','Custom date range'] as const
export type Period = typeof periods[number]
export type DateRange = {start:string;end:string}
export const isCharge = (kind?:string) => kind === 'Monthly retainer' || kind === 'One-time project' || kind === 'Additional charge'
export const isReceipt = (kind?:string) => kind === 'Payment' || kind === 'Partial payment' || kind === 'Advance payment'
export const isCash = (kind?:FinanceKind) => isReceipt(kind) || kind === 'Refund' || kind === 'Expense'
const cents = (amount:number)=>Math.round(amount*100)
export const amount = (minor:number)=>minor/100
export const transactionCurrency = (record:Payment,workspace:Workspace)=>record.currency || workspace.profile.currency
const compareId = (a:string,b:string) => a===b?0:a<b?-1:1

export function dateRange(period:Period, today:Date, custom:DateRange):DateRange {
  const year=today.getFullYear(), month=today.getMonth()
  const day=(m:number,d:number)=>dateKey(new Date(year,m,d))
  switch(period){
    case 'Custom date range': return custom
    case 'All time': return {start:'',end:''}
    case 'Last month': return {start:day(month-1,1),end:day(month,0)}
    case 'Last 3 months': return {start:day(month-2,1),end:day(month+1,0)}
    case 'Last 6 months': return {start:day(month-5,1),end:day(month+1,0)}
    case 'This year': return {start:day(0,1),end:day(12,0)}
    default: return {start:day(month,1),end:day(month+1,0)}
  }
}
export const inRange = (date:string,range:DateRange) => !!date && (!range.start||date>=range.start)&&(!range.end||date<=range.end)

export function checkFinanceRecord(row:Payment, records:Payment[]) {
  if (!row.kind) return
  if (row.kind!=='Expense' && !row.clientId) throw Error('Choose a client for this transaction.')
  if (!Number.isSafeInteger(cents(row.amount)) || cents(row.amount)<=0) throw Error('Enter an amount greater than zero.')
  if(row.kind!=='Monthly retainer')return
  if(!row.billingMonth)throw Error('Choose the monthly retainer billing month.')
  const duplicate=records.some(other=>other.id!==row.id && other.clientId===row.clientId && other.type==='Income'
    && (other.kind==='Monthly retainer' || (!other.kind && /retainer|monthly package/i.test(other.title)))
    && (other.billingMonth || other.date.slice(0,7))===row.billingMonth)
  if(duplicate)throw Error('This client already has a monthly retainer for that billing month.')
}

type Entry = {date:string;due:string;id:string;description:string;reference:string;invoice:string;kind:FinanceKind|'Legacy invoice'|'Legacy payment';debit:number;credit:number;status:string;billingMonth:string;method:string;serviceName?:string;target?:string}
export type LedgerRow = Entry & {balance:number;overdue:boolean}
type Bucket = {remaining:number;due:string;invoice:string;id:string}
export type Ledger = {currency:string;opening:number;closing:number;charges:number;additional:number;payments:number;partial:number;discounts:number;adjustments:number;refunds:number;outstanding:number;overdue:number;upcoming:number;advance:number;nextDue:string;rows:LedgerRow[]}
export type Statement = {client:Workspace['clients'][number];money:Ledger[];packageCurrency:string}

function entries(payment:Payment):Entry[] {
  const {id,title,date}=payment
  const base={date,due:'',id,description:title,reference:payment.reference || '',invoice:payment.invoice||'',status:payment.status,billingMonth:payment.billingMonth||'',method:payment.method||'',serviceName:payment.serviceName,debit:0,credit:0}
  const value=cents(payment.amount)
  if(!payment.kind){
    const debit:Entry={...base,kind:'Legacy invoice',due:paymentDue(payment),debit:value}
    return paymentPaid(payment)?[debit,{...base,id:id+':payment',date:paymentPaid(payment),kind:'Legacy payment',credit:value,target:id}]:[debit]
  }
  const kind=payment.kind
  if(isCash(kind)&&payment.status!=='Paid')return [{...base,kind}]
  if(isReceipt(kind)||kind==='Refund')base.date=paymentPaid(payment)||date
  if(isCharge(kind)||kind==='Opening balance')return [{...base,kind,due:payment.dueDate||'',debit:value}]
  if(kind==='Refund'||kind==='Debit adjustment')return [{...base,kind,debit:value}]
  return [{...base,kind,credit:value}]
}

export function ledgerFor(payments:Payment[],currency:string,range:DateRange,today:string):Ledger {
  const events=payments.filter(row=>row.type==='Income'&&row.kind!=='Expense').flatMap(entries)
    .filter(row=>!range.end||row.date<=range.end)
    .sort((a,b)=>a.date.localeCompare(b.date)||Number(b.debit>0)-Number(a.debit>0)||compareId(a.id,b.id))
  const asOf=range.end&&range.end<today?range.end:today
  const buckets:Bucket[]=[]
  let balance=0, opening=0, carriedCredit=0, charges=0, additional=0, received=0, partial=0, discounts=0, adjustments=0, refunds=0
  const rows:LedgerRow[]=[]
  for(const event of events){
    const {debit,credit,kind}=event
    balance+=debit-credit
    if(debit){
      const applied=Math.min(carriedCredit,debit)
      carriedCredit-=applied
      buckets.push({remaining:debit-applied,due:event.due,invoice:event.invoice.toLowerCase(),id:event.id})
    }
    if(credit){
      let left=credit
      const invoice=event.invoice.toLowerCase()
      const preferred=(row:Bucket)=>event.target?row.id===event.target:!!invoice&&row.invoice===invoice
      const ordered=event.target||invoice?[...buckets.filter(preferred),...buckets.filter(row=>!preferred(row))]:buckets
      for(const bucket of ordered){
        const applied=Math.min(bucket.remaining,left)
        bucket.remaining-=applied
        left-=applied
        if(!left)break
      }
      carriedCredit+=left
    }
    if(range.start&&event.date<range.start){
      opening=balance
      continue
    }
    if(kind==='Legacy invoice'||isCharge(kind))charges+=debit
    if(kind==='Additional charge')additional+=debit
    if(kind==='Legacy payment'||isReceipt(kind))received+=credit
    if(kind==='Partial payment')partial+=credit
    if(kind==='Discount')discounts+=credit
    if(kind==='Debit adjustment'||kind==='Credit adjustment'||kind==='Opening balance'||kind==='Opening credit')adjustments+=debit-credit
    if(kind==='Refund')refunds+=debit
    rows.push({...event,balance,overdue:false})
  }
  const due=buckets.filter(row=>row.remaining>0&&row.due)
  const overdue=due.filter(row=>row.due<asOf).reduce((n,row)=>n+row.remaining,0)
  const upcoming=due.filter(row=>row.due>=asOf).reduce((n,row)=>n+row.remaining,0)
  const settled=new Map(buckets.map(row=>[row.id,row]))
  for(const row of rows){
    const bucket=settled.get(row.id)
    if(bucket&&row.kind!=='Refund'){
      row.overdue=bucket.remaining>0&&!!bucket.due&&bucket.due<asOf
      row.status=bucket.remaining===0?'Paid':bucket.remaining<row.debit?'Partially paid':row.overdue?'Overdue':'Outstanding'
    }
  }
  return {currency,opening,closing:balance,charges,additional,payments:received,partial,discounts,adjustments,refunds,outstanding:Math.max(balance,0),overdue,upcoming,advance:Math.max(-balance,0),nextDue:due.map(row=>row.due).filter(date=>date>=asOf).sort()[0]||'',rows}
}

export function clientStatements(workspace:Workspace,range:DateRange,today:string,clientId=''):Statement[] {
  return workspace.clients.filter(client=>!clientId||client.id===clientId).map(client=>{
    const records=workspace.payments.filter(row=>row.clientId===client.id&&row.type==='Income')
    const packageCurrency=client.currency||workspace.profile.currency
    const currencies=[...new Set([packageCurrency,...records.map(row=>transactionCurrency(row,workspace))])].sort()
    return {client,packageCurrency,money:currencies.map(currency=>ledgerFor(records.filter(row=>transactionCurrency(row,workspace)===currency),currency,range,today))}
  })
}

export function cashSummary(workspace:Workspace,range:DateRange){
  const totals=new Map<string,{income:number;expenses:number;refunds:number}>()
  for(const row of workspace.payments){
    const date=paymentPaid(row)
    if(!inRange(date,range)|| (row.type==='Income'&&row.kind&&!isReceipt(row.kind)&&row.kind!=='Refund'))continue
    const currency=transactionCurrency(row,workspace)
    const total=totals.get(currency)||{income:0,expenses:0,refunds:0}
    if(row.type==='Expense')total.expenses+=cents(row.amount)
    else if(row.kind==='Refund')total.refunds+=cents(row.amount)
    else total.income+=cents(row.amount)
    totals.set(currency,total)
  }
  return totals
}
export const rangeLabel = (range:DateRange) => range.start||range.end
  ? [range.start?fromKey(range.start).toLocaleDateString('en-GB'):'Beginning',range.end?fromKey(range.end).toLocaleDateString('en-GB'):'Present'].join(' – ')
  : 'All time'
