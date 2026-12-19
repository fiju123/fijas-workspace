import assert from 'node:assert/strict'
import test from 'node:test'
import {mkdir, writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {build} from 'esbuild'

const {unzipSync,strFromU8}=createRequire(import.meta.resolve('write-excel-file/package.json'))('fflate')
const bundle=await build({
  stdin:{contents:['model','seed','finance','statements','repository','services','export','vendors','vendorReports'].map(name=>'export * from "./src/data/'+name+'.ts"').join('\n'),resolveDir:process.cwd()},
  write:false,bundle:true,platform:'node',format:'esm',
  plugins:[{name:'external-writers',setup(context){
    context.onResolve({filter:/^(?:jspdf|jspdf-autotable|write-excel-file\/universal)$/},args=>({path:import.meta.resolve(args.path),external:true}))
  }}],
})
const f=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const today='2026-12-07'
const december={start:'2026-12-01',end:'2026-12-31'}
const all={start:'',end:''}
const payment=(id,kind,date,amount,extra={})=>({id,kind,date,amount,title:id,clientId:'A',currency:'INR',type:'Income',status:'Paid',...extra})

test('vendor invoices allocate charges and payments by client, with owner data separate from client statements',()=>{
  const workspace=f.emptyWorkspace()
  const data=f.vendorData(workspace)
  assert.equal(data.categories.length,12)
  data.vendors.push({id:'vendor',name:'Studio',bank:'private-bank-123'})
  workspace.profile.vendorData=data
  const invoice={id:'bill',vendorId:'vendor',clientId:'A',number:'01',date:'2026-01-01',month:'2026-01',due:'2026-01-10',currency:'INR',discount:0,notes:'private',payments:[],lines:[
    {id:'L1',clientId:'',serviceId:'poster',serviceName:'Poster Design',description:'Poster work',quantity:2,rate:500},
    {id:'L2',clientId:'B',serviceId:'print',serviceName:'Print Typography',description:'Print work',quantity:1,rate:300},
  ]}
  f.checkInvoice(invoice,data,workspace)
  assert.equal(f.invoiceTotal(invoice),130000)
  const partial=f.addVendorPayment(invoice,{id:'paid',date:'2026-01-05',amount:500,method:'UPI',reference:'UPI-01'})
  assert.equal(f.invoiceStatus(partial,'2026-01-08'),'Partially Paid')
  assert.equal(f.invoiceStatus(partial,'2026-01-11'),'Overdue')
  assert.throws(()=>f.addVendorPayment(partial,{id:'extra',date:'2026-01-06',amount:801,method:'UPI',reference:''}),/remaining balance/)
  data.invoices.push(partial)
  assert.throws(()=>f.checkInvoice({...invoice,id:'duplicate'},data,workspace),/already has/)
  const rows=f.vendorEvents(workspace)
  assert.equal(rows.filter(row=>row.source==='Invoice').length,2)
  assert.deepEqual(f.vendorBalances(rows,'2026-01-02','2026-01-31','2026-02-01').get('INR'),{opening:130000,invoiced:0,expenses:0,paid:50000,closing:80000,overdue:80000})
  assert.equal(f.vendorBalances(rows.filter(row=>row.clientId==='A'),'','').get('INR').closing,61538)
  assert.equal(workspace.payments.length,0)
  assert.doesNotMatch(f.statementCsv(f.clientStatements(workspace,all,today),all),/Poster work|private-bank-123/)
  const collision={...invoice,id:'separate',number:'02'}
  workspace.payments.push(payment('expense','Expense',invoice.date,10,{type:'Expense',vendorId:'vendor',invoice:'02'}))
  assert.throws(()=>f.checkInvoice(collision,data,workspace),/already uses/)
  assert.throws(()=>f.checkInvoice({...collision,number:'03',lines:[{...invoice.lines[0],taskId:'task'}]},data,workspace),/Only completed/)
  workspace.tasks.push({id:'task',vendorWork:{vendorId:'vendor',status:'Completed'}})
  f.checkInvoice({...collision,number:'03',lines:[{...invoice.lines[0],taskId:'task'}]},data,workspace)
})

test('service defaults are stable and duplicate, archive, restore, and rate rules work',()=>{
  const profile=f.emptyWorkspace().profile
  const defaults=f.serviceCatalog(profile)
  assert.equal(defaults.length,14)
  assert.deepEqual(f.serviceCatalog(profile),defaults)
  const service={id:'custom',name:' Motion   Graphics ',description:' Custom work ',currency:'AED',rate:12.5,archived:false}
  const catalog=f.saveService(defaults,service)
  assert.equal(catalog.at(-1).name,'Motion Graphics')
  assert.throws(()=>f.saveService(catalog,{...service,id:'duplicate',name:'motion graphics'}),/already/)
  const archived=f.saveService(catalog,{...service,name:'Motion studio',archived:true})
  assert.equal(archived.at(-1).archived,true)
  assert.throws(()=>f.saveService(archived,{...service,id:'duplicate',name:'MOTION STUDIO'}),/archived/)
  assert.equal(f.saveService(archived,{...archived.at(-1),archived:false}).at(-1).archived,false)
  assert.equal(f.serviceAmount(2.5,12.51),31.28)
  assert.throws(()=>f.serviceAmount(0,12),/quantity/)
  assert.throws(()=>f.serviceAmount(2,12.0001),/unit rate/)
})

test('carry forward, partial payment, discounts, and overdue invoices reconcile exactly',()=>{
  const ledger=f.ledgerFor([
    payment('november','Monthly retainer','2026-11-01',1000.01,{dueDate:'2026-11-05',invoice:'NOV',status:'Pending'}),
    payment('november-partial','Partial payment','2026-11-20',200.02,{invoice:'NOV'}),
    payment('december','Monthly retainer','2026-12-01',500.05,{dueDate:'2026-12-15',invoice:'DEC',status:'Pending'}),
    payment('partial','Partial payment','2026-12-02',100.01,{invoice:'NOV'}),
    payment('discount','Discount','2026-12-05',50.02,{invoice:'NOV'}),
    payment('pending receipt','Payment','2026-12-06',1000,{status:'Pending'}),
    payment('future charge','Additional charge','2027-01-01',9999),
  ],'INR',december,today)
  assert.deepEqual([ledger.opening,ledger.charges,ledger.partial,ledger.discounts,ledger.closing,ledger.overdue,ledger.upcoming,ledger.nextDue],
    [79999,50005,10001,5002,115001,64996,50005,'2026-12-15'])
  assert.equal(ledger.rows.at(-1).balance,ledger.closing)
  assert.equal(ledger.rows.at(-1).credit,0)
})

test('advance, refund and legacy receipts keep balances and cash receipts distinct',()=>{
  const legacy=payment('legacy',undefined,'2026-12-03',125,{paidAt:'2026-12-05'})
  const items=[
    payment('old unpaid',undefined,'2026-11-01',50,{status:'Pending'}),
    legacy,
  ]
  const ledger=f.ledgerFor(items,'INR',december,today)
  assert.deepEqual([ledger.opening,ledger.payments,ledger.closing,ledger.overdue],[5000,12500,5000,5000])
  const advance=f.ledgerFor([
    payment('advance','Advance payment','2026-12-01',300),
    payment('refund','Refund','2026-12-02',25),
    payment('one-time','One-time project','2026-12-03',100,{status:'Pending'}),
  ],'INR',all,today)
  assert.deepEqual([advance.advance,advance.closing,advance.refunds,advance.outstanding],[17500,-17500,2500,0])
})

test('date presets wrap years and retainer uniqueness ignores currency and keeps edits valid',()=>{
  const now=new Date(2026,11,7)
  assert.deepEqual(f.dateRange('Last month',now,all),{start:'2026-11-01',end:'2026-11-30'})
  assert.deepEqual(f.dateRange('Last 3 months',now,all),{start:'2026-10-01',end:'2026-12-31'})
  assert.deepEqual(f.dateRange('Last 6 months',now,all),{start:'2026-07-01',end:'2026-12-31'})
  assert.deepEqual(f.dateRange('This year',now,all),{start:'2026-01-01',end:'2026-12-31'})
  const one=payment('a','Monthly retainer','2026-12-03',1,{billingMonth:'2026-12'})
  assert.throws(()=>f.checkFinanceRecord({...one,id:'b',currency:'USD'},[one]),/already/)
  assert.doesNotThrow(()=>f.checkFinanceRecord(one,[one]))
  assert.doesNotThrow(()=>f.checkFinanceRecord({...one,id:'b',clientId:'B'},[one]))
  assert.throws(()=>f.checkFinanceRecord({...one,billingMonth:''},[]),/billing month/)
})

test('statement scope, currencies, validation, PDF, workbook, CSV and print stay aligned',async()=>{
  const client=(id,name)=>({id,name,contact:'Finance contact',email:'client@example.invalid',phone:'',logo:'',package:500,services:'',currency:'INR'})
  const workspace=f.emptyWorkspace()
  workspace.clients=[client('A','Example & Partners'),client('B','Other client')]
  workspace.profile.services=[{id:'design',name:'New catalog name',description:'',currency:'INR',rate:80,archived:true}]
  workspace.payments=[
    payment('Monthly retainer','Monthly retainer','2026-12-01',100,{billingMonth:'2026-12',dueDate:'2026-12-03',status:'Pending',notes:'private internal note',serviceId:'design',serviceName:'Original design service',quantity:2,unitRate:50}),
    payment('First instalment','Partial payment','2026-12-06',25,{invoice:'INV-01',reference:'TX-123'}),
    payment('=1+1','One-time project','2026-12-06',20,{currency:'USD',status:'Pending'}),
    payment('Hidden expense','Expense','2026-12-06',77,{type:'Expense'}),
    payment('Another client charge','One-time project','2026-12-06',80,{clientId:'B'}),
  ]
  assert.deepEqual(f.parseWorkspace(JSON.stringify(workspace)),workspace)
  const individual=f.clientStatements(workspace,december,today,'A')
  const allClients=f.clientStatements(workspace,december,today)
  assert.deepEqual(individual[0].money.map(row=>[row.currency,row.closing]),[['INR',7500],['USD',2000]])
  assert.equal(allClients.length,2)
  const cash=f.cashSummary(workspace,december)
  assert.deepEqual(cash.get('INR'),{income:2500,expenses:7700,refunds:0})
  assert.equal(cash.has('USD'),false)
  const csv=f.statementCsv(individual,december)
  const print=f.printableStatement(individual,december)
  assert.match(csv,/"'=1\+1/)
  assert.match(csv,/"Closing balance","75"/)
  assert.match(print,/Example &amp; Partners/)
  assert.match(print,/size:A4/)
  const pdf=await f.statementPdf(individual,december)
  const pdfData=pdf.output()
  assert.match(pdfData,/%PDF-/)
  assert.match(pdfData,/Fijas Workspace/)
  assert.equal(pdf.getNumberOfPages(),2)
  const blob=await f.statementWorkbook(individual,december)
  const files=unzipSync(new Uint8Array(await blob.arrayBuffer()))
  const sheet=strFromU8(files['xl/worksheets/sheet1.xml'])
  const strings=files['xl/sharedStrings.xml']?strFromU8(files['xl/sharedStrings.xml']):sheet
  assert.match(strings,/Example &amp; Partners/)
  assert.match(sheet,/<v>75<\/v>/)
  assert.doesNotMatch(sheet,/<f>/)
  assert.match(f.statementCsv(allClients,december),/Other client/)
  assert.match(f.workspaceCsv(workspace,'payments'),/Original design service/)
  for(const exported of [csv,print,pdfData,strings])assert.match(exported,/Original design service/)
  for(const exported of [csv,print,pdfData,strings])assert.doesNotMatch(exported,/New catalog name/)
  for(const exported of [csv,print,pdfData,strings])assert.doesNotMatch(exported,/Hidden expense|Other client|private internal note/)
  if(process.env.FIJAS_EXPORT_TEST_ARTIFACTS==='1'){
    await mkdir('finance-test-output',{recursive:true})
    await writeFile('finance-test-output/fixture.pdf',Buffer.from(pdf.output('arraybuffer')))
    await writeFile('finance-test-output/fixture.xlsx',Buffer.from(await blob.arrayBuffer()))
  }
})

