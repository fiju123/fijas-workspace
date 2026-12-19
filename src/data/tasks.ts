import { dateKey, fromKey, shift, type Task } from './model'

const dayDifference = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

export function updateTask(tasks: Task[], task: Task): Task[] {
  const previous = tasks.find(row => row.id === task.id)
  const existing = {...task, nextOccurrenceId: previous?.nextOccurrenceId || task.nextOccurrenceId}
  let next: Task | undefined
  if (existing.status === 'Completed' && previous?.status !== 'Completed' && existing.due && existing.repeat && existing.repeat !== 'Does not repeat' && !existing.nextOccurrenceId) {
    const deadline = fromKey(existing.due)
    const anchor = existing.repeatDay || deadline.getDate()
    const nextDate = shift(deadline, existing.repeat === 'Weekly' ? 7 : 1)
    if (existing.repeat === 'Monthly') {
      const lastDay = new Date(deadline.getFullYear(), deadline.getMonth() + 2, 0).getDate()
      nextDate.setTime(+new Date(deadline.getFullYear(), deadline.getMonth() + 1, Math.min(anchor, lastDay)))
    }
    const due = dateKey(nextDate)
    const offset = dayDifference(existing.due, due)
    const reminder = existing.reminder
      ? dateKey(shift(fromKey(existing.reminder.slice(0,10)), offset)) + existing.reminder.slice(10)
      : ''
    next = {
      ...existing, id: crypto.randomUUID(), nextOccurrenceId: undefined, completedAt: '', status: 'Pending', due,
      start: existing.start ? dateKey(shift(fromKey(existing.start),offset)) : '',
      repeatDay: anchor, reminder, reminderDismissed: false,
      subtasks: existing.subtasks?.map(step => ({...step,done:false})),
      checklist: existing.checklist?.map(step => ({...step,done:false})),
      ...(existing.vendorWork?{vendorWork:{...existing.vendorWork,assigned:dateKey(),status:'Pending' as const}}:{}),
    }
    existing.nextOccurrenceId = next.id
  }
  const rows = previous ? tasks.map(row=>row.id===task.id ? existing : row) : [...tasks,existing]
  return next ? [...rows,next] : rows
}

export function taskPeriod(task: Task, period: string, today: string, tomorrow: string) {
  if (period === 'All tasks') return true
  if (period === 'Completed') return task.status === 'Completed'
  if (task.status === 'Completed' || !task.due) return false
  if (period === 'Today') return task.due === today
  if (period === 'Tomorrow') return task.due === tomorrow
  if (period === 'Upcoming') return task.due > today
  if (period === 'Overdue') return task.due < today
  return false
}

export function activeReminders(tasks: Task[], now: Date) {
  return tasks.filter(task => task.status !== 'Completed' && task.reminder && !task.reminderDismissed && +new Date(task.reminder) <= +now)
    .sort((a,b)=>(a.reminder || '').localeCompare(b.reminder || ''))
}
