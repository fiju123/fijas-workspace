import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { adStatuses, contentStatuses, contentTypes, dateKey, financeCurrencies, financeKinds, fromKey, noteTypes, paymentDue, paymentPaid, paymentMethods, paymentStatuses, platforms, priorities, repetitions, statuses, type FinanceKind, type Payment, type Service, type Task, type TaskStep, type Workspace } from '../data/model'
import { isCash, isCharge } from '../data/finance'
import { serviceAmount, serviceCatalog } from '../data/services'
import { ServiceCategorySelect } from './ServiceCategorySelect'
import { VendorFields, VendorPicker } from './VendorFields'
import { InvoiceFile } from './InvoiceFile'
import { put, vendorData, workStatuses, type Currency, type UpdateVendors, type VendorWork } from '../data/vendors'
import { ServiceFields, type SaveService } from './Services'
import { Modal, Select } from './ui'

export type Collection = 'tasks' | 'clients' | 'content' | 'campaigns' | 'payments' | 'notes'
export type RecordItem = Workspace[Collection][number]
export const singular = {tasks:'task', clients:'client', content:'content item', campaigns:'campaign', payments:'transaction', notes:'note'}
type Field = {key:string; label:string; type?:string; options?: readonly string[]; required?:boolean; full?:boolean; default?:string}
const field = (key:string, label:string, config:Partial<Field> = {}): Field => ({key, label, ...config})
const title = field('title','Title',{required:true,full:true})
const client = field('clientId','Client',{type:'client'})
const date = (key:string,label:string,required = true) => field(key,label,{type:'date',required})
const number = (key:string,label:string,type = 'number') => field(key,label,{type,required:true,default:'0'})
const choice = (key:string,label:string,options:readonly string[],initial = options[0]) => field(key,label,{options,default:initial})
const long = (key:string,label:string,required = false) => field(key,label,{type:'textarea',full:true,required})
const fields: Record<Collection, Field[]> = {
  tasks:[title,client,choice('priority','Priority',priorities,'Medium'),date('start','Start date',false),date('due','Deadline'),choice('status','Status',statuses),choice('repeat','Repeat',repetitions),field('reminder','Remind me at',{type:'datetime-local'}),long('description','Description'),long('notes','Notes')],
  clients:[field('name','Company name',{required:true,full:true}),field('logo','Logo URL',{type:'url',full:true}),field('contact','Contact name'),field('email','Email',{type:'email'}),field('phone','Phone',{type:'tel'}),number('package','Monthly package amount'),choice('currency','Package currency',financeCurrencies),long('services','Services provided')],
  content:[title,client,date('date','Publish date'),choice('platform','Platform',platforms),choice('type','Content type',contentTypes),choice('status','Status',contentStatuses),long('notes','Notes')],
  campaigns:[field('title','Campaign name',{required:true,full:true}),field('clientId','Client',{type:'client',required:true}),choice('platform','Platform',platforms),choice('status','Status',adStatuses),number('budget','Budget'),number('spend','Spend'),number('impressions','Impressions','count'),number('clicks','Clicks','count'),number('leads','Leads','count'),number('revenue','Attributed revenue')],
  payments:[field('title','Description',{required:true,full:true}),client,choice('kind','Transaction type',financeKinds,'Payment'),date('date','Transaction date'),field('billingMonth','Billing month',{type:'month'}),date('dueDate','Payment due date',false),number('amount','Amount'),choice('currency','Currency',financeCurrencies),choice('method','Payment method',['',...paymentMethods]),field('reference','Transaction reference'),field('invoice','Invoice number'),choice('status','Payment status',paymentStatuses),date('paidAt','Paid on',false),long('notes','Notes')],
  notes:[title,client,choice('type','Type',noteTypes),date('date','Date'),long('body','Note',true)]
}
export function RecordForm({collection, record, defaults, workspace, onSave, onSaveService, onUpdateVendors, onClose}: {collection:Collection; record?:RecordItem; defaults?:Record<string,string>; workspace:Workspace; onSave(record:RecordItem):Promise<void>; onSaveService:SaveService; onUpdateVendors:UpdateVendors; onClose():void}) {
  const original = record as Record<string,string|number> | undefined
  const payment = collection==='payments' && record ? record as Payment : undefined
  const currency = String(original?.currency ?? defaults?.currency ?? workspace.profile.currency)
  const schema = fields[collection].map(f=>{
    if(f.key==='currency')return {...f,default:currency,options:[...new Set([...financeCurrencies,currency])]}
    if(f.key==='kind'&&payment&&!payment.kind&&payment.type==='Income')return {...f,options:['Legacy entry',...financeKinds]}
    return f
  })
  const originalTask = collection === 'tasks' ? record as Task | undefined : undefined
  const [subtasks,setSubtasks] = useState(originalTask?.subtasks || [])
  const [checklist,setChecklist] = useState(originalTask?.checklist || [])
  const [values,setValues] = useState(() => {
    const existing = payment ? {...original,kind:payment.kind||(payment.type==='Expense'?'Expense':'Legacy entry'),dueDate:paymentDue(payment),paidAt:paymentPaid(payment)} : original
    return Object.fromEntries(schema.map(f => [f.key, String((existing as Record<string,string|number> | undefined)?.[f.key] ?? defaults?.[f.key] ?? (f.key==='kind'&&defaults?.type==='Expense'?'Expense':undefined) ?? (f.key==='status'&&collection==='payments'&&!payment?'Paid':undefined) ?? f.default ?? (f.type === 'date' && f.required ? dateKey() : ''))]))
  })
  const [error,setError] = useState('')
  const [saving,setSaving] = useState(false)
  const [serviceLink,setServiceLink]=useState({id:payment?.serviceId||'',name:payment?.serviceName||''})
  const [quantity,setQuantity]=useState(String(payment?.quantity??1))
  const [unitRate,setUnitRate]=useState(payment?.unitRate===undefined?'':String(payment.unitRate))
  const [creatingService,setCreatingService]=useState(false)
  const [vendorId,setVendorId]=useState(payment?.vendorId||originalTask?.vendorWork?.vendorId||'')
  const [creatingVendor,setCreatingVendor]=useState(false)
  const [attachment,setAttachment]=useState(payment?.attachment)
  const [uploading,setUploading]=useState(false)
  const [work,setWork]=useState<Omit<VendorWork,'vendorId'>>(()=>originalTask?.vendorWork??{serviceId:'',assigned:dateKey(),description:'',cost:0,currency:financeCurrencies.find(code=>code===workspace.profile.currency)||'INR',status:'Pending'})
  const vendors=vendorData(workspace)
  const linkedInvoice=originalTask&&vendors.invoices.find(row=>row.lines.some(line=>line.taskId===originalTask.id))
  const catalog=collection==='payments'?serviceCatalog(workspace.profile):[]
  const categorized=collection==='payments'&&(isCharge(values.kind)||values.kind==='Expense'||values.kind==='Legacy entry'||!!serviceLink.id)
  const computed=unitRate===''?null:calculate(quantity,unitRate)
  const set = (key:string,value:string) => setValues(prev => ({...prev,[key]:value}))
  function selectService(service?:Service){
    setServiceLink(service?{id:service.id,name:service.name}:{id:'',name:''})
    if(previousAmount()!==null)set('amount',String(previousAmount()))
    if(service&&(!payment||service.rate!==undefined))set('currency',service.currency)
    if(service?.rate!==undefined){
      setQuantity('1');setUnitRate(String(service.rate))
    } else {setUnitRate('');setQuantity('1')}
  }
  const previousAmount=()=>computed?.value??null
  async function submit(e:FormEvent) {
    e.preventDefault()
    setError('')
    if (schema.some(f => f.required && !values[f.key]?.trim() && !(f.key === 'clientId' && original?.clientId === ''))) { setError('Complete the required fields.'); return }
    if (collection === 'tasks' && values.start && values.due < values.start) { setError('The deadline must be on or after the start date.'); return }
    if (collection === 'tasks' && [...subtasks,...checklist].some(step=>!step.title.trim())) { setError('Name each subtask and checklist item or remove the empty rows.'); return }
    const item = Object.fromEntries(schema.map(f => [f.key, f.type === 'number' || f.type === 'count' ? Number(values[f.key]) : values[f.key].trim()]))
    let details = {}
    if (collection === 'tasks') {
      item.completedAt = item.status === 'Completed' ? original?.completedAt || dateKey() : ''
      const clean = (steps:TaskStep[])=>steps.map(step=>({...step,title:step.title.trim()}))
      details = {
        repeatDay: item.repeat === 'Monthly' ? (originalTask?.repeat === 'Monthly' && originalTask.due === item.due ? originalTask.repeatDay : undefined) || fromKey(values.due).getDate() : undefined,
        reminderDismissed: Boolean(originalTask?.reminder === item.reminder && originalTask?.reminderDismissed),
        subtasks:clean(subtasks),checklist:clean(checklist),
        ...(vendorId?{vendorWork:{...work,vendorId}}:{}),
      }
      if(vendorId&&(!work.assigned||!Number.isFinite(work.cost)||work.cost<0)){setError('Enter an assigned date and a valid outsourcing cost.');return}
    }
    if (collection === 'payments') {
      if(computed?.error){setError(computed.error);return}
      if(computed?.value!==undefined){item.amount=computed.value;details={...details,quantity:Number(quantity),unitRate:Number(unitRate)}}
      if(serviceLink.id)details={...details,serviceId:serviceLink.id,serviceName:serviceLink.name}
      item.type=item.kind==='Expense'?'Expense':'Income'
      if(item.type==='Expense')details={...details,...(vendorId?{vendorId}:{}),...(attachment?{attachment}:{})}
      if(item.kind==='Legacy entry')delete item.kind
      if(item.kind && !isCash(item.kind as FinanceKind))item.status='Pending'
      item.paidAt = item.status === 'Paid' ? item.paidAt || (original?.status === 'Pending' ? dateKey() : item.date) : ''
    }
    setSaving(true)
    try { await onSave({...item,...details,id:record?.id || crypto.randomUUID()} as RecordItem) } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save.'); setSaving(false) }
  }
  return <Modal title={(record ? 'Edit ' : 'New ') + singular[collection]} onClose={onClose}><form onSubmit={submit}>
    {categorized&&<fieldset className="service-picker"><legend>Service category</legend>
      <div className="form-grid">
        <ServiceCategorySelect catalog={catalog} value={serviceLink.id} savedName={serviceLink.name} onChange={selectService}/>
        <label><span>Quantity</span><input type="number" min="0.001" max="999999" step="0.001" value={quantity} onChange={e=>{setQuantity(e.target.value);if(unitRate===''&&Number.isFinite(Number(values.amount)))setUnitRate(values.amount)}}/></label>
        <label><span>Unit rate (optional)</span><input type="number" min="0" max="999999999" step="0.01" value={unitRate} onChange={e=>{if(e.target.value===''&&computed?.value!==undefined)set('amount',String(computed.value));setUnitRate(e.target.value)}}/></label>
      </div>
      {computed?.error&&<p className="form-error" role="status">{computed.error}</p>}
      {creatingService?<div className="service-quick panel"><h3>New service category</h3><ServiceFields currency={financeCurrencies.find(code=>code===values.currency)||'INR'} onClose={()=>setCreatingService(false)} onSave={async item=>{const saved=await onSaveService(item);selectService(saved);setCreatingService(false)}}/></div>:<button type="button" className="secondary small" onClick={()=>setCreatingService(true)}><Plus size={15}/> Create service category</button>}
    </fieldset>}
    {(collection==='tasks'||collection==='payments'&&values.kind==='Expense')&&<fieldset className="service-picker">
      <legend>{collection==='tasks'?'Outsourced work':'Vendor expense'}</legend>
      <div className="form-grid">
        {linkedInvoice?<p className="full">Vendor invoice {linkedInvoice.number} · vendor assignment is linked to this invoice.</p>:<VendorPicker vendors={vendors.vendors} value={vendorId} onChange={setVendorId}/>}
        {collection==='tasks'&&vendorId&&<>
          <label className="full">Outsourced service category<Select label="Outsourced service category" value={work.serviceId} options={[{value:'',label:'No service category'},...serviceCatalog(workspace.profile).filter(row=>!row.archived||row.id===work.serviceId).map(row=>({value:row.id,label:row.name}))]} onChange={serviceId=>setWork({...work,serviceId})}/></label>
          <label className="full">Outsourced work description<textarea rows={2} value={work.description} onChange={e=>setWork({...work,description:e.target.value})}/></label>
          <label>Assigned date<input type="date" required value={work.assigned} onChange={e=>setWork({...work,assigned:e.target.value})}/></label>
          <label>Agreed outsourcing cost<input type="number" min="0" step=".01" value={work.cost} onChange={e=>setWork({...work,cost:e.target.valueAsNumber||0})}/></label>
          <label>Outsourcing currency<Select label="Outsourcing currency" value={work.currency} options={financeCurrencies} onChange={currency=>setWork({...work,currency:currency as Currency})}/></label>
          <label>Outsourced work status<Select label="Outsourced work status" value={work.status} options={workStatuses} onChange={status=>setWork({...work,status:status as VendorWork['status']})}/></label>
        </>}
      </div>
      {!linkedInvoice&&(creatingVendor?<div className="service-quick panel"><h3>New vendor</h3><VendorFields categories={vendors.categories} update={onUpdateVendors} cancel={()=>setCreatingVendor(false)} save={async item=>{
        if(item.archived)throw Error('Create an active vendor to select it here.')
        await onUpdateVendors(data=>({...data,vendors:put(data.vendors,item)}));setVendorId(item.id);setCreatingVendor(false)
      }}/></div>:<button className="secondary small" type="button" onClick={()=>setCreatingVendor(true)}><Plus size={15}/> Create vendor</button>)}
      {collection==='payments'&&<InvoiceFile value={attachment} onChange={setAttachment} onBusy={setUploading}/>}
    </fieldset>}
    <div className="form-grid">{schema.filter(f=>{
      const hasPaymentStatus=values.kind==='Legacy entry'||isCash(values.kind as FinanceKind)
      return f.key==='paidAt'?hasPaymentStatus&&values.status==='Paid':f.key==='status'&&collection==='payments'?hasPaymentStatus:true
    }).map(f => <label key={f.key} className={f.full ? 'full' : ''}><span>{f.label}{f.required && ' *'}</span>
      {f.type === 'textarea' ? <textarea required={f.required} rows={3} value={values[f.key]} onChange={e=>set(f.key,e.target.value)}/>
      : f.options || f.type === 'client' ? <Select label={f.label} value={values[f.key]} options={f.options ?? [{value:'',label:'Select client'}, ...workspace.clients.map(c=>({value:c.id,label:c.name}))]} onChange={v=>set(f.key,v)}/>
      : <input autoFocus={f === schema[0]} required={f.required} type={f.type === 'count' ? 'number' : f.type ?? 'text'} min={f.type === 'number' || f.type === 'count' ? 0 : undefined} step={f.type === 'number' ? '0.01' : f.type === 'count' ? '1' : undefined} value={f.key==='amount'&&computed?.value!==undefined?computed.value:values[f.key]} readOnly={f.key==='amount'&&!!computed} onChange={e=>set(f.key,e.target.value)}/>}
    </label>)}</div>
    {collection === 'tasks' && <><TaskSteps heading="Subtasks" itemName="subtask" steps={subtasks} onChange={setSubtasks}/><TaskSteps heading="Checklist" itemName="checklist item" steps={checklist} onChange={setChecklist}/></>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className="modal-footer"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={saving||uploading}>{saving ? 'Saving…' : 'Save ' + singular[collection]}</button></div>
  </form></Modal>
}

function calculate(quantity:string,rate:string): {value?:number;error?:string}{
  try{return {value:serviceAmount(Number(quantity),Number(rate))}}
  catch(e){return {error:e instanceof Error?e.message:'Invalid service quantity or rate.'}}
}

function TaskSteps({heading,itemName,steps,onChange}: {heading:string; itemName:string; steps:TaskStep[]; onChange(steps:TaskStep[]):void}) {
  const update = (id:string,change:Partial<TaskStep>)=>onChange(steps.map(step=>step.id===id ? {...step,...change} : step))
  return <fieldset className="task-steps">
    <legend>{heading}</legend>
    {steps.map((step,i)=><div className="task-step" key={step.id}>
      <input type="checkbox" aria-label={'Complete '+itemName+' '+(i+1)} checked={step.done} onChange={e=>update(step.id,{done:e.target.checked})}/>
      <input type="text" aria-label={itemName+' '+(i+1)} placeholder={itemName} value={step.title} onChange={e=>update(step.id,{title:e.target.value})}/>
      <button type="button" className="icon-button danger" aria-label={'Remove '+itemName+' '+(i+1)} onClick={()=>onChange(steps.filter(row=>row.id!==step.id))}><Trash2 size={15}/></button>
    </div>)}
    <button type="button" className="secondary small" onClick={()=>onChange([...steps,{id:crypto.randomUUID(),title:'',done:false}])}><Plus size={14}/>Add {itemName}</button>
  </fieldset>
}
