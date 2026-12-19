export function readAuthLink(href:string) {
  const clean = new URL(href)
  const params = clean.searchParams
  const code = params.get('code')
  const type = params.get('type')
  const tokenHash = params.get('token_hash')
  const recovery = params.get('recovery')==='1' || type==='recovery'
  const failed = params.has('error_code') || params.has('error')
  for (const name of ['code','token_hash','type','recovery','error','error_code','error_description']) params.delete(name)
  return {code,tokenHash,recovery,failed,clean}
}
