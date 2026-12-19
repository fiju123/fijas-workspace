import { dateKey, paymentDue, paymentPaid, type Workspace } from './model'
import type { Collection } from '../components/RecordForm'

const columns = {
  clients: ['id','name','logo','contact','email','phone','package','services','currency'],
  tasks: ['id','title','clientId','client','start','due','priority','status','description','notes','completedAt','repeat','reminder','reminderDismissed','subtasks','checklist'],
  content: ['id','title','clientId','client','date','platform','type','status','notes'],
  campaigns: ['id','title','clientId','client','platform','budget','spend','impressions','clicks','leads','revenue','status','currency'],
  payments: ['id','title','clientId','client','date','billingMonth','dueDate','paidAt','type','kind','amount','status','currency','method','reference','invoice','notes','serviceId','serviceName','quantity','unitRate'],
  notes: ['id','title','clientId','client','date','type','body'],
} satisfies Record<Collection,string[]>

function csvCell(value: unknown) {
  const raw = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
  const safe = typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(raw) ? "'" + raw : raw
  return '"' + safe.replaceAll('"','""') + '"'
}

export function workspaceCsv(workspace: Workspace, collection: Collection) {
  const names = new Map(workspace.clients.map(client=>[client.id,client.name]))
  const rows = workspace[collection].map(record=>{
    const payment = 'amount' in record ? {dueDate:paymentDue(record),paidAt:paymentPaid(record)} : {}
    const values:Record<string,unknown> = {
      ...record, ...payment, client:'clientId' in record ? names.get(record.clientId) : '', currency:('currency' in record && record.currency) || workspace.profile.currency,
    }
    return columns[collection].map(column=>csvCell(values[column])).join(',')
  })
  return '\uFEFF' + [columns[collection].join(','),...rows].join('\r\n') + '\r\n'
}

export function downloadWorkspaceFile(contents: string, extension: 'json'|'csv', collection?: Collection) {
  const url = URL.createObjectURL(new Blob([contents],{type:extension === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'}))
  const link = document.createElement('a')
  link.href=url
  link.download=['fijas-workspace',collection,dateKey()].filter(Boolean).join('-')+'.'+extension
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
