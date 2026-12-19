import {useState} from 'react'
import {Download, Printer} from 'lucide-react'
import {Badge, ClientLabel, Empty, PageHead, RowActions, Select, Table} from '../components/ui'
import {amount, cashSummary, clientStatements, dateRange, inRange, isCash, ledgerFor, periods, rangeLabel, transactionCurrency, type Ledger, type Period} from '../data/finance'
import {dateKey, money, paymentDue, paymentPaid, type Payment, type Workspace} from '../data/model'
import {downloadBlob, printStatement, statementCsv, statementName, statementPdf, statementWorkbook} from '../data/statements'
import {Services,type SaveService} from '../components/Services'
import {serviceCatalog} from '../data/services'
import {Vendors} from './Vendors'
import type {UpdateVendors} from '../data/vendors'

type Props={data:Workspace;add(defaults?:Record<string,string>):void;edit(record:Payment):void;remove(record:Payment):void;onPaid(record:Payment):void;initialFilter:string;clientScope?:string;onSaveService?:SaveService;onUpdateVendors?:UpdateVendors}
const format=(minor:number,currency:string)=>money(amount(minor),currency)
const transactionFilters=['All transactions','Income','Expense','Paid','Pending','Pending income','Overdue']
function Metrics({values,currency}: {values:[string,number][];currency:string}) {
  return <div className="summary-grid finance-summary">{values.map(([label,value])=><div className="panel summary-card" key={label}><span>{label}</span><strong>{format(value,currency)}</strong></div>)}</div>
}

