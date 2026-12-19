import { collections, dateKey, shift, type Workspace } from './model'
export const currencies = ['INR', 'AED', 'USD']
export const legacyCurrencies = ['EUR', 'GBP', 'CAD', 'AUD']
export const emptyWorkspace = (): Workspace => ({ version: 1, sample: false, sampleRecords: [], profile: {name: 'Fijas', email: '', currency: 'INR', theme: 'light'}, clients: [], tasks: [], content: [], campaigns: [], payments: [], notes: [] })
export function demoWorkspace(now = new Date()): Workspace {
  const day = (offset: number) => dateKey(shift(now, offset))
  const inMonth = (offset: number) => dateKey(new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() + offset)))
  const clients = ['Bloom Studio', 'Northstar Co.', 'Urban Grind', 'Luma Wellness', 'Apex Digital', 'Coast & Co.'].map((name, i) => ({
    id: 'client-' + i, name, logo: '', contact: ['Maya Reed', 'Alex Green', 'Sam Patel', 'Nina Chen', 'Jules King', 'Rob Allen'][i], email: '', phone: '', package: [2400, 3200, 1800, 2500, 1500, 1200][i], services: ['Social media, Content strategy', 'Paid search, Reporting', 'Creative, Social media'][i % 3]
  }))
  const openTasks = [
    ['Design Instagram carousel', 0, 0, 'High', 'In Progress'],
    ['Review Google Ads performance', 1, 0, 'Medium', 'Pending'],
    ['Schedule December newsletter', 2, 1, 'Low', 'Review'],
    ['Prepare monthly performance report', 3, -1, 'High', 'Pending'],
    ['Approve holiday campaign creative', 0, -2, 'Urgent', 'Review'],
    ['Update campaign landing page', 4, 4, 'Medium', 'In Progress'],
    ['Draft January content brief', 5, 6, 'Medium', 'Pending'],
    ['Confirm creative deliverables', 1, 5, 'Low', 'Pending'],
  ] as const
  const workspace: Workspace = {
    ...emptyWorkspace(), sample: true, clients,
    tasks: [...openTasks.map(([title, client, due, priority, status], i) => ({
      id: 'task-' + i, title, clientId: clients[client].id, start: day(Math.min(0, due)), due: day(due), priority, status, description: '', notes: '', completedAt: ''
    })), ...[1, 0, 3, 2, 4, 2, 3].flatMap((count, i) => Array.from({ length: count }, (_, j) => ({
      id: 'completed-' + i + '-' + j, title: ['Review creative assets', 'Check campaign results', 'Send client update', 'Publish weekly content'][j], clientId: clients[(i + j) % clients.length].id, start: day(i - 7), due: day(i - 6), priority: 'Medium' as const, status: 'Completed' as const, description: '', notes: '', completedAt: day(i - 6)
    })))],
    content: [
      {id: 'post-1', title: 'Holiday collection teaser', clientId: clients[0].id, date: day(1), platform: 'Instagram', type: 'Reel', status: 'Scheduled', notes: ''},
      {id: 'post-2', title: 'Behind the scenes', clientId: clients[2].id, date: day(3), platform: 'YouTube', type: 'Video', status: 'In Review', notes: ''},
      {id: 'post-3', title: 'December wellness tips', clientId: clients[3].id, date: day(5), platform: 'Facebook', type: 'Poster', status: 'Approved', notes: ''},
    ],
    campaigns: [
      {id: 'ad-1', title: 'Holiday conversion campaign', clientId: clients[0].id, platform: 'Instagram', budget: 2000, spend: 860, impressions: 25400, clicks: 765, leads: 84, revenue: 2950, status: 'Active'},
      {id: 'ad-2', title: 'Brand search campaign', clientId: clients[1].id, platform: 'Google', budget: 3200, spend: 1250, impressions: 21950, clicks: 890, leads: 112, revenue: 4500, status: 'Active'},
    ],
    payments: [
      {id: 'payment-1', title: 'Monthly retainer', clientId: clients[0].id, date: inMonth(-2), type: 'Income', amount: 2400, status: 'Paid'},
      {id: 'payment-2', title: 'Monthly retainer', clientId: clients[1].id, date: inMonth(-3), type: 'Income', amount: 3200, status: 'Paid'},
      {id: 'payment-3', title: 'Creative package', clientId: clients[2].id, date: inMonth(-1), type: 'Income', amount: 1800, status: 'Paid'},
      {id: 'payment-4', title: 'December retainer', clientId: clients[3].id, date: day(6), type: 'Income', amount: 2500, status: 'Pending'},
      {id: 'payment-5', title: 'Creative software', clientId: '', date: inMonth(-1), type: 'Expense', amount: 85, status: 'Paid'},
    ],
    notes: [{id: 'note-1', title: 'December campaign kickoff', clientId: clients[0].id, date: day(-2), type: 'Meeting Notes', body: 'Lead with the holiday collection. Share draft creative for approval before scheduling.'}]
  }
  workspace.sampleRecords = collections.flatMap(key => workspace[key].map(row => key + '/' + row.id))
  return workspace
}
