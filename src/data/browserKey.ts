export function isBrowserKey(key: string) {
  if (key.startsWith('sb_publishable_')) return true
  try {
    const [header,payload,signature,...extra] = key.split('.')
    return !extra.length && !!header && !!signature && JSON.parse(atob(payload.replaceAll('-','+').replaceAll('_','/'))).role==='anon'
  } catch {
    return false
  }
}
