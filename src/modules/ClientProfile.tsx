import { useState, type ReactNode } from 'react'
import { ChevronLeft, Pencil } from 'lucide-react'
import { Avatar } from '../components/ui'
import { money, type Client } from '../data/model'

const tabs = ['Tasks','Content Calendar','Campaigns','Payments','Notes'] as const
type ProfileTab = typeof tabs[number]

export function ClientProfile({client,currency,sections,onBack,onEdit}: {client:Client; currency:string; sections:Record<ProfileTab,ReactNode>; onBack():void; onEdit():void}) {
  const [active,setActive] = useState<ProfileTab>('Tasks')
  return <>
    <button className="text-button profile-back" onClick={onBack}><ChevronLeft size={16}/>All clients</button>
    <section className="panel client-profile">
      <div className="client-profile-top">
        <Avatar name={client.name} logo={client.logo} key={client.logo}/>
        <div className="client-profile-title"><h1>{client.name}</h1>{client.contact && <p className="muted">{client.contact}</p>}</div>
        <button className="secondary" onClick={onEdit}><Pencil size={15}/>Edit client</button>
      </div>
      <dl className="client-profile-details">
        <div><dt>Email</dt><dd>{client.email ? <a href={'mailto:'+client.email}>{client.email}</a> : 'Not set'}</dd></div>
        <div><dt>Phone</dt><dd>{client.phone ? <a href={'tel:'+client.phone}>{client.phone}</a> : 'Not set'}</dd></div>
        <div><dt>Monthly package</dt><dd>{money(client.package,client.currency||currency)}</dd></div>
        <div><dt>Services</dt><dd>{client.services || 'Not set'}</dd></div>
      </dl>
    </section>
    <div className="toggle profile-tabs" aria-label="Client profile sections">{tabs.map(tab=><button key={tab} aria-pressed={active===tab} onClick={()=>setActive(tab)}>{tab}</button>)}</div>
    <div className="client-profile-section" aria-label={active}>{sections[active]}</div>
  </>
}

