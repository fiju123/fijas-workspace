import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const bundle = await build({
  stdin: { contents: [
    './src/data/model.ts', './src/data/tasks.ts', './src/data/seed.ts',
    './src/data/repository.ts', './src/data/samples.ts', './src/data/export.ts',
    './src/data/migration.ts', './src/data/browserKey.ts', './src/data/authLink.ts',
  ].map(path => 'export * from "' + path + '"').join('\n'), resolveDir: process.cwd() },
  bundle: true, write: false, platform: 'node', format: 'esm',
})
const { updateTask, taskPeriod, activeReminders, demoWorkspace, emptyWorkspace, parseWorkspace, clearWorkspaceSamples, workspaceCsv, paymentDue, paymentPaid, paymentOverdue, migrationCandidates, prepareCloudImport, mergeCloudImport, isBrowserKey, readAuthLink } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

const task = (fields = {}) => ({
  id:'task-test',title:'Test task',clientId:'',start:'2027-01-30',due:'2027-01-31',
  priority:'Medium',status:'Pending',description:'',notes:'',completedAt:'',
  ...fields,
})
const complete = (tasks, row) => updateTask(tasks, {...row,status:'Completed',completedAt:'2027-01-31'})

test('daily and weekly tasks advance from their deadlines', ()=>{
  for (const [repeat,due] of [['Daily','2027-02-01'],['Weekly','2027-02-07']]) {
    const row = task({repeat})
    const result = complete([row],row)
    assert.equal(result[1].due,due)
    assert.equal(result[1].status,'Pending')
    assert.equal(result[0].nextOccurrenceId,result[1].id)
  }
})

test('monthly tasks clamp shorter months, recover the anchor, and reset progress and reminders', ()=>{
  const row = task({repeat:'Monthly',reminder:'2027-01-30T09:00',reminderDismissed:true,subtasks:[{id:'s',title:'Review brief',done:true}],checklist:[{id:'c',title:'Approval',done:true}]})
  const first = complete([row],row)
  assert.equal(first[1].due,'2027-02-28')
  assert.equal(first[1].start,'2027-02-27')
  assert.equal(first[1].reminder,'2027-02-27T09:00')
  assert.equal(first[1].reminderDismissed,false)
  assert.equal(first[1].subtasks[0].done,false)
  assert.equal(first[1].checklist[0].done,false)
  const second = complete(first,first[1])
  assert.equal(second[2].due,'2027-03-31')
  const reopened = updateTask(second,{...second[0],status:'Pending'})
  assert.equal(complete(reopened,reopened[0]).length,3)
})

test('task periods and reminders exclude completed work when appropriate', ()=>{
  const row = task()
  assert.equal(taskPeriod(row,'Today','2027-01-31','2027-02-01'),true)
  assert.equal(taskPeriod(row,'Tomorrow','2027-01-30','2027-01-31'),true)
  assert.equal(taskPeriod(row,'Upcoming','2027-01-29','2027-01-30'),true)
  assert.equal(taskPeriod(row,'Overdue','2027-02-01','2027-02-02'),true)
  assert.equal(taskPeriod({...row,status:'Completed'},'Overdue','2027-02-01','2027-02-02'),false)
  assert.equal(taskPeriod({...row,status:'Completed'},'Completed','2027-02-01','2027-02-02'),true)
  assert.equal(activeReminders([row,{...row,reminder:'2027-01-30T09:00'},{...row,reminder:'2027-01-30T09:00',reminderDismissed:true}],new Date(2027,0,31)).length,1)
})

test('legacy backups retain saved currency, edited records, and their client relationships', ()=>{
  const legacy = demoWorkspace(new Date(2026,11,6))
  delete legacy.sampleRecords
  legacy.profile.currency='USD'
  legacy.tasks[0].title='Custom task using a demo ID'
  legacy.notes.push({id:'real-note',title:'Client meeting',clientId:legacy.clients[1].id,date:'2026-12-06',type:'Meeting Notes',body:'Private notes'})
  const parsed = parseWorkspace(JSON.stringify(legacy))
  assert.equal(parsed.profile.currency,'USD')
  assert.equal(emptyWorkspace().profile.currency,'INR')
  const cleaned = clearWorkspaceSamples(parsed)
  assert.equal(cleaned.sample,false)
  assert.deepEqual(cleaned.tasks.map(row=>row.title),['Custom task using a demo ID'])
  assert.deepEqual(cleaned.notes.map(row=>row.id),['real-note'])
  assert.deepEqual(cleaned.clients.map(row=>row.id),['client-0','client-1'])
  assert.deepEqual(cleaned.campaigns,[])
})

