import { useState } from 'react'
import { Modal, Select } from './ui'
import { dateKey, financeCurrencies, money, paymentMethods, type Workspace } from '../data/model'
import { serviceCatalog } from '../data/services'
import { addVendorPayment, checkInvoice, invoiceTotal, lineTotal, paidTotal, put, vendorData, type Currency, type UpdateVendors, type VendorInvoice, type VendorLine } from '../data/vendors'
import { VendorPicker } from './VendorFields'
import { InvoiceFile } from './InvoiceFile'

const blankLine=():VendorLine=>({id:crypto.randomUUID(),clientId:'',description:'',serviceId:'',serviceName:'',quantity:1,rate:0})
export function VendorInvoiceForm({workspace,existing,vendorId,update,close}: {workspace:Workspace;existing?:VendorInvoice;vendorId:string;update:UpdateVendors;close():void}) {
  const today=dateKey()
  const [draft,setDraft]=useState<VendorInvoice>(()=>existing??{id:crypto.randomUUID(),vendorId,clientId:'',number:'',date:today,month:today.slice(0,7),due:today,currency:financeCurrencies.find(code=>code===workspace.profile.currency)||'INR',lines:[blankLine()],discount:0,notes:'',payments:[]})
  const [busy,setBusy]=useState(false)
  const [uploading,setUploading]=useState(false)
  const [error,setError]=useState('')
  const catalog=serviceCatalog(workspace.profile)
  const clients=[{value:'',label:'No client'},...workspace.clients.map(row=>({value:row.id,label:row.name}))]
  const set=<K extends keyof VendorInvoice,>(key:K,value:VendorInvoice[K])=>setDraft(prev=>({...prev,[key]:value}))
  const setLine=(id:string,change:Partial<VendorLine>)=>setDraft(prev=>({...prev,lines:prev.lines.map(row=>row.id===id?{...row,...change}:row)}))
  const tasks=workspace.tasks.filter(row=>row.vendorWork?.vendorId===draft.vendorId&&row.vendorWork?.status==='Completed')
  function linked(line:VendorLine,id:string) {
    const task=tasks.find(row=>row.id===id)
    if(!task?.vendorWork){setLine(line.id,{taskId:undefined});return}
    if(task.vendorWork.currency!==draft.currency){setError('Choose the currency agreed for this work before linking it.');return}
    if(!window.confirm('Link this completed work to the vendor invoice?'))return
    const service=catalog.find(row=>row.id===task.vendorWork?.serviceId)
    setLine(line.id,{taskId:id,description:task.vendorWork.description||task.title,clientId:task.clientId,serviceId:service?.id||'',serviceName:service?.name||'',quantity:1,rate:task.vendorWork.cost})
  }
  const format=(calculate:()=>number)=>{try{return money(calculate()/100,draft.currency)}catch{return '—'}}
  async function save(){
    setBusy(true);setError('')
    try{
      await update((data,latest)=>{
        const current=data.invoices.find(row=>row.id===draft.id)
        if(existing&&current!==undefined&&JSON.stringify(current)!==JSON.stringify(existing))throw Error('This invoice was changed elsewhere. Reopen it to review the latest values.')
        const item={...draft,number:draft.number.trim(),payments:current?.payments??[]}
        checkInvoice(item,data,latest)
        return {...data,invoices:put(data.invoices,item)}
      });close()
    }catch(e){setError(e instanceof Error?e.message:'Unable to save invoice.')}
    finally{setBusy(false)}
  }
  return <Modal title={existing?'Edit vendor invoice':'New vendor invoice'} onClose={close}>
    <form onSubmit={e=>{e.preventDefault();void save()}}>
      <div className="form-grid">
        <VendorPicker vendors={vendorData(workspace).vendors} value={draft.vendorId} onChange={id=>set('vendorId',id)}/>
        <label>Related client<Select label="Related client" value={draft.clientId} options={clients} onChange={id=>set('clientId',id)}/></label>
        <label>Invoice number<input required value={draft.number} onChange={e=>set('number',e.target.value)}/></label>
        <label>Invoice date<input required type="date" value={draft.date} onChange={e=>set('date',e.target.value)}/></label>
        <label>Billing month<input required type="month" value={draft.month} onChange={e=>set('month',e.target.value)}/></label>
        <label>Payment due date<input required type="date" min={draft.date} value={draft.due} onChange={e=>set('due',e.target.value)}/></label>
        <label>Currency<Select label="Invoice currency" value={draft.currency} options={financeCurrencies} onChange={value=>set('currency',value as Currency)}/></label>
      </div>
      {draft.lines.map((line,index)=><fieldset className="service-picker vendor-line" key={line.id}><legend>Line {index+1}</legend>
        <div className="form-grid">
          <label className="full">Work description<input required value={line.description} onChange={e=>setLine(line.id,{description:e.target.value})}/></label>
          <label>Line client<Select label="Line client" value={line.clientId} options={[{value:'',label:'Use invoice client'},...clients.slice(1)]} onChange={id=>setLine(line.id,{clientId:id})}/></label>
          <label>Service category<Select label="Line service category" value={line.serviceId} options={[{value:'',label:'No service'},...catalog.filter(row=>!row.archived||row.id===line.serviceId).map(row=>({value:row.id,label:row.id===line.serviceId?line.serviceName||row.name:row.name}))]} onChange={id=>setLine(line.id,{serviceId:id,serviceName:catalog.find(row=>row.id===id)?.name||''})}/></label>
          <label>Quantity<input required type="number" min=".001" step=".001" value={line.quantity} onChange={e=>setLine(line.id,{quantity:e.target.valueAsNumber||0})}/></label>
          <label>Unit rate<input required type="number" min="0" step=".01" value={line.rate} onChange={e=>setLine(line.id,{rate:e.target.valueAsNumber||0})}/></label>
          <label className="full">Link completed work<Select label="Link completed work" value={line.taskId||''} options={[{value:'',label:'No linked work'},...tasks.map(row=>({value:row.id,label:row.title})),...(line.taskId&&!tasks.some(row=>row.id===line.taskId)?[{value:line.taskId,label:'Previously linked work'}]:[])]} onChange={id=>linked(line,id)}/></label>
        </div>
        <div className="vendor-actions button-group"><strong>{format(()=>lineTotal(line))}</strong><button type="button" className="secondary small" disabled={draft.lines.length===1} onClick={()=>set('lines',draft.lines.filter(row=>row.id!==line.id))}>Remove line</button></div>
      </fieldset>)}
      <button type="button" className="secondary small" onClick={()=>set('lines',[...draft.lines,blankLine()])}>Add line item</button>
      <div className="form-grid vendor-line">
        <label>Discount<input type="number" min="0" step=".01" value={draft.discount} onChange={e=>set('discount',e.target.valueAsNumber||0)}/></label>
        <div><strong>Grand total</strong><p>{format(()=>invoiceTotal(draft))}</p></div>
        <label className="full">Notes<textarea rows={2} value={draft.notes} onChange={e=>set('notes',e.target.value)}/></label>
      </div>
      <InvoiceFile value={draft.attachment} onChange={value=>set('attachment',value)} onBusy={setUploading}/>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-footer"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={busy||uploading}>Save invoice</button></div>
    </form>
  </Modal>
}

