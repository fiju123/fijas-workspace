import { dateKey, financeCurrencies, type Workspace } from './model'
import { serviceAmount, serviceNameKey } from './services'

export type Currency = typeof financeCurrencies[number]
export type VendorCategory = { id:string; name:string; archived:boolean }
export type Vendor = { id:string; name:string; business:string; phone:string; email:string; categories:string[]; bank:string; upi:string; terms:string; notes:string; archived:boolean }
export type InvoiceAttachment = { path:string; name:string; type:string; size:number }
export type VendorLine = { id:string; clientId:string; serviceId:string; serviceName:string; description:string; quantity:number; rate:number; taskId?:string }
export type VendorPayment = { id:string; date:string; amount:number; method:string; reference:string }
export type VendorInvoice = { id:string; vendorId:string; clientId:string; number:string; date:string; month:string; due:string; currency:Currency; lines:VendorLine[]; discount:number; notes:string; payments:VendorPayment[]; attachment?:InvoiceAttachment }
export type VendorData = { vendors:Vendor[]; categories:VendorCategory[]; invoices:VendorInvoice[] }
export const workStatuses = ['Pending','In Progress','Submitted','Revision Required','Approved','Completed'] as const
export type VendorWork = { vendorId:string; serviceId:string; assigned:string; description:string; cost:number; currency:Currency; status:typeof workStatuses[number] }
export const vendorStatuses = ['Unpaid','Partially Paid','Paid','Overdue'] as const
const defaultCategories = ['Graphic Designer','Video Editor','Videographer','Photographer','Motion Graphics Designer','Content Writer','Web Developer','SEO Specialist','Voice-over Artist','Influencer / Content Creator','Printing Partner','Other Freelancer']

export function vendorData(workspace:Workspace):VendorData {
  return workspace.profile.vendorData ?? {vendors:[], invoices:[], categories:defaultCategories.map((name,index)=>({id:'vendor-category-'+(index+1),name,archived:false}))}
}

export type UpdateVendors = (change:(latest:VendorData,workspace:Workspace)=>VendorData)=>Promise<void>
export const cents = (value:number)=>Math.round(value*100)
export const lineTotal = (line:VendorLine)=>cents(serviceAmount(line.quantity,line.rate))
export const invoiceTotal = (invoice:VendorInvoice)=>invoice.lines.reduce((sum,line)=>sum+lineTotal(line),0)-cents(invoice.discount)
export const paidTotal = (invoice:VendorInvoice,through='9999-12-31')=>invoice.payments.filter(row=>row.date<=through).reduce((sum,row)=>sum+cents(row.amount),0)
export function invoiceStatus(invoice:VendorInvoice,today=dateKey()) {
  const paid=paidTotal(invoice,today)
  if(paid>=invoiceTotal(invoice))return 'Paid'
  if(invoice.due<today)return 'Overdue'
  return paid?'Partially Paid':'Unpaid'
}
export function put<T extends {id:string}>(rows:T[],item:T) {
  return rows.some(row=>row.id===item.id)?rows.map(row=>row.id===item.id?item:row):[...rows,item]
}
export function checkCategory(category:VendorCategory,catalog:VendorCategory[]) {
  const key=serviceNameKey(category.name)
  if(!key||category.name.length>100)throw Error('Enter a category name of 1 to 100 characters.')
  if(catalog.some(row=>row.id!==category.id&&serviceNameKey(row.name)===key))throw Error('A vendor category with that name already exists.')
}
export function checkInvoice(invoice:VendorInvoice, data:VendorData, workspace:Workspace) {
  if(!data.vendors.some(row=>row.id===invoice.vendorId))throw Error('Choose a vendor.')
  const number=serviceNameKey(invoice.number)
  if(!number||!invoice.date||!invoice.month||!invoice.due||invoice.due<invoice.date)throw Error('Enter an invoice number, billing month, and a due date on or after the invoice date.')
  if(data.invoices.some(row=>row.id!==invoice.id&&row.vendorId===invoice.vendorId&&serviceNameKey(row.number)===number))throw Error('This vendor already has an invoice with that number.')
  if(workspace.payments.some(row=>row.type==='Expense'&&row.vendorId===invoice.vendorId&&serviceNameKey(row.invoice||'')===number))throw Error('An expense already uses this vendor invoice number.')
  if(!financeCurrencies.includes(invoice.currency)||!invoice.lines.length||invoice.lines.some(line=>!line.description.trim()))throw Error('Enter a description for each invoice line.')
  if(invoice.discount<0||!Number.isFinite(invoice.discount)||Math.abs(invoice.discount*100-cents(invoice.discount))>.0001||!Number.isSafeInteger(invoiceTotal(invoice))||invoiceTotal(invoice)<0||invoiceTotal(invoice)<paidTotal(invoice))throw Error('Enter a valid discount that leaves the total at or above payments already recorded.')
  const previous=data.invoices.find(row=>row.id===invoice.id)
  if(previous?.payments.length&&(previous.currency!==invoice.currency||previous.vendorId!==invoice.vendorId||previous.payments.some(row=>row.date<invoice.date)))throw Error('Vendor, currency, and payment chronology must be preserved on an invoice with payments.')
  const linked=invoice.lines.flatMap(line=>line.taskId?[line.taskId]:[])
  if(new Set(linked).size!==linked.length||data.invoices.some(row=>row.id!==invoice.id&&row.lines.some(line=>line.taskId&&linked.includes(line.taskId))))throw Error('An assigned work item can appear on only one vendor invoice.')
  for(const taskId of linked) {
    if(previous?.lines.some(line=>line.taskId===taskId))continue
    const task=workspace.tasks.find(row=>row.id===taskId)
    if(task?.vendorWork?.vendorId!==invoice.vendorId||task.vendorWork.status!=='Completed')throw Error('Only completed work assigned to this vendor can be linked.')
  }
}
export function addVendorPayment(invoice:VendorInvoice,payment:VendorPayment):VendorInvoice {
  const value=cents(serviceAmount(1,payment.amount))
  if(!payment.date||payment.date<invoice.date||payment.date>dateKey()||!payment.method||value<=0||value>invoiceTotal(invoice)-paidTotal(invoice))throw Error('Enter a valid payment date, method, and amount within the remaining balance.')
  if(invoice.payments.some(row=>row.id===payment.id||!!payment.reference&&serviceNameKey(row.reference)===serviceNameKey(payment.reference)))throw Error('This payment is already recorded.')
  return {...invoice,payments:[...invoice.payments,payment]}
}
