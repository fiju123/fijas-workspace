export const statuses = ['Pending', 'In Progress', 'Review', 'Completed'] as const
export const priorities = ['Low', 'Medium', 'High', 'Urgent'] as const
export const platforms = ['Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'TikTok', 'Google', 'Other'] as const
export const contentTypes = ['Reel', 'Poster', 'Story', 'Video', 'Carousel', 'Other'] as const
export const contentStatuses = ['Draft', 'In Review', 'Approved', 'Scheduled', 'Published'] as const
export const adStatuses = ['Active', 'Paused', 'Completed'] as const
export const entryTypes = ['Income', 'Expense'] as const
export const paymentStatuses = ['Paid', 'Pending'] as const
export const noteTypes = ['Meeting Notes', 'Content Idea', 'General'] as const
export const financeCurrencies = ['INR','AED','USD'] as const
export const financeKinds = ['Monthly retainer','One-time project','Additional charge','Payment','Partial payment','Advance payment','Refund','Discount','Debit adjustment','Credit adjustment','Opening balance','Opening credit','Expense'] as const
export const paymentMethods = ['Bank transfer','UPI','Cash','Card','Cheque','Online payment','Other'] as const
export type FinanceKind = typeof financeKinds[number]
export const repetitions = ['Does not repeat', 'Daily', 'Weekly', 'Monthly'] as const
export type TaskStep = { id: string; title: string; done: boolean }
export type Service = { id:string; name:string; description:string; currency:typeof financeCurrencies[number]; rate?:number; archived:boolean }
export type Profile = { name: string; email: string; currency: string; theme: 'light' | 'dark'; services?:Service[]; vendorData?:VendorData }
export type Client = { id: string; name: string; logo: string; contact: string; email: string; phone: string; package: number; services: string; currency?: string }
export type Task = { id: string; title: string; clientId: string; start: string; due: string; priority: typeof priorities[number]; status: typeof statuses[number]; description: string; notes: string; completedAt: string; repeat?: typeof repetitions[number]; repeatDay?: number; nextOccurrenceId?: string; reminder?: string; reminderDismissed?: boolean; subtasks?: TaskStep[]; checklist?: TaskStep[]; vendorWork?:VendorWork }
export type Content = { id: string; title: string; clientId: string; date: string; platform: typeof platforms[number]; type: typeof contentTypes[number]; status: typeof contentStatuses[number]; notes: string }
export type Campaign = { id: string; title: string; clientId: string; platform: typeof platforms[number]; budget: number; spend: number; impressions: number; clicks: number; leads: number; revenue: number; status: typeof adStatuses[number] }
export type Payment = { id: string; title: string; clientId: string; date: string; type: typeof entryTypes[number]; amount: number; status: typeof paymentStatuses[number]; dueDate?: string; paidAt?: string; kind?: FinanceKind; currency?: string; billingMonth?: string; method?: string; reference?: string; invoice?: string; notes?: string; serviceId?:string; serviceName?:string; quantity?:number; unitRate?:number; vendorId?:string; attachment?:InvoiceAttachment }
export type Note = { id: string; title: string; clientId: string; date: string; type: typeof noteTypes[number]; body: string }
export const collections = ['clients', 'tasks', 'content', 'campaigns', 'payments', 'notes'] as const
export type Workspace = { version: 1; sample: boolean; sampleRecords?: string[]; profile: Profile; clients: Client[]; tasks: Task[]; content: Content[]; campaigns: Campaign[]; payments: Payment[]; notes: Note[] }
export const dateKey = (date = new Date()) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
export const fromKey = (key: string) => new Date(key + 'T00:00:00')
export function shift(date: Date, days: number) { const copy = new Date(date); copy.setDate(copy.getDate() + days); return copy }
export const readable = (key: string) => key ? fromKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'No date'
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
export const money = (amount: number, currency: string, compact = false) => new Intl.NumberFormat(currency === 'INR' && !compact ? 'en-IN' : 'en', { style: 'currency', currency, maximumFractionDigits: compact ? 1 : 2, ...(compact ? { minimumFractionDigits: 0, notation: 'compact' } : {}) }).format(amount)
export const overdue = (task: Task, today = dateKey()) => task.status !== 'Completed' && !!task.due && task.due < today
export const paymentDue = (payment: Payment) => payment.dueDate ?? (payment.status === 'Pending' ? payment.date : '')
export const paymentPaid = (payment: Payment) => payment.status === 'Paid' ? payment.paidAt || payment.date : ''
export const paymentPeriodDate = (payment: Payment) => paymentPaid(payment) || paymentDue(payment) || payment.date
export const paymentOverdue = (payment: Payment, today = dateKey()) => payment.status === 'Pending' && !!paymentDue(payment) && paymentDue(payment) < today
import type { InvoiceAttachment, VendorData, VendorWork } from './vendors'

