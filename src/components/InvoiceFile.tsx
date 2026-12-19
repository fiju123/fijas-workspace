import { useState } from 'react'
import { supabaseConfig } from '../data/supabase'
import type { InvoiceAttachment } from '../data/vendors'
import { downloadBlob } from '../data/statements'

const types = {pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'} as const
const bucket = () => supabaseConfig.client?.storage.from('fijas-vendor-invoices')

async function upload(file:File):Promise<InvoiceAttachment> {
  const extension=file.name.split('.').pop()?.toLowerCase() as keyof typeof types
  const type=types[extension]
  if(!type||file.type&&file.type!==type||!file.size||file.size>5*1024*1024)throw Error('Choose a PDF, JPG, JPEG, or PNG file up to 5 MB.')
  const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer())
  const prefix=type==='application/pdf'?[37,80,68,70,45]:type==='image/png'?[137,80,78,71,13,10,26,10]:[255,216,255]
  if(!prefix.every((byte,index)=>bytes[index]===byte))throw Error('The file content does not match the selected file type.')
  const client=supabaseConfig.client
  const user=client&&(await client.auth.getUser()).data.user
  if(!user)throw Error('Sign in to upload invoices to private storage.')
  const path=user.id+'/'+crypto.randomUUID()+'.'+extension
  const result=await bucket()!.upload(path,file,{upsert:false,contentType:type})
  if(result.error)throw Error('Could not upload to private invoice storage. Check that the storage migration is applied.')
  return {path,name:file.name,type,size:file.size}
}

export function InvoiceFile({value,onChange,onBusy}: {value?:InvoiceAttachment;onChange?(value?:InvoiceAttachment):void;onBusy?(value:boolean):void}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function run(action:()=>Promise<void>){
    setBusy(true);onBusy?.(true);setError('')
    try{await action()}catch(e){setError(e instanceof Error?e.message:'Unable to access the attachment.')}
    finally{setBusy(false);onBusy?.(false)}
  }
  async function get(){
    const result=await bucket()?.download(value!.path)
    if(!result?.data)throw Error('Unable to access this private attachment.')
    return new Blob([result.data],{type:value!.type})
  }
  return <div className="vendor-file">
    {onChange&&<label>Invoice attachment (PDF, JPG or PNG, up to 5 MB)<input type="file" accept=".pdf,.jpg,.jpeg,.png" disabled={busy||!supabaseConfig.client} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void run(async()=>onChange(await upload(file)))}}/></label>}
    {value&&<div className="button-group"><span>{value.name}</span>
      <button type="button" className="secondary small" disabled={busy} onClick={()=>{const preview=window.open('about:blank','_blank');if(!preview){setError('Allow pop-ups to preview the attachment.');return}preview.opener=null;void run(async()=>{try{const url=URL.createObjectURL(await get());preview.location.href=url;setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(e){preview.close();throw e}})}}>Preview</button>
      <button type="button" className="secondary small" disabled={busy} onClick={()=>void run(async()=>downloadBlob(await get(),value.name))}>Download</button>
      {onChange&&<button type="button" className="secondary small" disabled={busy} onClick={()=>onChange(undefined)}>Remove</button>}
    </div>}
    {error&&<p role="alert" className="form-error">{error}</p>}
  </div>
}
