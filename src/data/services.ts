import { financeCurrencies, type Profile, type Service } from './model'

const defaultNames = [
  'Social Media Management','Poster Design','Video Editing','Video Shoot','Photography',
  'Meta Ads Management','Google Ads Management','Website Development','SEO',
  'Google Business Profile Management','Branding','Content Creation','Consultation','Other Services',
]

export const serviceNameKey = (name:string)=>name.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
export function serviceCatalog(profile:Profile):Service[] {
  const currency=financeCurrencies.find(code=>code===profile.currency)||'INR'
  return profile.services ?? defaultNames.map((name,index)=>({id:'default-service-'+(index+1),name,description:'',currency,archived:false}))
}

export function saveService(catalog:Service[],service:Service){
  const name=service.name.trim().replace(/\s+/g,' ')
  if(!name||name.length>100)throw Error('Enter a service name of 1 to 100 characters.')
  if(catalog.some(row=>row.id!==service.id&&serviceNameKey(row.name)===serviceNameKey(name)))throw Error('A service with this name already exists, including archived services.')
  if(!financeCurrencies.includes(service.currency))throw Error('Choose a supported currency.')
  if(service.description.trim().length>1000)throw Error('Keep the service description under 1,001 characters.')
  if(service.rate!==undefined&&(!Number.isFinite(service.rate)||service.rate<0||service.rate>999999999||Math.abs(service.rate*100-Math.round(service.rate*100))>0.0001))throw Error('Enter a valid default rate with up to two decimal places.')
  const item={...service,name,description:service.description.trim()}
  return catalog.some(row=>row.id===item.id)?catalog.map(row=>row.id===item.id?item:row):[...catalog,item]
}

export function serviceAmount(quantity:number,unitRate:number){
  const thousandths=Math.round(quantity*1000)
  const cents=Math.round(unitRate*100)
  if(!Number.isFinite(quantity)||quantity<=0||quantity>999999||Math.abs(quantity*1000-thousandths)>0.0001)throw Error('Enter a positive quantity with up to three decimal places.')
  if(!Number.isFinite(unitRate)||unitRate<0||unitRate>999999999||Math.abs(unitRate*100-cents)>0.0001)throw Error('Enter a unit rate with up to two decimal places.')
  const numerator=BigInt(thousandths)*BigInt(cents)
  const total=Number((numerator+500n)/1000n)
  if(!Number.isSafeInteger(total))throw Error('The service amount is too large.')
  return total/100
}
