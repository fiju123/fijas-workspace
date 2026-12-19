import { useState } from 'react'
import { Badge, Modal, Select, Table } from '../components/ui'
import { VendorFields, vendorLabel } from '../components/VendorFields'
import { VendorInvoiceForm, VendorPaymentForm } from '../components/VendorInvoiceForm'
import { InvoiceFile } from '../components/InvoiceFile'
import { dateKey, financeCurrencies, money, type Workspace } from '../data/model'
import { serviceCatalog, serviceNameKey } from '../data/services'
import { checkCategory, invoiceStatus, invoiceTotal, paidTotal, put, vendorData, vendorStatuses, type UpdateVendors, type Vendor, type VendorCategory, type VendorInvoice } from '../data/vendors'
import { exportVendorReport, vendorBalances, vendorEvents } from '../data/vendorReports'

const reportTypes=['Vendor statement','Monthly vendor expenses','Vendor payment history','Outstanding vendor payments','Client-wise outsourcing expenses','Service-wise expenses']
const option=(value:string,label:string)=>({value,label})
const fmt=(value:number,currency:string)=>money(value/100,currency)
const message=(error:unknown)=>error instanceof Error?error.message:'Unable to complete the action.'

export function Vendors({workspace,update}: {workspace:Workspace;update:UpdateVendors}) {
  const data=vendorData(workspace)
  const today=dateKey()
  const [view,setView]=useState('Directory')
  const [query,setQuery]=useState('')
  const [visibility,setVisibility]=useState('Active')
  const [category,setCategory]=useState('')
  const [client,setClient]=useState('')
  const [currency,setCurrency]=useState('')
  const [status,setStatus]=useState('')
  const [month,setMonth]=useState(today.slice(0,7))
  const [period,setPeriod]=useState('Month')
  const [from,setFrom]=useState('')
  const [through,setThrough]=useState('')
  const [profile,setProfile]=useState('')
  const [report,setReport]=useState(reportTypes[0])
  const [editor,setEditor]=useState<{vendor?:Vendor}|null>(null)
  const [categoryEditor,setCategoryEditor]=useState<VendorCategory|null>(null)
  const [billEditor,setBillEditor]=useState<{invoice?:VendorInvoice}|null>(null)
  const [paymentEditor,setPaymentEditor]=useState<VendorInvoice|null>(null)
  const [error,setError]=useState('')
  const [exporting,setExporting]=useState(false)
  const selected=data.vendors.find(row=>row.id===profile)
  const start=period==='Month'&&month?month+'-01':period==='Custom range'?from:''
  const end=period==='Month'&&month?dateKey(new Date(Number(month.slice(0,4)),Number(month.slice(5)),0)):period==='Custom range'?through:''
  const invalid=period==='Custom range'&&(!start||!end||start>end)
  const inPeriod=(date:string)=>(!start||date>=start)&&(!end||date<=end)
  const vendorMatch=(row:Vendor)=>!category||row.categories.includes(category)
  const directory=data.vendors.filter(row=>vendorMatch(row)&&(visibility==='All'||row.archived===(visibility==='Archived'))&&serviceNameKey([vendorLabel(row),row.phone,row.email,...row.categories.map(id=>data.categories.find(item=>item.id===id)?.name||'')].join(' ')).includes(serviceNameKey(query)))
  const events=invalid?[]:vendorEvents(workspace).filter(row=>(!profile||row.vendorId===profile)&&(!client||row.clientId===client)&&(!currency||row.currency===currency)&&(!status||row.status===status)&&(!category||data.vendors.some(vendor=>vendor.id===row.vendorId&&vendorMatch(vendor))))
  const totals=vendorBalances(events,start,end)
  const invoices=data.invoices.filter(row=>(!profile||row.vendorId===profile)&&(!currency||row.currency===currency)&&(!status||invoiceStatus(row)===status)&&(!client||row.lines.some(line=>(line.clientId||row.clientId)===client))&&(!category||data.vendors.some(vendor=>vendor.id===row.vendorId&&vendorMatch(vendor)))&&!invalid&&(inPeriod(row.date)||row.payments.some(p=>inPeriod(p.date))||(!start||row.due>=start)&&(!end||row.due<=end)))
  const vendorName=(id:string)=>data.vendors.find(row=>row.id===id)?.name||'Previous vendor'
  const clientName=(id:string)=>workspace.clients.find(row=>row.id===id)?.name||'Unassigned'
  const rows=events.filter(row=>report==='Outstanding vendor payments'?(!end||row.date<=end):inPeriod(row.date)).filter(row=>report==='Vendor payment history'?row.source==='Payment':report===reportTypes[0]||report==='Outstanding vendor payments'||row.source!=='Payment')
  const headers=['Date','Vendor','Client','Service','Reference','Description','Currency','Expense','Paid','Status']
  let reportRows=rows.map(row=>[row.date,vendorName(row.vendorId),clientName(row.clientId),row.service,row.reference,row.description,row.currency,(row.charge/100).toFixed(2),(row.paid/100).toFixed(2),row.status])
  if(report==='Outstanding vendor payments'){
    const balances=new Map<string,{vendor:string;currency:string;balance:number;overdue:number}>()
    for(const row of rows){
      const key=row.vendorId+'/'+row.currency
      const balance=balances.get(key)??{vendor:vendorName(row.vendorId),currency:row.currency,balance:0,overdue:0}
      balance.balance+=row.charge-row.paid
      if(row.due<(end&&end<today?end:today))balance.overdue+=row.charge-row.paid
      balances.set(key,balance)
    }
    headers.splice(0,headers.length,'Vendor','Currency','Outstanding','Overdue')
    reportRows=[...balances.values()].filter(row=>row.balance>0).map(row=>[row.vendor,row.currency,(row.balance/100).toFixed(2),(row.overdue/100).toFixed(2)])
  }
  if(report===reportTypes[0]){
    for(const [code,total] of totals){
      reportRows.unshift([start||'All dates',selected?.name||'All vendors','','','','Opening balance',code,(total.opening/100).toFixed(2),'',''])
      reportRows.push([end||'Through latest',selected?.name||'All vendors','','','','Closing balance',code,(total.closing/100).toFixed(2),'',''])
    }
  }
  if(report==='Client-wise outsourcing expenses'||report==='Service-wise expenses'){
    const byClient=report==='Client-wise outsourcing expenses'
    const grouped=new Map<string,{name:string;currency:string;amount:number}>()
    for(const row of rows){
      const key=JSON.stringify([row.currency,byClient?row.clientId:row.service])
      const item=grouped.get(key)??{name:byClient?clientName(row.clientId):row.service||'No service category',currency:row.currency,amount:0}
      item.amount+=row.charge;grouped.set(key,item)
    }
    headers.splice(0,headers.length,byClient?'Client':'Service','Currency','Total expense')
    reportRows=[...grouped.values()].map(row=>[row.name,row.currency,(row.amount/100).toFixed(2)])
  }
  async function run(action:()=>Promise<void>){
    setError('')
    try{await action()}catch(e){setError(message(e))}
  }
  const categoryChoices=[option('','All categories'),...data.categories.map(row=>option(row.id,row.name+(row.archived?' (Archived)':'')))]
  const openVendor=(vendor:Vendor)=>{setProfile(vendor.id);setView('Profile')}
  const small=(label:string,action:()=>void)=><button type="button" className="secondary small" onClick={action}>{label}</button>
  return <section aria-label="Vendor management">
    <div className="toolbar vendor-toolbar">
      <div className="toggle">{['Directory','Invoices','Reports','Categories',...(selected?['Profile']:[])].map(tab=><button type="button" key={tab} aria-pressed={tab===view} onClick={()=>{setView(tab);if(tab==='Directory')setProfile('')}}>{tab}</button>)}</div>
      {small('Add vendor',()=>setEditor({}))}{small('New vendor invoice',()=>setBillEditor({}))}
    </div>
    <div className="toolbar vendor-toolbar">
      <Select label="Vendor category filter" value={category} options={categoryChoices} onChange={setCategory}/>
      <Select label="Vendor client filter" value={client} options={[option('','All clients'),...workspace.clients.map(row=>option(row.id,row.name))]} onChange={setClient}/>
      <Select label="Vendor currency filter" value={currency} options={[option('','All currencies'),...financeCurrencies.map(code=>option(code,code))]} onChange={setCurrency}/>
      <Select label="Vendor payment status filter" value={status} options={[option('','All payment statuses'),...vendorStatuses.map(item=>option(item,item))]} onChange={setStatus}/>
      <Select label="Vendor date range" value={period} options={['Month','Custom range','All time']} onChange={setPeriod}/>
      {period==='Month'&&<label className="month-filter">Month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>}
      {period==='Custom range'&&<><label className="month-filter">From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="month-filter">Through<input type="date" value={through} min={from} onChange={e=>setThrough(e.target.value)}/></label></>}
      {selected&&small('Clear vendor scope',()=>{setProfile('');if(view==='Profile')setView('Directory')})}
    </div>
    {invalid&&<p role="alert" className="form-error">Choose a valid date range.</p>}
    {error&&<p role="alert" className="form-error">{error}</p>}
    <div className="summary-grid finance-summary">
      <article className="panel summary-card"><span>Total vendors</span><strong>{data.vendors.filter(vendorMatch).length}</strong></article>
      <article className="panel summary-card"><span>Active vendors</span><strong>{data.vendors.filter(row=>!row.archived&&vendorMatch(row)).length}</strong></article>
    </div>
    {(totals.size?[...totals.keys()]:[currency||workspace.profile.currency]).map(code=>{
      const total=totals.get(code)
      return <div className="summary-grid finance-summary" key={code}>{[
        ['Total vendor expenses',total?.expenses],['Total payments made',total?.paid],['Pending vendor payments',total?.closing],['Overdue vendor payments',total?.overdue],
        ...(selected?[['Opening balance',total?.opening],['Total invoiced amount',total?.invoiced],['Closing balance',total?.closing]]:[]),
      ].map(([label,value])=><article className="panel summary-card" key={label}><span>{label} · {code}</span><strong>{fmt(Number(value??0),code)}</strong></article>)}</div>
    })}
    {view==='Directory'&&<div className="panel vendor-panel">
      <div className="toolbar vendor-toolbar"><input className="search-field" aria-label="Search vendors" placeholder="Search vendors" value={query} onChange={e=>setQuery(e.target.value)}/>
        <Select label="Vendor directory status" value={visibility} options={['Active','Archived','All']} onChange={setVisibility}/></div>
      <Table headers={['Vendor','Phone / WhatsApp','Professions','Status','Actions']}>
        {directory.map(row=><tr key={row.id}><td><button className="link-button" onClick={()=>openVendor(row)}>{vendorLabel(row)}</button></td><td>{row.phone}</td><td>{row.categories.map(id=>data.categories.find(item=>item.id===id)?.name||'Previous category').join(', ')}</td><td><Badge>{row.archived?'Archived':'Active'}</Badge></td>
          <td><div className="button-group">{small('Edit',()=>setEditor({vendor:row}))}{small(row.archived?'Restore':'Archive',()=>void run(()=>update(latest=>({...latest,vendors:latest.vendors.map(item=>item.id===row.id?{...item,archived:!row.archived}:item)}))))}</div></td></tr>)}
      </Table>{!directory.length&&<p>No vendors match these filters.</p>}
    </div>}
    {view==='Categories'&&<div className="panel vendor-panel">
      {small('Add vendor category',()=>setCategoryEditor({id:crypto.randomUUID(),name:'',archived:false}))}
      <Table headers={['Vendor category','Status','Actions']}>{data.categories.map(row=><tr key={row.id}><td>{row.name}</td><td><Badge>{row.archived?'Archived':'Active'}</Badge></td><td><div className="button-group">{small('Edit',()=>setCategoryEditor(row))}{small(row.archived?'Restore':'Archive',()=>void run(()=>update(latest=>({...latest,categories:latest.categories.map(item=>item.id===row.id?{...item,archived:!row.archived}:item)}))))}</div></td></tr>)}</Table>
    </div>}
    {view==='Profile'&&selected&&<div className="panel vendor-panel">
      <h2>{vendorLabel(selected)}</h2>
      <p>{[selected.phone,selected.email,selected.terms].filter(Boolean).join(' · ')}</p>
      <p>{selected.categories.map(id=>data.categories.find(row=>row.id===id)?.name).filter(Boolean).join(', ')}</p>
      {selected.upi&&<p>UPI {selected.upi}</p>}{selected.bank&&<p>{selected.bank}</p>}{selected.notes&&<p>{selected.notes}</p>}
      {small('Edit vendor',()=>setEditor({vendor:selected}))}
      <h3>Assigned works</h3>
      <Table headers={['Work','Client','Service','Assigned','Deadline','Agreed cost','Work status','Invoice','Payment status']}>
        {workspace.tasks.filter(row=>row.vendorWork?.vendorId===selected.id&&(!client||client===row.clientId)).map(row=>{
          const work=row.vendorWork!
          const invoice=data.invoices.find(item=>item.lines.some(line=>line.taskId===row.id))
          return <tr key={row.id}><td>{work.description||row.title}</td><td>{clientName(row.clientId)}</td><td>{serviceCatalog(workspace.profile).find(item=>item.id===work.serviceId)?.name||'—'}</td><td>{work.assigned}</td><td>{row.due}</td><td>{money(work.cost,work.currency)}</td><td>{work.status}</td><td>{invoice?.number||'—'}</td><td>{invoice?invoiceStatus(invoice):'Not invoiced'}</td></tr>
        })}
      </Table>
      <h3>Payment history</h3>
      <Table headers={['Date','Reference','Method','Amount']}>{invoices.flatMap(invoice=>invoice.payments.filter(row=>inPeriod(row.date)).map(row=><tr key={row.id}><td>{row.date}</td><td>{row.reference||invoice.number}</td><td>{row.method}</td><td>{money(row.amount,invoice.currency)}</td></tr>))}</Table>
    </div>}
    {(view==='Invoices'||view==='Profile')&&<div className="panel vendor-panel"><h3>Invoice history</h3>
      <Table headers={['Number','Vendor','Date','Due','Total','Paid','Outstanding','Status','Actions']}>
        {invoices.map(row=><tr key={row.id}><td>{row.number}</td><td>{vendorName(row.vendorId)}</td><td>{row.date}</td><td>{row.due}</td><td>{fmt(invoiceTotal(row),row.currency)}</td><td>{fmt(paidTotal(row),row.currency)}</td><td>{fmt(invoiceTotal(row)-paidTotal(row),row.currency)}</td><td><Badge>{invoiceStatus(row)}</Badge></td><td><div className="button-group">{small('Edit invoice',()=>setBillEditor({invoice:row}))}{invoiceTotal(row)>paidTotal(row)&&small('Record payment',()=>setPaymentEditor(row))}</div>{row.attachment&&<InvoiceFile value={row.attachment}/>}</td></tr>)}
      </Table>{!invoices.length&&<p>No invoices match these filters.</p>}
    </div>}
    {view==='Reports'&&<div className="panel vendor-panel">
      <div className="toolbar vendor-toolbar"><Select label="Vendor report type" value={report} options={reportTypes} onChange={setReport}/>
        <Select label="Report vendor" value={profile} options={[option('','All vendors'),...data.vendors.map(row=>option(row.id,row.name))]} onChange={setProfile}/>
        {['PDF','Excel','CSV','Print'].map(format=><button className="secondary small" type="button" key={format} disabled={invalid||exporting||!reportRows.length} onClick={()=>void run(async()=>{setExporting(true);try{await exportVendorReport(format,report+' · '+(start||'All dates')+(end?' to '+end:''),headers,reportRows)}finally{setExporting(false)}})}>{format}</button>)}
      </div>
      <Table headers={headers}>{reportRows.map((row,index)=><tr key={index}>{row.map((cell,i)=><td key={i}>{cell}</td>)}</tr>)}</Table>
      {!reportRows.length&&<p>No records match these filters.</p>}
    </div>}
    {editor&&<Modal title={editor.vendor?'Edit vendor':'Create vendor'} onClose={()=>setEditor(null)}><VendorFields initial={editor.vendor} categories={data.categories} update={update} cancel={()=>setEditor(null)} save={async item=>{
      await update(latest=>({...latest,vendors:put(latest.vendors,item)}));setEditor(null)
    }}/></Modal>}
    {categoryEditor&&<Modal title="Vendor category" onClose={()=>setCategoryEditor(null)}><form onSubmit={e=>{e.preventDefault();void run(async()=>{await update(latest=>{checkCategory(categoryEditor,latest.categories);return {...latest,categories:put(latest.categories,{...categoryEditor,name:categoryEditor.name.trim()})}});setCategoryEditor(null)})}}>
      <div className="form-grid"><label className="full">Category name<input required value={categoryEditor.name} onChange={e=>setCategoryEditor({...categoryEditor,name:e.target.value})}/></label></div>
      {error&&<p role="alert" className="form-error">{error}</p>}
      <div className="modal-footer"><button type="button" className="secondary" onClick={()=>setCategoryEditor(null)}>Cancel</button><button className="primary">Save category</button></div>
    </form></Modal>}
    {billEditor&&<VendorInvoiceForm workspace={workspace} existing={billEditor.invoice} vendorId={profile} update={update} close={()=>setBillEditor(null)}/>}
    {paymentEditor&&<VendorPaymentForm invoice={paymentEditor} update={update} close={()=>setPaymentEditor(null)}/>}
  </section>
}
