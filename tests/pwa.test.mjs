import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'

test('install manifest ships the declared icon sizes', async () => {
  const manifest=JSON.parse(await readFile('public/manifest.webmanifest','utf8'))
  assert.equal(manifest.display,'standalone')
  assert.equal(manifest.start_url,'/')
  for(const icon of manifest.icons) {
    const png=await readFile('public'+icon.src)
    assert.equal(png.toString('ascii',12,16),'IHDR')
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),icon.sizes)
  }
  assert.ok(manifest.icons.some(icon=>icon.purpose.includes('maskable')))
})

test('worker fetches online navigations and caches only the offline notice',async()=>{
  const hooks=new Map(), added=[]
  let offline=false
  const fallback=new Response('Offline')
  const origin='https://fijas-workspace.example'
  runInNewContext(await readFile('public/sw.js','utf8'),{
    self:{location:{origin},addEventListener:(name,fn)=>hooks.set(name,fn)},
    caches:{open:async()=>({add:async url=>added.push(url),match:async()=>fallback})},
    fetch:async()=>{if(offline)throw new Error('Offline');return new Response('Live')},
    URL,Response,
  })
  let install
  hooks.get('install')({waitUntil:promise=>{install=promise}})
  await install
  assert.deepEqual(added,['/offline.html'])
  for(const request of [
    {method:'GET',mode:'cors',url:'https://project.supabase.co/rest/v1/tasks'},
    {method:'POST',mode:'cors',url:origin+'/some-write'},
    {method:'GET',mode:'cors',url:origin+'/assets/index.js'},
  ]) hooks.get('fetch')({request,respondWith:()=>assert.fail('Unexpected interception')})
  for(const expected of ['Live','Offline']) {
    let response
    hooks.get('fetch')({request:{method:'GET',mode:'navigate',url:origin+'/'},respondWith:promise=>{response=promise}})
    assert.equal(await (await response).clone().text(),expected)
    offline=true
  }
})
