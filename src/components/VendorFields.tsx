import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { Select } from './ui'
import { checkCategory, put, type UpdateVendors, type Vendor, type VendorCategory } from '../data/vendors'
import { serviceNameKey } from '../data/services'

export const vendorLabel = (vendor:Vendor) => vendor.name+(vendor.business?' · '+vendor.business:'')

export function VendorPicker({vendors,value,onChange}: {vendors:Vendor[];value:string;onChange(id:string):void}) {
  const [open,setOpen]=useState(false)
  const [query,setQuery]=useState('')
  const selected=vendors.find(row=>row.id===value)
  const id=useId()
  const matches=vendors.filter(row=>!row.archived&&serviceNameKey(vendorLabel(row)).includes(serviceNameKey(query)))
  const choose=(id:string)=>{onChange(id);setOpen(false)}
  return <div className="service-category-select">
    <label htmlFor={id}>Vendor / Designer</label>
    <div className="service-category-input">
      <input id={id} role="combobox" aria-expanded={open} aria-controls={open?id+'-options':undefined} autoComplete="off"
        value={open?query:selected?vendorLabel(selected)+(selected.archived?' (Archived)':''):''} placeholder="Search vendors (optional)"
        onClick={()=>{if(!open)setQuery('');setOpen(true)}} onFocus={()=>{setQuery('');setOpen(true)}} onBlur={()=>setOpen(false)}
        onChange={e=>{setQuery(e.target.value);setOpen(true)}} onKeyDown={e=>{
          if(e.key==='Escape'&&open){e.preventDefault();setOpen(false)}
          if(e.key==='Enter'&&open){e.preventDefault();if(matches[0])choose(matches[0].id)}
        }}/>
      <ChevronDown size={16} aria-hidden/>
      {open&&<div id={id+'-options'} role="listbox" aria-label="Vendors" className="service-category-options">
        <div role="option" aria-selected={!value} className="service-category-option" onMouseDown={e=>e.preventDefault()} onClick={()=>choose('')}>No vendor</div>
        {matches.map(row=><div key={row.id} role="option" aria-selected={value===row.id} className="service-category-option" onMouseDown={e=>e.preventDefault()} onClick={()=>choose(row.id)}>{vendorLabel(row)}</div>)}
        {!matches.length&&<div className="service-category-empty">No matching vendors</div>}
      </div>}
    </div>
  </div>
}

function ProfessionPicker({categories,value,onChange,update}: {categories:VendorCategory[];value:string[];onChange(ids:string[]):void;update:UpdateVendors}) {
  const [open,setOpen]=useState(false)
  const [query,setQuery]=useState('')
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const root=useRef<HTMLDivElement>(null)
  const id=useId()
  useEffect(()=>{
    if(!open)return
    const close=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)}
    document.addEventListener('pointerdown',close)
    return ()=>document.removeEventListener('pointerdown',close)
  },[open])
  const matches=categories.filter(row=>!row.archived&&serviceNameKey(row.name).includes(serviceNameKey(query)))
  const toggle=(id:string)=>onChange(value.includes(id)?value.filter(key=>key!==id):[...value,id])
  async function create(){
    const item={id:crypto.randomUUID(),name:query.trim(),archived:false}
    setSaving(true);setError('')
    try{await update(data=>{checkCategory(item,data.categories);return {...data,categories:put(data.categories,item)}});onChange([...value,item.id]);setQuery('')}
    catch(e){setError(e instanceof Error?e.message:'Could not create the category.')}
    finally{setSaving(false)}
  }
  return <div className="service-category-select" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();setOpen(false)}}}>
    <label htmlFor={id}>Vendor Category / Profession</label>
    <div className="vendor-chip-field" onClick={()=>setOpen(true)}>
      {value.map(key=><button key={key} type="button" className="vendor-chip" aria-label={'Remove '+(categories.find(row=>row.id===key)?.name||'category')} onClick={e=>{e.stopPropagation();toggle(key)}}>{categories.find(row=>row.id===key)?.name||'Previous category'}<X size={14}/></button>)}
      <input id={id} autoComplete="off" placeholder={value.length?'Search':'Select professions'} value={open?query:''} onFocus={()=>setOpen(true)} onChange={e=>{setOpen(true);setQuery(e.target.value)}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(matches[0])toggle(matches[0].id)}}}/>
      <button type="button" className="icon-button" aria-label={open?'Close professions':'Open professions'} aria-expanded={open} onClick={e=>{e.stopPropagation();setOpen(!open)}}><ChevronDown size={16}/></button>
    </div>
    {open&&<div className="vendor-professions panel">
      <div className="vendor-profession-list" aria-label="Vendor professions">
        {matches.map(row=><label className="service-category-option" key={row.id}><input type="checkbox" checked={value.includes(row.id)} onChange={()=>toggle(row.id)}/><span>{row.name}</span></label>)}
        {!matches.length&&<p className="service-category-empty">No matching categories</p>}
      </div>
      <div className="button-group vendor-actions">
        {query.trim()&&<button type="button" className="secondary small" disabled={saving} onClick={()=>void create()}>Create “{query.trim()}”</button>}
        <button type="button" className="secondary small" onClick={()=>{setOpen(false);setQuery('')}}>Done</button>
      </div>
      {error&&<p className="form-error" role="alert">{error}</p>}
    </div>}
  </div>
}

const fields=[['name','Vendor name'],['business','Business name'],['phone','Phone / WhatsApp'],['email','Email'],['bank','Bank details'],['upi','UPI ID'],['terms','Payment terms'],['notes','Notes']] as const
export function VendorFields({initial,categories,update,save,cancel}: {initial?:Vendor;categories:VendorCategory[];update:UpdateVendors;save(vendor:Vendor):Promise<void>;cancel():void}) {
  const [vendor,setVendor]=useState<Vendor>(()=>initial??{id:crypto.randomUUID(),name:'',business:'',phone:'',email:'',bank:'',upi:'',terms:'',notes:'',categories:[],archived:false})
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  async function submit(){
    if(!vendor.name.trim()||!vendor.phone.trim()){setError('Enter a vendor name and phone number.');return}
    if(vendor.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vendor.email)){setError('Enter a valid email address.');return}
    setSaving(true);setError('')
    try{await save({...vendor,name:vendor.name.trim()})}
    catch(e){setError(e instanceof Error?e.message:'Could not save the vendor.')}
    finally{setSaving(false)}
  }
  return <div onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault()}}>
    <div className="form-grid">
      {fields.map(([key,label])=><label key={key} className={key==='bank'||key==='notes'?'full':''}>{label}
        {key==='notes'||key==='bank'?<textarea rows={2} value={vendor[key]} onChange={e=>setVendor({...vendor,[key]:e.target.value})}/>:<input type={key==='email'?'email':key==='phone'?'tel':'text'} value={vendor[key]} onChange={e=>setVendor({...vendor,[key]:e.target.value})}/>}</label>)}
      <ProfessionPicker categories={categories} value={vendor.categories} onChange={ids=>setVendor(prev=>({...prev,categories:ids}))} update={update}/>
      <label>Status<Select label="Vendor status" value={vendor.archived?'Archived':'Active'} options={['Active','Archived']} onChange={status=>setVendor({...vendor,archived:status==='Archived'})}/></label>
    </div>
    {error&&<p role="alert" className="form-error">{error}</p>}
    <div className="modal-footer"><button type="button" className="secondary" onClick={cancel}>Cancel</button><button type="button" className="primary" disabled={saving} onClick={()=>void submit()}>Save vendor</button></div>
  </div>
}
