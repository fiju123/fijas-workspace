import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const tables=['settings','clients','tasks','subtasks','recurring_tasks','content_calendar','campaigns','payments','expenses','notes','notifications']
const a='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
const b='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
const empty=()=>({version:1,sample:false,sampleRecords:[],profile:{name:'Fijas',email:'',currency:'INR',theme:'light'},clients:[],tasks:[],content:[],campaigns:[],payments:[],notes:[]})

test('invoice storage migration makes objects private and isolates owners',async()=>{
  const db=new PGlite()
  try{
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create schema storage;
      create function auth.uid() returns uuid language sql stable as
        'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
      create function storage.foldername(text) returns text[] language sql immutable as
        'select string_to_array($1,''/'')';
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth,storage to anon,authenticated;
      grant select,insert,delete on storage.objects to anon,authenticated;
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/202612070002_vendor_attachments.sql',import.meta.url),'utf8'))
    const key='fijas-vendor-invoices'
    const config=(await db.query('select public,file_size_limit from storage.buckets where id=$1',[key])).rows[0]
    assert.deepEqual(config,{public:false,file_size_limit:5242880})
    async function login(user){
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user||''])
      await db.exec(user?'set role authenticated':'set role anon')
    }
    const insert=(owner)=>db.query('insert into storage.objects values($1,$2)',[key,owner+'/invoice.pdf'])
    await login(a)
    await insert(a)
    await assert.rejects(insert(b),{code:'42501'})
    assert.equal((await db.query('select name from storage.objects')).rows.length,1)
    await login(b)
    assert.equal((await db.query('select name from storage.objects')).rows.length,0)
    assert.equal((await db.query('delete from storage.objects returning name')).rows.length,0)
    await login(null)
    assert.equal((await db.query('select name from storage.objects')).rows.length,0)
  }finally{await db.close()}
})
const populated=()=>{
  const workspace=empty()
  workspace.profile.services=[{id:'design',name:'Design',description:'Synthetic',currency:'AED',rate:40,archived:false}]
  workspace.profile.vendorData={vendors:[{id:'test-vendor',name:'Synthetic vendor',bank:'private'}],categories:[],invoices:[]}
  const clientId='client'
  workspace.clients.push({id:clientId,name:'Test client',logo:'',contact:'',email:'',phone:'',package:1200,services:'SEO'})
  workspace.tasks.push({
    id:'task',title:'Plan content',clientId,start:'',due:'2027-01-03',priority:'High',status:'Pending',description:'',notes:'',
    completedAt:'',repeat:'Daily',reminder:'2027-01-02T12:00',reminderDismissed:false,
    vendorWork:{vendorId:'test-vendor',serviceId:'design',assigned:'2027-01-01',description:'Design',cost:20,currency:'AED',status:'Submitted'},
    subtasks:[{id:'step',title:'Write brief',done:false}],checklist:[{id:'check',title:'Review',done:true}],
  })
  workspace.tasks.push({id:'task2',title:'Follow up',clientId,start:'',due:'2027-01-04',priority:'Medium',status:'Review',description:'',notes:'',completedAt:'',repeat:'Does not repeat',reminder:'',reminderDismissed:false,subtasks:[],checklist:[]})
  workspace.content.push({id:'post',title:'Carousel',clientId,date:'2027-01-03',platform:'Instagram',type:'Carousel',status:'Approved',notes:''})
  workspace.campaigns.push({id:'ad',title:'Ad test',clientId,platform:'Google',budget:1500,spend:100,impressions:1000,clicks:50,leads:3,revenue:200,status:'Active'})
  workspace.payments.push({id:'income',title:'Retainer',clientId,date:'2027-01-04',type:'Income',amount:1200,status:'Pending',dueDate:'2027-01-08',paidAt:''})
  workspace.payments.push({id:'expense',title:'Software',clientId,date:'2027-01-02',type:'Expense',amount:150,status:'Paid',paidAt:'2027-01-02',vendorId:'test-vendor'})
  workspace.payments.push({id:'partial',title:'First instalment',clientId,date:'2027-01-03',type:'Income',kind:'Partial payment',amount:80,status:'Paid',paidAt:'2027-01-03',currency:'AED',billingMonth:'2027-01',method:'Bank transfer',reference:'TEST-001',invoice:'INV-001',notes:'Synthetic test',serviceId:'design',serviceName:'Design',quantity:2,unitRate:40})
  workspace.notes.push({id:'note',title:'Kickoff',clientId,date:'2027-01-01',type:'Meeting Notes',body:'Discuss deliverables'})
  return workspace
}

