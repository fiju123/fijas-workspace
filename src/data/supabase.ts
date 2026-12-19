import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { parseWorkspace, type WorkspaceRepository } from './repository'
import type { Workspace } from './model'

import { isBrowserKey } from './browserKey'

function configuration() {
  if (import.meta.env.MODE === 'demo') return {client:null,error:''}
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url && !key) return {client:null,error:''}
  try {
    if (!url || !key || !isBrowserKey(key)) throw new Error()
    const endpoint = new URL(url)
    const loopback = ['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname)
    if ((!loopback && (endpoint.protocol!=='https:' || !endpoint.hostname.endsWith('.supabase.co'))) || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) throw new Error()
    return {client:createClient(endpoint.origin,key,{auth:{flowType:'pkce',detectSessionInUrl:false}}),error:''}
  } catch {
    return {client:null,error:'Check the Fijas Workspace Supabase URL and publishable key in .env.local.'}
  }
}

export const supabaseConfig = configuration()

export class WorkspaceConflict extends Error {}

export function supabaseRepository(client: SupabaseClient, owner: string): WorkspaceRepository {
  let revision: number | undefined
  return {
    async load() {
      const {data,error} = await client.rpc('fijas_load_workspace',{expected_owner:owner})
      if (error) throw new Error(error.code==='PGRST202'
        ? 'The Fijas Workspace database migration has not been applied.'
        : 'Could not reach your cloud workspace. Check your connection and sign-in.')
      if (!data || !Number.isSafeInteger(data.revision)) throw new Error('The cloud workspace returned an invalid revision.')
      const workspace = parseWorkspace(JSON.stringify(data.workspace))
      revision = data.revision
      return workspace
    },
    async save(workspace: Workspace) {
      if (revision===undefined) throw new Error('Load your cloud workspace before saving changes.')
      if (workspace.sample || workspace.sampleRecords?.length) throw new Error('Review and separate sample data before uploading.')
      const {data,error} = await client.rpc('fijas_save_workspace',{
        expected_owner:owner,expected_revision:revision,document:workspace,
      })
      if (error?.code==='40001') throw new WorkspaceConflict('Another device saved changes. Your changes were not written. Try again.')
      if (error || !Number.isSafeInteger(data)) throw new Error('Could not confirm the cloud save. Check your connection and refresh before trying again.')
      revision = data
    },
  }
}

