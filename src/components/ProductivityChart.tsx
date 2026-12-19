import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function ProductivityChart({data}: {data: {label:string; count:number}[]}) {
  return <ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{top:8,right:8,bottom:0,left:-20}}>
    <defs><linearGradient id="productivityFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7364f5" stopOpacity={.26}/><stop offset="100%" stopColor="#7364f5" stopOpacity={.025}/></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4"/>
    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:12}} tickMargin={10} minTickGap={18}/>
    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{fill:'var(--muted)',fontSize:12}} domain={[0,(max:number)=>Math.max(4,max)]}/>
    <Tooltip contentStyle={{border:'1px solid var(--line)', borderRadius:10, background:'var(--surface)', color:'var(--text)'}} itemStyle={{color:'var(--accent-text)'}} formatter={(value)=>[value,'Completed']}/>
    <Area type="monotone" dataKey="count" stroke="#7364f5" strokeWidth={2.7} fill="url(#productivityFill)" dot={{r:3,fill:'#7364f5',stroke:'var(--surface)',strokeWidth:1.4}} activeDot={{r:5}} isAnimationActive={false}/>
  </AreaChart></ResponsiveContainer>
}