test('cloud schema round-trips all modules, isolates two users, and rejects conflicts atomically',async()=>{
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as
      'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
      grant usage on schema auth to anon,authenticated;
      grant execute on function auth.uid() to anon,authenticated;
      insert into auth.users values ('${a}'),('${b}');
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/202612060001_workspace.sql',import.meta.url),'utf8'))
    const policyTable=(await db.query('select relname from pg_class where relrowsecurity')).rows.map(row=>row.relname)
    assert.ok(tables.every(table=>policyTable.includes(table)))
    async function login(user) {
      await db.exec('reset role')
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user || ''])
      await db.exec(user?'set role authenticated':'set role anon')
    }
    const load=async owner=>(await db.query('select public.fijas_load_workspace($1) value',[owner])).rows[0].value
    const save=async(owner,revision,data)=>(await db.query('select public.fijas_save_workspace($1,$2,$3) value',[owner,revision,JSON.stringify(data)])).rows[0].value
    await login(null)
    await assert.rejects(load(a),{code:'42501'})
    await assert.rejects(save(a,0,populated()),{code:'42501'})
    for(const table of tables) await assert.rejects(db.query('select * from public.'+table),{code:'42501'})
    await login(a)
    assert.deepEqual(await load(a),{revision:0,workspace:empty()})
    const source=populated()
    assert.equal(Number(await save(a,0,source)),1)
    assert.deepEqual(await load(a),{revision:1,workspace:source})
    assert.equal((await db.query('select * from public.subtasks')).rows.length,2)
    const rows={}
    for(const table of tables) rows[table]=(await db.query('select * from public.'+table)).rows[0]
    await login(b)
    assert.deepEqual(await load(b),{revision:0,workspace:empty()})
    await assert.rejects(load(a),{code:'42501'})
    await assert.rejects(save(a,1,source),{code:'42501'})
    for(const table of tables) {
      assert.deepEqual((await db.query('select * from public.'+table)).rows,[])
      assert.equal((await db.query('update public.'+table+' set user_id=$1 where user_id=$2',[b,a])).affectedRows,0)
      assert.equal((await db.query('delete from public.'+table+' where user_id=$1',[a])).affectedRows,0)
      const columns=Object.keys(rows[table])
      const values=columns.map(c=>typeof rows[table][c]==='object' ? JSON.stringify(rows[table][c]):rows[table][c])
      await assert.rejects(db.query('insert into public.'+table+' ('+columns.join(',')+') values ('+columns.map((_,i)=>'$'+(i+1)).join(',')+')',values),{code:'42501'})
    }
    const other=populated()
    other.clients[0].name='Second owner, same client ID'
    assert.equal(Number(await save(b,0,other)),1)
    await login(a)
    assert.deepEqual(await load(a),{revision:1,workspace:source})
    await assert.rejects(db.query('update public.clients set user_id=$1',[b]),{code:'42501'})
    await assert.rejects(save(a,0,empty()),{code:'40001'})
    const invalid=populated()
    invalid.clients.push(invalid.clients[0])
    await assert.rejects(save(a,1,invalid),{code:'22023'})
    const partiallyInvalid=populated()
    partiallyInvalid.clients[0].name='Must be rolled back'
    delete partiallyInvalid.tasks[0].subtasks[0].id
    await assert.rejects(save(a,1,partiallyInvalid),{code:'23502'})
    assert.deepEqual(await load(a),{revision:1,workspace:source})
    const edited=populated()
    edited.profile.currency='AED'
    edited.profile.services[0].name='Updated design'
    edited.profile.services[0].archived=true
    edited.clients[0].name='Updated account'
    edited.tasks[0].subtasks=[]
    edited.tasks[0].repeat='Monthly'
    edited.tasks[0].reminderDismissed=true
    edited.content[0].status='Published'
    edited.campaigns[0].spend=777
    edited.payments[0].status='Paid'
    edited.payments[0].paidAt='2027-01-05'
    edited.payments[1].amount=185
    edited.notes[0].body='Approved plan'
    assert.equal(Number(await save(a,1,edited)),2)
    assert.deepEqual(await load(a),{revision:2,workspace:edited})
    assert.equal(Number(await save(a,2,empty())),3)
    for(const table of tables.filter(t=>t!=='settings'))assert.deepEqual((await db.query('select * from public.'+table)).rows,[])
    await login(b)
    assert.deepEqual(await load(b),{revision:1,workspace:other})
  } finally {await db.close()}
})
