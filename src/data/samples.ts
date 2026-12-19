import { collections, type Workspace } from './model'

export function clearWorkspaceSamples(workspace: Workspace): Workspace {
  const samples = new Set(workspace.sampleRecords)
  const rows = {...workspace}
  const linkedClients = new Set<string>()
  for (const key of collections) {
    if (key==='clients') continue
    const kept = workspace[key].filter(row=>!samples.has(key+'/'+row.id))
    Object.assign(rows,{[key]:kept})
    kept.forEach(row=>linkedClients.add(row.clientId))
  }
  return {
    ...rows, sample:false, sampleRecords:[],
    clients:workspace.clients.filter(row=>linkedClients.has(row.id)||!samples.has('clients/'+row.id)),
  }
}
