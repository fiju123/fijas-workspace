import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { type Session, type SupabaseClient } from '@supabase/supabase-js'
import { Mail } from 'lucide-react'
import { readAuthLink } from '../data/authLink'

type Mode = 'login'|'register'|'forgot'|'reset'
type Status = {session:Session|null; recovery:boolean; message:string}
const minimumPassword = 12
const redirects = location.origin + location.pathname
const recoveryMarker = 'fijas-active-password-recovery'
const pendingLinks = new WeakMap<SupabaseClient,Promise<Status>>()

function startAuth(client:SupabaseClient) {
  let pending = pendingLinks.get(client)
  if (!pending) {
    pending = (async()=>{
      const {code,tokenHash,recovery,failed,clean} = readAuthLink(location.href)
      if (code || (tokenHash && recovery) || failed) {
        history.replaceState(null,'',clean)
        const result = code ? await client.auth.exchangeCodeForSession(code) : tokenHash && recovery
          ? await client.auth.verifyOtp({token_hash:tokenHash,type:'recovery'}) : null
        if (result?.data.session && !result.error) {
          if(recovery)sessionStorage.setItem(recoveryMarker,result.data.session.user.id)
          else sessionStorage.removeItem(recoveryMarker)
          return {session:result.data.session,recovery,message:''}
        }
        const {data} = await client.auth.getSession()
        return {session:data.session,recovery:false,message:'This email link is expired or unavailable. Request a new link.'}
      }
      const {data,error} = await client.auth.getSession()
      return {session:data.session,recovery:!!data.session && sessionStorage.getItem(recoveryMarker)===data.session.user.id,message:error?'Could not restore sign-in. Please sign in again.':''}
    })()
    pendingLinks.set(client,pending)
  }
  return pending
}

export function AuthGate({client,children}: {client:SupabaseClient; children(session:Session, logout:()=>Promise<void>):ReactNode}) {
  const [session,setSession] = useState<Session|null>(null)
  const [mode,setMode] = useState<Mode>('login')
  const [ready,setReady] = useState(false)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [confirm,setConfirm] = useState('')
  const [working,setWorking] = useState(false)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  useEffect(()=>{
    let active=true
    const {data:{subscription}} = client.auth.onAuthStateChange((event,next)=>{
      if(!active)return
      setSession(next)
      if(event==='PASSWORD_RECOVERY')setMode('reset')
      if(event==='SIGNED_OUT'){sessionStorage.removeItem(recoveryMarker);setMode('login');setPassword('');setConfirm('')}
    })
    startAuth(client).then(result=>{
      if(!active)return
      setSession(result.session)
      if(result.recovery)setMode('reset')
      setError(result.message)
    }).catch(()=>{if(active)setError('Could not connect to Supabase. Try signing in again.')})
      .finally(()=>{if(active)setReady(true)})
    return()=>{active=false;subscription.unsubscribe()}
  },[client])

  function switchMode(next:Mode) {
    setMode(next);setError('');setMessage('');setPassword('');setConfirm('')
  }
  async function logout() {
    const {error} = await client.auth.signOut({scope:'local'})
    if(error)throw new Error('Could not sign out. Try again.')
  }
  async function submit(event:FormEvent) {
    event.preventDefault()
    setError('');setMessage('')
    if (mode==='reset' && password!==confirm) {setError('The passwords must match.');return}
    setWorking(true)
    try {
      if(mode==='login'){
        const result=await client.auth.signInWithPassword({email:email.trim(),password})
        if(result.error)throw new Error('Sign-in failed. Check your email and password and confirm your email if required.')
        setPassword('')
      } else if(mode==='register'){
        const result=await client.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:redirects}})
        if(result.error)throw new Error('Could not create an account. Check your email or contact the workspace administrator.')
        switchMode('login')
        if(!result.data.session)setMessage('Check your email for a confirmation link.')
      } else if(mode==='forgot'){
        const result=await client.auth.resetPasswordForEmail(email.trim(),{redirectTo:redirects+'?recovery=1'})
        if(result.error)throw new Error('Could not send a reset link. Check the address and try again later.')
        setMessage('If this address has an account, check your inbox for a password reset link.')
      } else {
        if(!session)throw new Error('Open a fresh password reset link from your email.')
        const result=await client.auth.updateUser({password})
        if(result.error)throw new Error('Could not update the password. Request a new reset link and try again.')
        await logout()
        switchMode('login')
        setMessage('Password updated. Sign in with your new password.')
      }
    } catch(err) {
      setError(err instanceof Error ? err.message : 'Authentication is temporarily unavailable.')
    } finally {setWorking(false)}
  }

  if (ready && session && mode!=='reset') return children(session,logout)
  const titles = {login:'Sign in',register:'Create an account',forgot:'Reset your password',reset:'Choose a new password'}
  return <main className="auth-shell"><section className="panel auth-card">
    <div className="auth-brand"><span className="brand-icon"><span/><span/><span/><span/></span><span>Fijas Workspace</span></div>
    {!ready ? <p role="status">Checking sign-in...</p> : <>
      <h1>{titles[mode]}</h1>
      <form onSubmit={submit} className="auth-form form-grid">
        {mode!=='reset' && <label className="full">Email<input type="email" autoComplete="email" value={email} required onChange={e=>setEmail(e.target.value)}/></label>}
        {mode!=='forgot' && <label className="full">Password<input type="password" autoComplete={mode==='login'?'current-password':'new-password'} value={password} required minLength={mode==='login'?undefined:minimumPassword} onChange={e=>setPassword(e.target.value)}/></label>}
        {mode==='reset' && <label className="full">Confirm password<input type="password" autoComplete="new-password" value={confirm} required minLength={minimumPassword} onChange={e=>setConfirm(e.target.value)}/></label>}
        {mode==='forgot' && <p className="muted full">Open the link on the same browser where you requested it.</p>}
        {error && <p role="alert" className="form-error full">{error}</p>}
        {message && <p role="status" className="muted full">{message}</p>}
        <button className="primary full" disabled={working}>{mode==='forgot'?<><Mail size={16}/>Send reset link</>:mode==='reset'?'Save password':titles[mode]}</button>
      </form>
      <div className="auth-links">{mode==='login' ? <><button className="text-button" onClick={()=>switchMode('forgot')}>Forgot password?</button><button className="text-button" onClick={()=>switchMode('register')}>Create an account</button></> :
        mode==='reset' ? <button className="text-button" disabled={working} onClick={()=>void logout().catch(err=>setError(err.message))}>Cancel password reset</button> :
        <button className="text-button" onClick={()=>switchMode('login')}>Back to sign in</button>}</div>
    </>}
  </section></main>
}
