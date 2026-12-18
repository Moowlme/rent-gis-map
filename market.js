// Prices are advertised CNY per month. References are not charges to the tenant.
const buildingFees={
 '中南白马湖壹号':[2.25,'https://mfang.58.com/hz/xinfang/xq100469762/xiangqing/'],
 '隐龙湾':[1,'https://mfang.58.com/hz/xinfang/xq100692522/'],
 '冠山小区':[0.5,'https://hz.58.com/xinfang/xq100460270-fangjia.html'],
 '杨家墩悦府':[0.9,'https://mfang.58.com/hz/xinfang/xq103674164/fangjia/'],
 '中兴和园':[1.65,'https://www.haofangdp.com/fjdpbj/evaluation/existinghome/commdetail?id=71110478'],
 '三江阳光银座':[5.5,'https://m.haofangdp.com/SecondhouseCommunityDetail?hid=71109855'],
 '火炬小区':[1,'https://mfang.58.com/hz/xinfang/xq100463415/xiangqing/',2004],
 '博邑郡':[4.5,'https://mfang.58.com/hz/xinfang/xq100559417/fangjia/',2015],
 '金盛曼城':[1.18,'https://mfang.58.com/hz/xinfang/xq100465181/fangjia/',2011],
 '长江小区':[0.5,'https://mfang.58.com/hz/xinfang/xq100469144/fangjia/',2005]
}
const feeKeys=['water','power','parking','charging','property']
const money=n=>'¥'+Number(n.toFixed(2))
function median(numbers){
 const a=numbers.slice().sort((a,b)=>a-b)
 const k=Math.floor(a.length/2)
 return !a.length?null:a.length%2?a[k]:(a[k-1]+a[k])/2
}
function bounds(rows){
 if(!rows.length)return '暂无'
 const rents=rows.map(r=>r.rent)
 const [a,b]=[Math.min(...rents),Math.max(...rents)]
 return a===b?money(a):money(a)+' – '+money(b)
}
const market=new Map()
for(const [place,rent,rooms,area,id,date,utility,origin] of offers){
 if(!market.has(place))market.set(place,[])
 market.get(place).push({rent,rooms,area,id,date,utility,origin})
}
function getMarket(c,extra){
 const publicRows=c.custom?[]:market.get(c.p[2])||[]
 const ref=publicRows.find(r=>r.id===c.source[2])||publicRows[0]
 c.fee=c.custom?null:buildingFees[c.p[2]]
 const rooms=extra.rooms??ref?.rooms,area=extra.area??ref?.area,rent=extra.rent??ref?.rent
 const own=(extra.rent||extra.area||extra.rooms)&&rooms&&area&&rent
 const manual=own?[{rent,area,rooms,utility:extra.tariff||'',origin:'个人录入',date:'自填'}]:[]
 const rows=[...manual,...publicRows.filter(r=>!manual.length||r.rent!==rent||r.rooms!==rooms||r.area!==area)]
 c.all=rows.filter(r=>r.rent>0&&[1,2].includes(r.rooms)&&r.area>0&&r.area<=70)
 c.rows=c.all.filter(r=>(!$('rooms').value||r.rooms===+$('rooms').value)&&r.area<=+$('size').value
  &&(!$('civil').checked||r.utility==='民')&&(!$('recent').checked||!r.id||r.date>='2026-11-19'))
 c.rows.sort((a,b)=>a.rent-b.rent)
 c.ref=ref
 // Absence of a listing is not evidence of an unsuitable community.
 const needsListing=$('rooms').value||+$('size').value<70||$('civil').checked||$('recent').checked
 c.eligible=c.rows.length>0||(!c.all.length&&!needsListing)
 c.rent=median(c.rows.map(r=>r.rent))
 c.range=c.rows.length?bounds(c.rows):'待核实'
 c.civil=c.rows.filter(r=>r.utility==='民').length
 c.extra=extra
 c.costReady=feeKeys.every(k=>Number.isFinite(extra[k]))
 const costs=c.rows.map(r=>r.rent+(extra.water??0)+(extra.power??0)+(extra.parking??0)+(extra.charging??0)+(extra.property??0)*r.area)
 c.cost=median(costs)
 c.hasFees=feeKeys.some(k=>Number.isFinite(extra[k]))
 c.roomLabel=c.rows.length?[1,2].filter(k=>c.rows.some(r=>r.rooms===k)).join('、')+'室':'待核实'
 c.parking=extra.facility||'待核实'
}
function sourcePanel(c){
 const rows=c.rows
 const info=[1,2].map(k=>{
  const set=rows.filter(r=>r.rooms===k)
  return set.length?'<section><b>'+k+' 室 · '+set.length+' 条</b><span>'+money(median(set.map(r=>r.rent)))+' <small>中位</small></span><small>'+bounds(set)+'</small></section>':''
 }).join('')
 return '<h3>整租挂牌 · '+rows.length+' 条</h3>'+(rows.length?
 '<div class="rentStudy"><section><strong>'+money(c.rent)+'/月</strong><b>'+bounds(rows)+'</b></section>'+info+'</div>'+
 '<p>中位数与最低–最高价按当前户型、面积、日期和水电条件计算。'+(rows.length<3?'样本不足 3 条，谨慎比较。':'')+'民水民电标注 '+c.civil+' 条，其他未确认。</p>'+
 '<details class="listings"><summary>逐条查看面积、更新日期与来源</summary>'+rows.map(r=>
 '<div><section><b>'+money(r.rent)+'</b><span>'+r.rooms+'室 · '+r.area+'㎡</span>'+(r.id?'<a href="https://hz.zu.anjuke.com/fangyuan/'+r.id+'" target="_blank" rel="noopener noreferrer">安居客 ↗</a>':'自填')+'</section><small>'+esc(r.origin)+' · '+r.date+' · '+(r.utility==='民'?'标注民水民电':r.utility==='商'?'标注商水商电':'水电待核')+'</small></div>').join('')+'</details>':'<p class="unverified">租金待核实 · 暂无符合条件的小户型整租样本。仅按已知指标评分，尚未确认有适合 1–2 人的房源。</p>')
}
function costForm(c,e,fields,field){
 const extra=s.details[c.id]??={}
 const title=document.createElement('div')
 title.innerHTML='<h3>每月额外支出</h3><p>按当前小区统一估算。费用由房东承担或已含在租金中请填 0，未知留空。水电可按过去账单估算。</p>'
 e.append(title)
 const selects=[]
 function pick(text,key,options){
  const label=document.createElement('label'),select=document.createElement('select')
  label.className='costRow';label.textContent=text
  for(const [v,t] of options)select.add(new Option(t,v))
  select.value=extra[key]||''
  selects.push([key,select]);label.append(select);e.append(label)
 }
 pick('自填房源的水电','tariff',[['','待核实'],['民','民水民电'],['商','商水商电']])
 pick('电瓶车设施','facility',[['','待核实'],['可停可充','可停可充'],['只能停车','只能停车'],['无法停车','无法停车']])
 const preview=document.createElement('p')
 const inputs={}
 for(const [name,k] of [['水费 / 月','water'],['电费 / 月','power'],['电瓶车停车 / 月','parking'],['充电 / 月','charging'],['物业单价 / ㎡ / 月','property']]){
  field(name+'（元）',k,extra,10000,0,'待核实')
  const input=fields.at(-1)[1]
  input.step='0.01';input.name=k;inputs[k]=input
 }
 if(c.fee){
  const p=document.createElement('p')
  p.innerHTML='<a target="_blank" rel="noopener" href="'+c.fee[1]+'">小区参考单价 '+money(c.fee[0])+'/㎡/月 ↗</a>　<button type="button">按此试算</button>'
  p.querySelector('button').onclick=()=>{inputs.property.value=c.fee[0];update()}
  e.append(p)
 }
 function update(){
  const nums=feeKeys.map(k=>inputs[k].value===''?null:+inputs[k].value)
  const [w,l,p,q,rate]=nums
  const total=median(c.rows.map(r=>r.rent+w+l+p+q+rate*r.area))
  preview.textContent=total===null?'尚无匹配的租金样本':(nums.includes(null)?'已知月支出中位数 ':'预计月支出中位数 ')+money(total)+(nums.includes(null)?' · 仍有 '+nums.filter(v=>v===null).length+' 项待核':'')+'。按已保存的房源试算。'
 }
 Object.values(inputs).forEach(input=>input.oninput=update)
 preview.className='metrics';e.append(preview);update()
 return ()=>{for(const [key,el] of selects)extra[key]=el.value}
}
