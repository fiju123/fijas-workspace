import { useRef, useState, type FormEvent } from 'react'
import { Download, Upload } from 'lucide-react'
import { Modal, PageHead, Select } from '../components/ui'
import type { Profile, Workspace } from '../data/model'
import type { Collection } from '../components/RecordForm'
import { downloadWorkspaceFile, workspaceCsv } from '../data/export'
import { parseWorkspace } from '../data/repository'
import { currencies } from '../data/seed'

export function Settings({data, saveProfile, replace, clearSample}: {data:Workspace; saveProfile(profile:Partial<Profile>):Promise<void>; replace(data:Workspace):Promise<void>; clearSample():Promise<void>}) {
  const [profile,setProfile] = useState(data.profile)
  const baseline=useRef(data.profile)
  const [error,setError] = useState('')
  const [pending,setPending] = useState<Workspace | 'clear' | null>(null)
  const [working,setWorking] = useState(false)
  const [csvCollection,setCsvCollection] = useState<Collection>('tasks')
  const exportOptions = [{value:'tasks',label:'Tasks'},{value:'clients',label:'Clients'},{value:'content',label:'Content'},{value:'campaigns',label:'Campaigns'},{value:'payments',label:'Transactions'},{value:'notes',label:'Notes'}]
  const file = useRef<HTMLInputElement>(null)
  const update = (key:keyof Profile,value:string)=>setProfile(prev=>({...prev,[key]:value}))
  async function run(action:()=>Promise<void>) {
    setError('')
    setWorking(true)
    try { await action(); setPending(null) } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save workspace.') } finally { setWorking(false) }
  }
  function submit(e:FormEvent) {
    e.preventDefault()
    if (!profile.name.trim()) {setError('Enter a display name.');return}
    const draft={...profile,name:profile.name.trim(),email:profile.email.trim()}
    const changes=Object.fromEntries(Object.entries(draft).filter(([key,value])=>baseline.current[key as keyof Profile]!==value))
    void run(async()=>{await saveProfile(changes);baseline.current=draft;setProfile(draft)})
  }
  async function upload(selected?:File) {
    if (!selected) return
    setError('')
    try { setPending(parseWorkspace(await selected.text())) } catch(e) {setError(e instanceof SyntaxError ? 'Choose a valid JSON backup.' : e instanceof Error ? e.message : 'Unable to read backup.')}
    if (file.current) file.current.value=''
  }
  return <><PageHead title="Settings" description="Update your profile, appearance, and workspace data."/>
    <div className="settings-grid">
      <section className="panel settings-card"><h2>Profile and appearance</h2><form onSubmit={submit}><div className="form-grid">
        <label><span>Display name</span><input required value={profile.name} onChange={e=>update('name',e.target.value)}/></label>
        <label><span>Email</span><input type="email" value={profile.email} onChange={e=>update('email',e.target.value)}/></label>
        <label><span>Currency</span><Select label="Currency" value={profile.currency} options={currencies.includes(data.profile.currency)?currencies:[...currencies,data.profile.currency]} onChange={v=>update('currency',v)}/></label>
        <label><span>Appearance</span><Select label="Appearance" value={profile.theme} options={[{value:'light',label:'Light'},{value:'dark',label:'Dark'}]} onChange={v=>update('theme',v)}/></label>
      </div><p className="muted settings-hint">Changing currency updates the display symbol. Amounts stay as entered.</p><button className="primary" disabled={working}>Save profile</button></form></section>
      <section className="panel settings-card"><h2>Workspace backup</h2><p className="muted">Export all workspace records and settings as JSON. Import a backup to restore it on this browser.</p>
        <div className="button-group"><button className="secondary" onClick={()=>downloadWorkspaceFile(JSON.stringify(data,null,2),'json')}><Download size={17}/>Export JSON backup</button><button className="secondary" onClick={()=>file.current?.click()}><Upload size={17}/>Restore JSON backup</button><input hidden ref={file} type="file" accept=".json,application/json" onChange={e=>void upload(e.target.files?.[0])}/></div>
        <div className="button-group"><Select label="CSV data type" value={csvCollection} options={exportOptions} onChange={value=>setCsvCollection(value as Collection)}/><button className="secondary" onClick={()=>downloadWorkspaceFile(workspaceCsv(data,csvCollection),'csv',csvCollection)}><Download size={17}/>Export CSV</button></div>
        {data.sample && <div className="sample-settings"><h3>Sample data</h3><p className="muted">Remove demo records to start with your own workspace data.</p><button className="secondary danger" onClick={()=>{setError('');setPending('clear')}}>Remove sample data</button></div>}
      </section>
    </div>
    {error && !pending && <p className="form-error" role="alert">{error}</p>}
    {pending && <Modal title={pending==='clear'?'Remove sample data?':'Restore workspace backup?'} onClose={()=>{if(!working)setPending(null)}}><p className="modal-copy">{pending==='clear'?'Only identified, unedited sample records are eligible for removal. Your records, their linked clients, and your settings will be kept.':'This replaces all records and settings in this browser with the contents of the backup.'}</p>{error&&<p className="form-error" role="alert">{error}</p>}<div className="modal-footer"><button className="secondary" disabled={working} onClick={()=>setPending(null)}>Cancel</button><button className="primary" disabled={working} onClick={()=>void run(()=>pending==='clear'?clearSample():replace(pending))}>{pending==='clear'?'Remove sample data':'Restore backup'}</button></div></Modal>}
  </>
}