test('current backups round-trip task details and reject malformed records', ()=>{
  const workspace = emptyWorkspace()
  workspace.tasks.push(task({repeat:'Monthly',repeatDay:31,reminder:'2027-01-30T09:00',checklist:[{id:'c',done:true,title:'Ready'}]}))
  assert.deepEqual(parseWorkspace(JSON.stringify(workspace)),workspace)
  workspace.tasks[0].checklist[0].done='true'
  assert.throws(()=>parseWorkspace(JSON.stringify(workspace)),/task details/)
})

test('payment history uses due dates and paid dates while legacy records remain readable', ()=>{
  const payment = {title:'Client payment',date:'2026-12-06',status:'Pending'}
  assert.equal(paymentDue(payment),'2026-12-06')
  assert.equal(paymentOverdue({...payment,dueDate:'2026-12-21'},'2026-12-20'),false)
  assert.equal(paymentOverdue(payment,'2026-12-20'),true)
  assert.equal(paymentPaid({...payment,status:'Paid',paidAt:'2026-12-20'}),'2026-12-20')
  assert.equal(paymentPaid({...payment,status:'Paid'}),payment.date)
})

test('CSV retains quoted and multiline fields and neutralizes spreadsheet formulas', ()=>{
  const workspace = emptyWorkspace()
  workspace.tasks.push(task({title:'=2+2',description:'Quotation "here"\nand next line'}))
  const csv = workspaceCsv(workspace,'tasks')
  assert.ok(csv.startsWith('\uFEFFid,title,clientId'))
  assert.ok(csv.includes('"\'=2+2"'))
  assert.ok(csv.includes('"Quotation ""here""\nand next line"'))
})

test('cloud import keeps sample records separate and can be safely repeated', ()=>{
  const source=demoWorkspace(new Date(2026,11,6))
  source.tasks[0].title='A real task saved over a sample'
  source.sampleRecords=source.sampleRecords.filter(id=>id!=='tasks/task-0')
  source.tasks.push(task({clientId:'client-0',title:'Real task'}))
  const snapshot=JSON.stringify(source)
  const base=prepareCloudImport(source)
  assert.deepEqual(base.data.tasks.map(row=>row.id),['task-test'])
  assert.deepEqual(base.data.clients,[])
  assert.equal(base.data.tasks[0].clientId,'client-0')
  assert.deepEqual(migrationCandidates(source).map(row=>row.id),['tasks/task-0'])
  const reviewed=prepareCloudImport(source,['tasks/task-0','clients/client-0'])
  assert.deepEqual(reviewed.data.tasks.map(row=>row.id),['task-0','task-test'])
  assert.deepEqual(reviewed.data.clients,[])
  const first=mergeCloudImport(emptyWorkspace(),reviewed.data)
  assert.equal(first.added,2)
  const cloud={...first.workspace,tasks:first.workspace.tasks.map(row=>row.id==='task-0'?{...row,title:'Cloud edit'}:row)}
  const again=mergeCloudImport(cloud,reviewed.data)
  assert.equal(again.added,0)
  assert.equal(again.existing,2)
  assert.equal(again.workspace.tasks[0].title,'Cloud edit')
  assert.equal(JSON.stringify(source),snapshot)
})

test('frontend config accepts browser keys but rejects privileged JWTs and secret keys',()=>{
  const jwt=role=>'header.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.signature'
  assert.equal(isBrowserKey('sb_publishable_example'),true)
  assert.equal(isBrowserKey(jwt('anon')),true)
  assert.equal(isBrowserKey(jwt('service_role')),false)
  assert.equal(isBrowserKey('sb_secret_example'),false)
})

test('authentication callbacks identify recovery and remove transient codes from the address',()=>{
  const recovery=readAuthLink('http://127.0.0.1:5174/?recovery=1&code=test#settings')
  assert.equal(recovery.recovery,true)
  assert.equal(recovery.code,'test')
  assert.equal(recovery.clean.href,'http://127.0.0.1:5174/#settings')
  const expired=readAuthLink('http://127.0.0.1:5174/?error=access_denied&error_code=otp_expired&error_description=test')
  assert.equal(expired.failed,true)
  assert.equal(expired.clean.search,'')
  const confirmation=readAuthLink('http://127.0.0.1:5174/?code=test')
  assert.equal(confirmation.recovery,false)
})
