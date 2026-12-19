import { defineConfig, loadEnv } from 'vite'
import { isBrowserKey } from './src/data/browserKey'

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'VITE_SUPABASE_')
  if (mode === 'demo' && Object.values(env).some(Boolean)) {
    throw new Error('The public demo must be built without Supabase configuration.')
  }
  for (const [name,value] of Object.entries(env)) {
    if (value && (/SECRET|SERVICE_ROLE/i.test(name) || value.startsWith('sb_secret_'))) {
      throw new Error('Only a Supabase publishable key belongs in the frontend environment.')
    }
  }
  if (env.VITE_SUPABASE_PUBLISHABLE_KEY && !isBrowserKey(env.VITE_SUPABASE_PUBLISHABLE_KEY.trim())) {
    throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY to the dedicated project publishable key.')
  }
  return mode === 'demo' ? {
    plugins: [{
      name: 'public-demo-html',
      transformIndexHtml(html) {
        return html
          .replace(/<link rel="manifest"[^>]*>/, '')
          .replace('<title>Fijas Workspace</title>', '<title>Fijas Workspace | Public demo</title>')
          .replace('</head>', '<meta http-equiv="Content-Security-Policy" content="connect-src \'self\'"></head>')
      },
    }],
  } : {}
})
