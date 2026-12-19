import { defineConfig, loadEnv } from 'vite'
import { isBrowserKey } from './src/data/browserKey'

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'VITE_SUPABASE_')
  for (const [name,value] of Object.entries(env)) {
    if (value && (/SECRET|SERVICE_ROLE/i.test(name) || value.startsWith('sb_secret_'))) {
      throw new Error('Only a Supabase publishable key belongs in the frontend environment.')
    }
  }
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY && !isBrowserKey(env.VITE_SUPABASE_PUBLISHABLE_KEY.trim())) {
    throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY to the dedicated project publishable key.')
  }
  return {}
})