export function VendorPaymentForm({invoice,update,close}: {invoice:VendorInvoice;update:UpdateVendors;close():void}) {
  const [payment,set]=useState(()=>({id:crypto.randomUUID(),date:dateKey(),amount:(invoiceTotal(invoice)-paidTotal(invoice))/100,method:paymentMethods[0] as string,reference:''}))
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  return <Modal title="Record vendor payment" onClose={close}><form onSubmit={async e=>{
    e.preventDefault();setBusy(true);setError('')
    try{await update(data=>{
      const latest=data.invoices.find(row=>row.id===invoice.id)
      if(!latest)throw Error('Invoice is unavailable.')
      return {...data,invoices:put(data.invoices,addVendorPayment(latest,payment))}
    });close()}catch(e){setError(e instanceof Error?e.message:'Unable to record payment.')}finally{setBusy(false)}
  }}>
    <p>{invoice.number} · {money((invoiceTotal(invoice)-paidTotal(invoice))/100,invoice.currency)} remaining</p>
    <div className="form-grid">
      <label>Payment date<input required type="date" min={invoice.date} max={dateKey()} value={payment.date} onChange={e=>set({...payment,date:e.target.value})}/></label>
      <label>Amount<input required type="number" min=".01" step=".01" value={payment.amount} onChange={e=>set({...payment,amount:e.target.valueAsNumber||0})}/></label>
      <label>Payment method<Select label="Payment method" value={payment.method} options={paymentMethods} onChange={method=>set({...payment,method})}/></label>
      <label>Transaction reference<input value={payment.reference} onChange={e=>set({...payment,reference:e.target.value})}/></label>
    </div>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="modal-footer"><button type="button" className="secondary" onClick={close}>Cancel</button><button className="primary" disabled={busy}>Record payment</button></div>
  </form></Modal>
}