export function Finance({data,add,edit,remove,onPaid,initialFilter,clientScope,onSaveService,onUpdateVendors}:Props){
  const [tab,setTab]=useState('Overview')
  const [serviceFilter,setServiceFilter]=useState('')
  const [clientId,setClient]=useState(clientScope||'')
  const [period,setPeriod]=useState<Period>(['Pending income','All dates'].includes(initialFilter)?'All time':'This month')
  const [custom,setCustom]=useState({start:'',end:''})
  const [filter,setFilter]=useState(transactionFilters.includes(initialFilter)?initialFilter:'All transactions')
  const [exportError,setExportError]=useState('')
  const [exporting,setExporting]=useState(false)
  const now=new Date()
  const today=dateKey(now)
  const range=dateRange(period,now,custom)
  const invalid=period==='Custom date range'&&(!range.start||!range.end||range.end<range.start)
  const client=data.clients.find(row=>row.id===clientId)
  const scoped={...data,payments:data.payments.filter(row=>!clientId||row.clientId===clientId)}
  const statements=invalid?[]:clientStatements(scoped,range,today,clientId)
  const ledgers=statements.flatMap(statement=>statement.money)
  const unassigned=scoped.payments.filter(row=>row.type==='Income'&&!data.clients.some(c=>c.id===row.clientId))
  if(!invalid&&!clientId){
    for(const currency of new Set(unassigned.map(row=>transactionCurrency(row,data))))ledgers.push(ledgerFor(unassigned.filter(row=>transactionCurrency(row,data)===currency),currency,range,today))
  }
  const cash=invalid?new Map<string,{income:number;expenses:number;refunds:number}>():cashSummary(scoped,range)
  const currencies=[...new Set([data.profile.currency,...ledgers.map(row=>row.currency),...cash.keys()])].sort()
  const ledgerCharges=new Map(ledgers.flatMap(ledger=>ledger.rows.filter(row=>row.debit>0).map(row=>[row.id,row] as const)))
  const catalog=new Map(serviceCatalog(data.profile).map(row=>[row.id,row.name+(row.archived?' (Archived)':'')]))
  for(const row of scoped.payments)if(row.serviceId&&!catalog.has(row.serviceId))catalog.set(row.serviceId,row.serviceName||'Previous service')
  const rows=invalid?[]:scoped.payments.filter(row=>{
    if(serviceFilter&&row.serviceId!==serviceFilter)return false
    const status=ledgerCharges.get(row.id)?.status||row.status
    const pending=['Pending','Outstanding','Overdue','Partially paid'].includes(status)
    const dated=inRange(row.date,range)||inRange(paymentPaid(row),range)||(pending&&inRange(paymentDue(row),range))
    return dated&&(filter==='All transactions'||row.type===filter||filter===status||(filter==='Overdue'&&ledgerCharges.get(row.id)?.overdue)||(filter==='Pending'&&pending)||(filter==='Pending income'&&row.type==='Income'&&pending))
  }).sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title))
  const canExport=!invalid&&statements.length>0
  async function exportStatement(kind:'pdf'|'xlsx'|'csv'|'print'){
    if(!canExport)return
    setExporting(true)
    setExportError('')
    try{
      if(kind==='pdf'){const pdf=await statementPdf(statements,range);pdf.save(statementName(statements,'pdf'))}
      if(kind==='xlsx'){
        downloadBlob(await statementWorkbook(statements,range),statementName(statements,'xlsx'))
      }
      if(kind==='csv')downloadBlob(new Blob([statementCsv(statements,range)],{type:'text/csv;charset=utf-8'}),statementName(statements,'csv'))
      if(kind==='print')printStatement(statements,range)
    }catch(err){setExportError(err instanceof Error?err.message:'Could not export the statement.')}
    finally{setExporting(false)}
  }

  return <>
    <PageHead title={clientScope?'Client finances':'Finance'} description="Manage client billing, payments, and financial statements." action="Add transaction" onAction={()=>add(client?{clientId:client.id,currency:client.currency||data.profile.currency}:undefined)}/>
    {onSaveService&&<div className="toggle finance-tabs" aria-label="Finance view">{['Overview','Services',...(onUpdateVendors?['Vendors']:[])].map(view=><button type="button" key={view} aria-pressed={view===tab} onClick={()=>setTab(view)}>{view}</button>)}</div>}
    {tab==='Vendors'&&onUpdateVendors?<Vendors workspace={data} update={onUpdateVendors}/>:tab==='Services'&&onSaveService?<Services data={data} onSave={onSaveService}/>:<>
    <div className="toolbar finance-toolbar">
      {!clientScope&&<Select label="Finance client" value={clientId} options={[{value:'',label:'All clients'},...data.clients.map(row=>({value:row.id,label:row.name}))]} onChange={id=>{setClient(id);setFilter('All transactions')}}/>}
      <Select label="Finance period" value={period} options={periods} onChange={value=>setPeriod(value as Period)}/>
      {period==='Custom date range'&&<div className="button-group finance-dates">
        <label className="month-filter"><span>From</span><input type="date" value={custom.start} onChange={e=>setCustom({...custom,start:e.target.value})}/></label>
        <label className="month-filter"><span>Through</span><input type="date" min={custom.start||undefined} value={custom.end} onChange={e=>setCustom({...custom,end:e.target.value})}/></label>
      </div>}
    </div>
    {invalid?<p className="form-error" role="alert">Choose a valid start and end date.</p>:<>
      {client&&<div className="panel finance-statement-info"><div><h2>{client.name}</h2><p>{[client.contact,client.email,client.phone].filter(Boolean).join(' · ')}</p></div><div><small>Monthly package</small><strong>{money(client.package,client.currency||data.profile.currency)}</strong></div></div>}
      {currencies.map(currency=>{
        const totals=ledgers.filter(row=>row.currency===currency)
        if(client&&!totals.length&&!cash.has(currency))return null
        const sum=(key:'opening'|'closing'|'charges'|'additional'|'payments'|'partial'|'discounts'|'adjustments'|'outstanding'|'overdue'|'upcoming'|'advance')=>totals.reduce((n,row)=>n+row[key],0)
        const flow=cash.get(currency)||{income:0,expenses:0,refunds:0}
        const nextDue=totals.map(row=>row.nextDue).filter(Boolean).sort()[0]
        return <section className="finance-currency" key={currency} aria-label={currency+' totals'}>
          <div className="finance-currency-heading"><h2>{currency}</h2><small>{rangeLabel(range)}</small></div>
          <Metrics currency={currency} values={[
            ...(client?[['Opening balance',sum('opening')],['Invoices and charges',sum('charges')],['Additional charges',sum('additional')],['Payments received',sum('payments')],['Partial payments',sum('partial')],['Discounts',sum('discounts')],['Net adjustments',sum('adjustments')],['Closing balance',sum('closing')],['Advance credit',sum('advance')]] as [string,number][]:[
              [period==='This month'?'Monthly billing':'Billing in period',sum('charges')],['Payments received',flow.income],['Income after refunds',flow.income-flow.refunds],['Expenses',flow.expenses],['Net income',flow.income-flow.refunds-flow.expenses],
            ] as [string,number][]),
            ['Outstanding',sum('outstanding')],['Overdue',sum('overdue')],['Upcoming payments',sum('upcoming')],
          ]}/>
          {client&&<p className="finance-next">Next payment due <strong>{nextDue||'No upcoming due date'}</strong></p>}
        </section>
      })}
      {!client&&<section className="panel module-section"><div className="section-head"><div><h2>Client revenue breakdown</h2><p>Select a client to view their ledger.</p></div></div>
        {statements.length?<Table headers={['Client','Currency','Billing','Payments received','Refunds','Outstanding','Overdue']}>{statements.flatMap(statement=>statement.money.map(row=><tr key={statement.client.id+':'+row.currency}>
          <td><button className="name-button" onClick={()=>{setClient(statement.client.id);setFilter('All transactions')}}>{statement.client.name}</button></td><td>{row.currency}</td><td>{format(row.charges,row.currency)}</td><td>{format(row.payments,row.currency)}</td><td>{format(row.refunds,row.currency)}</td><td>{format(row.outstanding,row.currency)}</td><td>{format(row.overdue,row.currency)}</td>
        </tr>))}</Table>:<Empty message="Add a client to see the revenue breakdown."/>}
      </section>}
      <section className="panel module-section">
        <div className="section-head finance-section-head"><div><h2>{client?'Client ledger':'Consolidated client statements'}</h2><p>{rangeLabel(range)} · Client transactions only</p></div>
          <div className="button-group statement-actions">
            {(['pdf','xlsx','csv','print'] as const).map(kind=><button key={kind} className="secondary small" disabled={!canExport||exporting} onClick={()=>void exportStatement(kind)}>{kind==='print'?<Printer size={15}/>:<Download size={15}/>}{{pdf:'Download PDF',xlsx:'Download Excel',csv:'Download CSV',print:'Print statement'}[kind]}</button>)}
          </div>
        </div>
        {exportError&&<p className="form-error finance-message" role="alert">{exportError}</p>}
        {client&&statements.flatMap(statement=>statement.money.map(ledger=><LedgerTable key={ledger.currency} ledger={ledger}/>))}
      </section>
      <section className="panel module-section">
        <div className="section-head finance-section-head"><div><h2>Transaction history</h2><p>Manage records for the selected period.</p></div><div className="button-group finance-service-filters"><Select label="Transaction filter" value={filter} options={transactionFilters} onChange={setFilter}/><Select label="Transaction service filter" value={serviceFilter} options={[{value:'',label:'All service categories'},...[...catalog].sort((a,b)=>a[1].localeCompare(b[1])).map(([value,label])=>({value,label}))]} onChange={setServiceFilter}/></div></div>
        {rows.length?<Table headers={['Transaction','Client','Date','Billing month','Due date','Paid on','Reference / invoice','Type','Service category','Amount','Status','']}>{rows.map(row=>{
          const charge=ledgerCharges.get(row.id)
          const status=charge?.status||row.status
          return <tr key={row.id}><td><button className="name-button" onClick={()=>edit(row)}>{row.title}</button></td><td><ClientLabel client={data.clients.find(c=>c.id===row.clientId)}/></td><td>{row.date}</td><td>{row.billingMonth||'—'}</td><td className={charge?.overdue?'late':undefined}>{paymentDue(row)||'—'}</td><td>{paymentPaid(row)||'—'}</td><td>{[row.reference,row.invoice].filter(Boolean).join(' / ')||'—'}</td><td>{row.kind||row.type}</td><td>{row.serviceName||'—'}</td><td>{money(row.amount,transactionCurrency(row,data))}</td>
          <td><div className="payment-status"><Badge>{status}</Badge>{charge?.overdue&&status!=='Overdue'&&<Badge>Overdue</Badge>}{row.status==='Pending'&&(!row.kind||isCash(row.kind))&&<button className="secondary small" onClick={()=>onPaid(row)}>Mark paid</button>}</div></td><td><RowActions label={row.title} onEdit={()=>edit(row)} onDelete={()=>remove(row)}/></td></tr>
        })}</Table>:<Empty message="No transactions match this view."/>}
      </section>
    </>}</>}
  </>
}

function LedgerTable({ledger}: {ledger:Ledger}){
  const currency=ledger.currency
  return <div className="ledger-section"><h3>{currency} ledger</h3>
    <Table headers={['Date','Description','Reference','Debit','Credit','Running balance']}>
      <tr><td>—</td><td>Opening balance</td><td>—</td><td>—</td><td>—</td><td>{format(ledger.opening,currency)}</td></tr>
      {ledger.rows.map(row=><tr key={row.id}><td>{row.date}</td><td><strong>{row.description}</strong><small className="ledger-description">{[row.kind,row.status,row.serviceName].filter(Boolean).join(' · ')}</small></td><td>{[row.reference,row.invoice].filter(Boolean).join(' / ')||'—'}</td><td>{row.debit?format(row.debit,currency):'—'}</td><td>{row.credit?format(row.credit,currency):'—'}</td><td>{format(row.balance,currency)}</td></tr>)}
      <tr><td>—</td><td><strong>Closing balance</strong></td><td>—</td><td>—</td><td>—</td><td><strong>{format(ledger.closing,currency)}</strong></td></tr>
    </Table>
  </div>
}
