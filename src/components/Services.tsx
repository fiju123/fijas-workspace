import {useState} from 'react'
import {Archive, Plus, RotateCcw, Search} from 'lucide-react'
import {Badge,Empty,Modal,Select,Table} from './ui'
import {financeCurrencies,money,type Service,type Workspace} from '../data/model'
import {serviceCatalog,serviceNameKey} from '../data/services'

export type SaveService=(service:Service,before?:Service)=>Promise<Service>

export function ServiceFields({currency,service,onSave,onClose}:{
  currency:Service['currency'];service?:Service;onSave(item:Service):Promise<void>;onClose():void
}){
  const [name,setName]=useState(service?.name||'')
  const [description,setDescription]=useState(service?.description||'')
  const [rate,setRate]=useState(service?.rate===undefined?'':String(service.rate))
  const [code,setCode]=useState(service?.currency||currency)
  const [error,setError]=useState('')
  const [working,setWorking]=useState(false)
  async function submit(){
    setError('')
    if(rate.trim()&&!/^\d+(?:\.\d{1,2})?$/.test(rate.trim())){
      setError('Enter a default rate with up to two decimal places.')
      return
    }
    setWorking(true)
    try{await onSave({id:service?.id||crypto.randomUUID(),name,description,currency:code,archived:service?.archived||false,...(rate.trim()?{rate:Number(rate)}:{})})}
    catch(e){setError(e instanceof Error?e.message:'Unable to save the service.')}
    finally{setWorking(false)}
  }
  return <div onKeyDown={event=>{
    if(event.key==='Enter'&&event.target instanceof HTMLInputElement){event.preventDefault();if(!working)void submit()}
  }}>
    <div className="form-grid service-fields">
      <label className="full"><span>Service name</span><input autoFocus maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label className="full"><span>Service description</span><textarea rows={2} value={description} maxLength={1000} onChange={e=>setDescription(e.target.value)}/></label>
      <label><span>Default rate (optional)</span><input inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)}/></label>
      <label><span>Default currency</span><Select label="Default currency" value={code} options={financeCurrencies} onChange={value=>setCode(value as Service['currency'])}/></label>
    </div>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="modal-footer"><button type="button" className="secondary" onClick={onClose} disabled={working}>Cancel</button><button type="button" className="primary" onClick={()=>void submit()} disabled={working}>{working?'Saving…':'Save service'}</button></div>
  </div>
}

export function Services({data,onSave}: {data:Workspace;onSave:SaveService}){
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('Active')
  const [editor,setEditor]=useState<Service|'new'|null>(null)
  const [pending,setPending]=useState<Service|null>(null)
  const [working,setWorking]=useState(false)
  const [error,setError]=useState('')
  const catalog=serviceCatalog(data.profile)
  const rows=catalog.filter(row=>(filter==='All services'||row.archived===(filter==='Archived'))&&serviceNameKey(row.name+' '+row.description).includes(serviceNameKey(query))).sort((a,b)=>a.name.localeCompare(b.name))
  const currency=financeCurrencies.find(code=>code===data.profile.currency)||'INR'
  async function toggle(){
    if(!pending)return
    setWorking(true);setError('')
    try{await onSave({...pending,archived:!pending.archived},pending);setPending(null)}
    catch(e){setError(e instanceof Error?e.message:'Could not update the service.')}
    finally{setWorking(false)}
  }
  return <>
    <div className="section-head finance-section-head"><div><h2>Service categories</h2><p>Manage the categories and default rates used on transactions.</p></div><button type="button" className="primary" onClick={()=>setEditor('new')}><Plus size={16}/> Add service</button></div>
    <div className="toolbar"><label className="search-field"><Search size={16}/><input aria-label="Search services" placeholder="Search services" value={query} onChange={e=>setQuery(e.target.value)}/></label><Select label="Service status" value={filter} options={['Active','Archived','All services']} onChange={setFilter}/></div>
    <section className="panel">{rows.length?<Table headers={['Service','Default rate','Currency','Status','']}>{rows.map(row=><tr key={row.id}>
      <td><button className="name-button" type="button" onClick={()=>setEditor(row)}>{row.name}</button>{row.description&&<small className="ledger-description service-description">{row.description}</small>}</td>
      <td>{row.rate===undefined?'—':money(row.rate,row.currency)}</td><td>{row.currency}</td><td><Badge>{row.archived?'Archived':'Active'}</Badge></td>
      <td><div className="button-group service-row-actions"><button type="button" className="secondary small" onClick={()=>setEditor(row)} aria-label={'Edit '+row.name}>Edit</button><button type="button" className="secondary small" onClick={()=>{setError('');setPending(row)}} aria-label={(row.archived?'Restore ':'Archive ')+row.name}>{row.archived?<RotateCcw size={14}/>:<Archive size={14}/>} {row.archived?'Restore':'Archive'}</button></div></td>
    </tr>)}</Table>:<Empty message="No services match this view."/>}</section>
    {editor&&<Modal title={editor==='new'?'Add service':'Edit service'} onClose={()=>setEditor(null)}><ServiceFields currency={currency} service={editor==='new'?undefined:editor} onClose={()=>setEditor(null)} onSave={async item=>{await onSave(item,editor==='new'?undefined:editor);setEditor(null)}}/></Modal>}
    {pending&&<Modal title={(pending.archived?'Restore ':'Archive ')+pending.name+'?'} onClose={()=>{if(!working)setPending(null)}}><p className="modal-copy">{pending.archived?'This service will be available for new transactions.':'Existing transactions will keep the service name and billing amount.'}</p>{error&&<p className="form-error" role="alert">{error}</p>}<div className="modal-footer"><button type="button" className="secondary" disabled={working} onClick={()=>setPending(null)}>Cancel</button><button type="button" className="primary" disabled={working} onClick={()=>void toggle()}>{pending.archived?'Restore service':'Archive service'}</button></div></Modal>}
  </>
}
