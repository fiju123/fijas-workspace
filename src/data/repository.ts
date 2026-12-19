import { adStatuses, collections as keys, contentStatuses, contentTypes, entryTypes, financeCurrencies, financeKinds, fromKey, noteTypes, paymentMethods, paymentStatuses, platforms, priorities, repetitions, shift, statuses, type Workspace } from './model'
import { currencies, demoWorkspace, legacyCurrencies } from './seed'
import { saveService, serviceAmount } from './services'
import type { Service } from './model'
import { workStatuses } from './vendors'

export interface WorkspaceRepository {
  load(): Promise<Workspace>
  save(workspace: Workspace): Promise<void>
}

const storageKey = import.meta.env?.MODE === 'demo' ? 'fijas-workspace-public-demo-v1' : 'fijas-workspace-v1'
export function readLegacyWorkspace() {
  return localStorage.getItem(storageKey)
}
const shapes = {
  clients: {name:'text', logo:'text', contact:'text', email:'text', phone:'text', package:'number', services:'text'},
  tasks: {title:'text', clientId:'text', start:'date', due:'date', priority:priorities, status:statuses, description:'text', notes:'text', completedAt:'date'},
  content: {title:'text', clientId:'text', date:'date', platform:platforms, type:contentTypes, status:contentStatuses, notes:'text'},
  campaigns: {title:'text', clientId:'text', platform:platforms, budget:'number', spend:'number', impressions:'number', clicks:'number', leads:'number', revenue:'number', status:adStatuses},
  payments: {title:'text', clientId:'text', date:'date', type:entryTypes, amount:'number', status:paymentStatuses},
  notes: {title:'text', clientId:'text', date:'date', type:noteTypes, body:'text'},
}
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
function validField(value: unknown, rule: string | readonly string[]) {
  if (typeof rule !== 'string') return typeof value === 'string' && rule.includes(value)
  if (rule === 'number') return typeof value === 'number' && Number.isFinite(value) && value >= 0
  if (typeof value !== 'string') return false
  if (rule === 'date' && value !== '') {
    const date = new Date(value + 'T00:00:00Z')
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
  }
  return true
}
const validOptional = (value: unknown, rule: string | readonly string[]) => value === undefined || validField(value,rule)
const texts = (row:Record<string,unknown>,keys:string[])=>keys.every(key=>typeof row[key]==='string')
function validAttachment(value:unknown) {
  return value===undefined||object(value)&&texts(value,['path','name'])&&validField(value.type,['application/pdf','image/jpeg','image/png'])
    &&typeof value.size==='number'&&Number.isInteger(value.size)&&value.size>0&&value.size<=5242880
    &&/^[\da-f-]{36}\/[\da-f-]{36}\.(?:pdf|jpe?g|png)$/i.test(String(value.path))
}
function validVendors(value:unknown) {
  if(value===undefined)return true
  if(!object(value)||!Array.isArray(value.vendors)||!Array.isArray(value.categories)||!Array.isArray(value.invoices))return false
  return value.vendors.every(row=>object(row)&&texts(row,['id','name','business','phone','email','bank','upi','terms','notes'])
      &&Array.isArray(row.categories)&&row.categories.every(id=>typeof id==='string')&&typeof row.archived==='boolean')
    &&value.categories.every(row=>object(row)&&texts(row,['id','name'])&&typeof row.archived==='boolean')
    &&value.invoices.every(row=>object(row)&&texts(row,['id','vendorId','clientId','number','month','notes'])
      &&validField(row.date,'date')&&validField(row.due,'date')&&validField(row.currency,financeCurrencies)
      &&validField(row.discount,'number')&&validAttachment(row.attachment)&&Array.isArray(row.lines)&&row.lines.length>0
      &&row.lines.every(line=>object(line)&&texts(line,['id','clientId','serviceId','serviceName','description'])
        &&typeof line.quantity==='number'&&typeof line.rate==='number'&&validOptional(line.taskId,'text')
        &&Number.isSafeInteger(Math.round(serviceAmount(line.quantity,line.rate)*100)))
      &&Array.isArray(row.payments)&&row.payments.every(payment=>object(payment)&&texts(payment,['id','method','reference'])
        &&validField(payment.date,'date')&&validField(payment.amount,'number')))
}
function validSteps(value: unknown) {
  if (value === undefined) return true
  const seen = new Set<string>()
  return Array.isArray(value) && value.every(step=>{
    if (!object(step) || typeof step.id !== 'string' || !step.id || step.id.length > 512 || seen.has(step.id) || typeof step.title !== 'string' || !step.title.trim() || typeof step.done !== 'boolean') return false
    seen.add(step.id)
    return true
  })
}
function validTaskDetails(row: Record<string,unknown>) {
  const {reminder, repeatDay, reminderDismissed, vendorWork} = row
  return validOptional(row.repeat,repetitions) && validOptional(row.nextOccurrenceId,'text')
    && (repeatDay === undefined || (typeof repeatDay === 'number' && Number.isInteger(repeatDay) && repeatDay >= 1 && repeatDay <= 31))
    && (reminderDismissed === undefined || typeof reminderDismissed === 'boolean')
    && (reminder === undefined || reminder === '' || (typeof reminder === 'string' && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(reminder) && validField(reminder.slice(0,10),'date')))
    && validSteps(row.subtasks) && validSteps(row.checklist)
    && (vendorWork===undefined||object(vendorWork)&&texts(vendorWork,['vendorId','serviceId','description'])
      &&validField(vendorWork.assigned,'date')&&validField(vendorWork.cost,'number')
      &&validField(vendorWork.currency,financeCurrencies)&&validField(vendorWork.status,workStatuses))
}
const sameRecord = (a: object, b: object) => {
  const entries = (record:object) => Object.entries(record).sort(([x],[y])=>x.localeCompare(y))
  return JSON.stringify(entries(a)) === JSON.stringify(entries(b))
}
function legacySamples(workspace: Workspace) {
  const offsets = [0,0,1,-1,-2,4,6,5]
  const matches = new Map<number,number>()
  workspace.tasks.forEach(task=>{
    const match = /^task-([0-7])$/.exec(task.id)
    if (!match || !task.due) return
    const candidate = +shift(fromKey(task.due),-offsets[Number(match[1])])
    matches.set(candidate,(matches.get(candidate) || 0)+1)
  })
  const [best, next] = [...matches.entries()].sort((a,b)=>b[1]-a[1])
  const knownDate = best && best[1] >= 2 && (!next || best[1] > next[1])
  const baseline = demoWorkspace(knownDate ? new Date(best[0]) : undefined)
  return keys.flatMap(key => !knownDate && key !== 'clients' && key !== 'campaigns' ? [] : workspace[key]
    .filter(row=>baseline[key].some(sample=>sample.id===row.id && sameRecord(sample,row)))
    .map(row=>key+'/'+row.id))
}
export function parseWorkspace(json: string): Workspace {
  const data: unknown = JSON.parse(json)
  if (!object(data) || data.version !== 1 || typeof data.sample !== 'boolean' || !object(data.profile)) throw new Error('Choose a version 1 Fijas Workspace backup.')
  const {name, email, theme, currency} = data.profile
  if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || (theme !== 'light' && theme !== 'dark') || typeof currency !== 'string' || ![...currencies,...legacyCurrencies].includes(currency)) throw new Error('The backup contains an invalid profile.')
  if(!validVendors(data.profile.vendorData)) throw Error('The backup contains invalid vendor records.')
  if(data.profile.services!==undefined){
    if(!Array.isArray(data.profile.services))throw Error('The backup contains an invalid service catalog.')
    let checked:Service[]=[]
    const ids=new Set<string>()
    for(const row of data.profile.services){
      if(!object(row)||typeof row.id!=='string'||!row.id||ids.has(row.id)||typeof row.name!=='string'||typeof row.description!=='string'||row.description.length>1000||typeof row.currency!=='string'||typeof row.archived!=='boolean'||!validOptional(row.rate,'number'))throw Error('The backup contains an invalid service category.')
      ids.add(row.id)
      checked=saveService(checked,row as Service)
    }
  }
  if (data.sampleRecords !== undefined && (!Array.isArray(data.sampleRecords) || data.sampleRecords.some(value=>typeof value !== 'string'))) throw new Error('The backup contains invalid sample labels.')
  for (const key of keys) {
    const rows = data[key]
    const seen = new Set()
    if (!Array.isArray(rows)) throw new Error('The backup is missing ' + key + '.')
    for (const row of rows) {
      if (!object(row) || typeof row.id !== 'string' || !row.id || row.id.length > 512 || seen.has(row.id) || Object.entries(shapes[key]).some(([field, rule]) => !validField(row[field], rule))) throw new Error('The backup contains invalid ' + key + ' records.')
      if (key==='tasks' && !validTaskDetails(row)) throw new Error('The backup contains invalid task details.')
      if (key==='payments' && (!validOptional(row.dueDate,'date') || !validOptional(row.paidAt,'date'))) throw new Error('The backup contains invalid payment dates.')
      if(key==='payments'){
        if(!validOptional(row.vendorId,'text')||!validAttachment(row.attachment))throw Error('The backup contains invalid expense vendor details.')
        if((row.serviceId!==undefined||row.serviceName!==undefined)&&(typeof row.serviceId!=='string'||!row.serviceId||typeof row.serviceName!=='string'||!row.serviceName.trim()))throw Error('The backup contains an invalid transaction service category.')
        if(row.quantity!==undefined||row.unitRate!==undefined){
          if(typeof row.quantity!=='number'||typeof row.unitRate!=='number'||serviceAmount(row.quantity,row.unitRate)!==row.amount)throw Error('The backup contains an invalid service amount.')
        }
      }
      if ((key==='clients'||key==='payments') && !validOptional(row.currency,[...currencies,...legacyCurrencies])) throw new Error('The backup contains an invalid transaction or package currency.')
      if (key==='payments' && (!validOptional(row.kind,financeKinds) ||
        (row.kind!==undefined && (row.kind==='Expense')!==(row.type==='Expense')) ||
        !validOptional(row.method,['',...paymentMethods]) || !validOptional(row.reference,'text') ||
        !validOptional(row.invoice,'text') || !validOptional(row.notes,'text') ||
        (row.billingMonth!==undefined && (typeof row.billingMonth!=='string'|| !/^(?:\d{4}-(?:0[1-9]|1[0-2]))?$/.test(row.billingMonth))))) throw new Error('The backup contains invalid financial details.')
      seen.add(row.id)
    }
  }
  const workspace = data as unknown as Workspace
  const seedIds = new Set(demoWorkspace().sampleRecords)
  return {...workspace,sampleRecords:workspace.sample ? workspace.sampleRecords?.filter(id=>seedIds.has(id)) ?? legacySamples(workspace) : []}
}

export const repository: WorkspaceRepository = {
  async load() {
    const saved = localStorage.getItem(storageKey)
    if (saved) return parseWorkspace(saved)
    const sample = demoWorkspace()
    localStorage.setItem(storageKey, JSON.stringify(sample))
    return sample
  },
  async save(workspace) { localStorage.setItem(storageKey, JSON.stringify(workspace)) },
}
