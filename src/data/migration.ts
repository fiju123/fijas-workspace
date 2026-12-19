import { collections, type Workspace } from './model'
import { demoWorkspace } from './seed'

const originalSamples = new Set(demoWorkspace().sampleRecords)
type Collection = typeof collections[number]

export function migrationCandidates(source: Workspace) {
  const confirmedSamples = new Set(source.sampleRecords)
  return collections.flatMap(key => source[key].flatMap(row => {
    const id = key+'/'+row.id
    return originalSamples.has(id) && !confirmedSamples.has(id) ? [{id,collection:key,name:'name' in row?row.name:row.title}] : []
  }))
}

export function prepareCloudImport(source: Workspace, selected: string[] = []) {
  const approved = new Set(selected)
  const optional = new Set(migrationCandidates(source).map(row=>row.id))
  const include = (key: Collection,id:string) => !originalSamples.has(key+'/'+id)
    || (approved.has(key+'/'+id) && optional.has(key+'/'+id))
  const data = {...source,sample:false,sampleRecords:[]}
  let excluded = 0
  for (const key of collections) {
    const retained = source[key].filter(row=>include(key,row.id))
    Object.assign(data,{[key]:retained})
    excluded += source[key].length - retained.length
  }
  return {data,excluded,total:collections.reduce((count,key)=>count+data[key].length,0)}
}

export function mergeCloudImport(cloud: Workspace, imported: Workspace) {
  const workspace = {...cloud}
  let added = 0
  let existing = 0
  for (const key of collections) {
    const known = new Set(cloud[key].map(row=>row.id))
    const fresh = imported[key].filter(row=>!known.has(row.id))
    Object.assign(workspace,{[key]:[...cloud[key],...fresh]})
    added += fresh.length
    existing += imported[key].length - fresh.length
  }
  return {workspace,added,existing}
}
