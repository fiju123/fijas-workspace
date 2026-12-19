import { useRef, useState } from 'react'
import { Database, Download, Upload } from 'lucide-react'
import { Modal } from '../components/ui'
import { downloadWorkspaceFile } from '../data/export'
import { mergeCloudImport, migrationCandidates, prepareCloudImport } from '../data/migration'
import { parseWorkspace, readLegacyWorkspace } from '../data/repository'
import type { Workspace } from '../data/model'

export function CloudMigration({workspace,email,onImport}: {
  workspace:Workspace; email:string; onImport(data:Workspace,preferences:boolean):Promise<void>
}) {
  const [local] = useState(()=>{
    try {return readLegacyWorkspace() || ''} catch {return ''}
  })
  const [source,setSource] = useState<Workspace|null>(null)
  const [selected,setSelected] = useState<string[]>([])
  const [preferences,setPreferences] = useState(false)
  const [error,setError] = useState('')
  const [working,setWorking] = useState(false)
  const file=useRef<HTMLInputElement>(null)
  const preview=source ? prepareCloudImport(source,selected) : null
  const counts=preview ? mergeCloudImport(workspace,preview.data) : null

  function inspect(json:string) {
    setError('')
    try {setSource(parseWorkspace(json));setSelected([]);setPreferences(false)}
    catch {setError('This file could not be read as a Fijas Workspace backup. The source copy is still available.')}
  }

  async function importRecords() {
    if(!preview)return
    setWorking(true);setError('')
    try {await onImport(preview.data,preferences);setSource(null)}
    catch(err){setError(err instanceof Error ? err.message : 'Could not import the selected records.')}
    finally {setWorking(false)}
  }

  return <section className="panel settings-card module-section">
    <div className="cloud-status"><div><h2><Database size={16} className="inline"/> Cloud data migration</h2><p className="muted">{email}</p></div></div>
    <p className="muted">Review older browser data or a JSON backup before merging it into this account. Existing cloud records with matching IDs keep their current values.</p>
    <div className="button-group">
      {local && <><button className="secondary" onClick={()=>inspect(local)}>Review browser data</button><button className="secondary" onClick={()=>downloadWorkspaceFile(local,'json')}><Download size={16}/>Download original browser backup</button></>}
      <button className="secondary" onClick={()=>file.current?.click()}><Upload size={16}/>Review a JSON backup</button>
      <input hidden type="file" accept=".json,application/json" ref={file} onChange={async e=>{const input=e.currentTarget;const picked=input.files?.[0];if(picked){try{inspect(await picked.text())}catch{setError('Could not read that file.')}input.value=''}}}/>
    </div>
    {error && !source && <p role="alert" className="form-error">{error}</p>}
    {source && preview && counts && <Modal title="Review cloud import" onClose={()=>{if(!working)setSource(null)}}>
      <p className="modal-copy">{counts.added} new records, {counts.existing} already in this account, {preview.excluded} sample or unselected records kept in the original copy.</p>
      {migrationCandidates(source).length>0 && <>
        <p className="muted module-section">Review records with older sample IDs. Select only records you want to treat as real data.</p>
        <div className="migration-list">{migrationCandidates(source).map(row=><label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={e=>setSelected(e.target.checked?[...selected,row.id]:selected.filter(id=>id!==row.id))}/>{row.name} ({row.collection})</label>)}</div>
      </>}
      <label className="migration-list"><span><input type="checkbox" checked={preferences} onChange={e=>setPreferences(e.target.checked)}/> Also import profile preferences</span></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <div className="modal-footer"><button className="secondary" disabled={working} onClick={()=>setSource(null)}>Cancel</button><button className="primary" disabled={working||(!counts.added&&!preferences)} onClick={()=>void importRecords()}>Merge into cloud</button></div>
    </Modal>}
  </section>
}
