'use strict'
const $=id=>document.getElementById(id),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const defaults=()=>[['骑行时间',35],['月租',25],['靠近地铁',15],['生活配套',15],['房龄',10]]
const s=JSON.parse(localStorage.rentGIS||'null')||{weights:defaults(),places:[],scores:{},layers:{}}
s.saved??=[]
s.details??={}
if(JSON.stringify(s.weights)==='[["骑行时间",85],["靠近地铁",15]]'&&!s.version)s.weights=defaults()
s.version=2
const paths={
 add:'M12 5v14M5 12h14',info:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 11v6m0-10v.2',
 search:'M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0M15 15l6 6',
 star:'M12 2l3 6.6 7 .8-5 5 .9 7-5.9-3.2-6 3.2 1-7-5-5 7-.8Z',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2',
 layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
 reset:'M3 11a9 9 0 1 1 2 7M3 4v7h7',bike:'M9 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M23 16a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 16l4-8h7l-4 8H5M7 5h4m3-2h2l3 13',
 station:'M5 16V6Q5 3 9 3H15Q19 3 19 6V16Q19 18 17 18H7Q5 18 5 16ZM5 11H19M8 14v.6m8-.6v.6M9 18l-3 3m9-3 3 3',
 building:'M3 21h18M5 21V3h10v18M15 9h4v12M9 7h2m-2 4h2m-2 4h2'
}
const icon=n=>'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const save=()=>localStorage.rentGIS=JSON.stringify(s)
const ll=([x,y])=>[y,x],dist=(a,b)=>Math.hypot((a[0]-b[0])*96300,(a[1]-b[1])*111000)
const map=L.map('map',{preferCanvas:true}),groups={},nodes=new Map()
const colors=['#009a77','#da9d28','#d9694c','#007c70','#4750bb','#ac4686','#577585','#ce4854']
const names=['10 分钟','15 分钟','20 分钟','小区','运营地铁站','生活配套','骑行路网','信号灯']
const auto=['骑行时间','靠近地铁','购物便利','月租','房龄','生活配套'],preset=[...auto,'租金满意度','居住品质','停车充电','环境舒适度']
let data,candidates,origin,mode,selected,ranking=[],route=L.layerGroup().addTo(map),marker
let removed=[],onlyFav=false
const startPoint=[120.182624,30.142389]
const palette=['#0b8670','#5279bd','#db9d39','#8e73b5','#5e9faa','#d5745f']
$('bands').innerHTML=names.slice(0,3).map((n,i)=>'<span><i style="background:'+colors[i]+'"></i>'+n+'</span>').join('')
$('help').onclick=()=>$('about').showModal()
$('layerBtn').onclick=()=>{$('layers').hidden=!$('layers').hidden}
$('restore').onclick=()=>{delete s.point;save();compute();$('home').click()}
$('fav').onclick=()=>{onlyFav=!onlyFav;$('fav').classList.toggle('active',onlyFav);if(candidates)render()}
map.createPane('fallback').style.zIndex=150
map.createPane('areaPane').style.zIndex=350
map.setView(ll(s.point||startPoint),13)
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · ODbL'})
map.attributionControl.addAttribution(tiles.options.attribution)
const baseLabel=document.createElement('label')
baseLabel.innerHTML='<input type="checkbox">原始底图（含在建标注）'
baseLabel.firstChild.onchange=e=>{if(e.target.checked)tiles.addTo(map);else tiles.remove()}
for(const i of [6,2,1,0,7,5,4,3]){
 groups[i]=L.layerGroup()
 if(s.layers[i]??(i<5))groups[i].addTo(map)
}
names.forEach((name,i)=>{
 const label=document.createElement('label')
 label.innerHTML='<input type="checkbox" '+(map.hasLayer(groups[i])?'checked':'')+'><i style="background:'+colors[i]+'"></i>'+name
 label.firstChild.onchange=e=>{
  s.layers[i]=e.target.checked
  if(s.layers[i])groups[i].addTo(map);else groups[i].remove()
  if(i<3)$('bands').children[i].hidden=!s.layers[i]
  save()
 }
 if(i<3)$('bands').children[i].hidden=!map.hasLayer(groups[i])
 $('layers').append(label)
})
$('layers').append(baseLabel)
function closest(p,items,coord=x=>x){
 let d=Infinity,v
 for(const a of items){
  const m=dist(p,coord(a))
  if(m<d){d=m;v=a}
 }
 return [v,d]
}
function build(){
 const backdrop={pane:'fallback',interactive:false,stroke:false,fillOpacity:1}
 for(const [water,pts] of data.landscape)L.polygon(pts.map(ll),{...backdrop,fillColor:water?'#bddfe8':'#d6e6cf'}).addTo(map)
 L.polyline(data.roads.map(r=>r[1].map(ll)),{pane:'fallback',color:'white',weight:3,interactive:false}).addTo(map)
 if(!data.metro.length)throw Error('地铁运营清单不匹配')
 const lights=new Set(data.lights.map(String))
 for(const [one,pts,ids] of data.roads){
  let prev
  pts.forEach((p,i)=>{
   if(!nodes.has(ids[i]))nodes.set(ids[i],{p,edges:[],delay:lights.has(String(p))?15:0})
   const v=nodes.get(ids[i])
   if(prev){
    const m=dist(v.p,prev.p)
    v.edges.push([prev,m])
    if(!one)prev.edges.push([v,m])
   }
   prev=v
  })
 }
 L.polyline(data.roads.map(r=>r[1].map(ll)),{color:colors[6],weight:1,interactive:false}).addTo(groups[6])
 const streets=L.layerGroup().addTo(map)
 function labelStreets(){
  streets.clearLayers()
  if(map.hasLayer(tiles))return
  const points=[]
  for(const p of data.roadLabels){
   if(!map.getBounds().contains(ll(p)))continue
   const pos=map.latLngToContainerPoint(ll(p))
   if(points.some(q=>Math.abs(q.x-pos.x)<115&&Math.abs(q.y-pos.y)<60))continue
   points.push(pos)
   L.marker(ll(p),{pane:'shadowPane',interactive:false,icon:L.divIcon({className:'street',html:esc(p[2]),iconSize:[100,18]})}).addTo(streets)
  }
 }
 labelStreets()
 map.on('moveend',labelStreets)
 tiles.on('add remove',labelStreets)
 const labels=L.layerGroup()
 for(const p of data.metro){
  L.marker(ll(p),{interactive:false,icon:L.divIcon({className:'metroLabel',html:esc(p[2]),iconAnchor:[-9,9],iconSize:[110,18]})}).addTo(labels)
 }
 function labelMetro(){
  if(map.getZoom()>=14&&map.hasLayer(groups[4]))labels.addTo(map)
  else labels.remove()
 }
 map.on('zoomend',labelMetro)
 groups[4].on('add remove',labelMetro)
 for(const [i,items] of [[4,data.metro],[5,data.poi],[7,data.lights]]){
  for(const p of items)L.circleMarker(ll(p),{radius:i===4?7:4,color:'white',weight:1.5,fillColor:colors[i],fillOpacity:1}).bindTooltip(esc(p[2]||'信号灯')).addTo(groups[i])
 }
 compute()
}
function snap(p){return closest(p,nodes.values(),a=>a.p)}
function compute(){
 if(!data)return
 const speed=Number($('speed').value)/3.6,point=s.point||startPoint
 const [root,offset]=snap(point)
 origin=point
 if(marker)marker.remove()
 marker=L.marker(ll(point),{icon:L.divIcon({className:'work',html:icon('building'),iconSize:[36,36]}),zIndexOffset:1000}).bindTooltip(s.point?'自选终点':'先临三维 D 座 · 门口估算点').addTo(map)
 $('destination').textContent=s.point?'自选通勤终点':'先临三维 D 座'
 $('restore').hidden=!s.point
 $('locationText').textContent=s.point?point.map(x=>x.toFixed(5)).join(', '):'沿山孔路 111 号 · 门口估算点'
 for(const v of nodes.values()){v.t=Infinity;v.next=null}
 const queue=Array.from({length:12001},()=>[])
 root.t=Math.round(offset/speed*10)
 queue[root.t]?.push(root)
 for(let t=0;t<queue.length;t++){
  for(const v of queue[t]){
   if(t!==v.t)continue
   for(const [u,m] of v.edges){
    const cost=t+Math.max(1,Math.round((m/speed+v.delay)*10))
    if(cost<u.t&&cost<=12000){u.t=cost;u.next=v;queue[cost].push(u)}
   }
  }
 }
 const lines=[[],[],[]],reachable=[]
 for(const v of nodes.values())if(v.t<=12000){
  reachable.push(v)
  for(const [u,m] of v.edges){
   const t=v.t+10*(m/speed+v.delay)
   if(t<=12000)lines[t<=6000?0:t<=9000?1:2].push([ll(v.p),ll(u.p)])
  }
 }
 for(let i=2;i>=0;i--){
  groups[i].clearLayers()
  for(const [weight,opacity] of [[1.5,.44]])L.polyline(lines[i],{color:colors[i],weight,opacity,interactive:false}).addTo(groups[i])
 }
 drawAreas(reachable,speed)
 candidates=[];removed=[]
 for(const p of [...data.homes,...s.places]){
  const [v,d]=snap(p)
  const t=(v.t/10+d/speed)/60
  if(t>20||d>800)continue
  const [station,m]=closest(p,data.metro),[,shop]=closest(p,data.shops)
  const custom=s.places.includes(p),kind=custom?'住宅':classify(p[2])
  if(!['住宅','公寓'].includes(kind)){removed.push([p[2],kind]);continue}
  const nearby=['购物','餐饮','医疗','休闲'].map(k=>[k,...closest(p,data.poi.filter(a=>a[3]===k))])
  const amenity=nearby.reduce((sum,[,,meters])=>sum+25*Math.pow(.5,meters/1000),0)
  candidates.push({p,v,t,d,station,m,id:p.join('|'),kind,nearby,amenity,custom,source:custom?[]:samples[p[2]]??[],values:[Math.min(100,115-t*3),100*Math.exp(-m/1800),Math.max(0,100-shop/15)]})
 }
 selected=null
 route.clearLayers()
 $('hint').textContent=reachable.length?'':'附近路网不可达，请重新校准'
 render()
}

function weights(){
 $('weights').innerHTML=''
 s.weights.forEach(([name,w],i)=>{
  const box=document.createElement('div')
  box.innerHTML='<section><b>'+esc(name)+'</b><small></small><button aria-label="移除指标">×</button></section><input aria-label="'+esc(name)+'" type="range" min="0" max="100" value="'+w+'">'
  box.querySelector('input').oninput=e=>{s.weights[i][1]=+e.target.value;refresh()}
  box.querySelector('button').onclick=()=>{s.weights.splice(i,1);weights()}
  $('weights').append(box)
 })
 $('kind').replaceChildren(...preset.filter(n=>!s.weights.some(a=>a[0]===n)).map(n=>new Option(n,n)),new Option('自定义指标…',''))
 refresh()
}
function refresh(){
 save()
 const total=s.weights.reduce((a,b)=>a+b[1],0)
 $('stripe').replaceChildren()
 document.querySelectorAll('#weights small').forEach((el,i)=>{
  const w=s.weights[i][1]
  const color=palette[i%palette.length],bar=document.createElement('div')
  bar.style.cssText='background:'+color+';flex:'+w
  if(w)$('stripe').append(bar)
  const range=el.parentNode.nextElementSibling
  range.style.cssText='--mark:'+color+';background:linear-gradient(to right,'+color+' '+w+'%,#e9eeef '+w+'%)'
  el.textContent=+(100*w/(total||1)).toFixed(1)+'%'
 })
 $('note').textContent=total?'拖动实时调权，占比自动归一。缺项仅按已知指标暂估。':'请至少添加一个权重大于 0 的指标'
 if(candidates)render()
}
$('add').onclick=()=>{
 const name=$('kind').value||prompt('输入手动评分项名称')?.trim()
 if(!name)return
 if(name in Object.prototype)return alert('请换一个名称')
 if(s.weights.some(a=>a[0]===name)||name.length>20)return alert('名称已存在或超过 20 字')
 s.weights.push([name,10]);weights()
}
$('reset').onclick=()=>{s.weights=defaults();weights()}
const yearNow=new Date().getFullYear()
function value(c,n){
 return auto.includes(n)?c.values[auto.indexOf(n)]:s.scores[c.id]?.[n]
}
function score(c){
 const extra=s.details[c.id]||{}
 c.rent=extra.rent??c.source[0]
 c.year=extra.year??c.source[3]
 c.age=c.year?Math.max(0,yearNow-c.year):null
 c.values[3]=c.rent?Math.min(100,Math.max(0,100-(c.rent-1500)/40)):null
 c.values[4]=c.year?Math.max(0,100-3*c.age):null
 c.values[5]=extra.amenity??c.amenity
 const parsed=c.source[1]?.match(/([12])室 ([\d.]+)㎡/)
 c.rooms=extra.rooms??Number(parsed?.[1])
 c.area=extra.area??Number(parsed?.[2])
 c.eligible=c.rooms>=1&&c.rooms<=2&&c.area>0&&c.area<=70&&c.rent>0
 let sum=0,total=0
 c.missing=[]
 for(const [n,w] of s.weights){
  if(!w)continue
  const v=value(c,n)
  if(!Number.isFinite(v)){c.missing.push(n);continue}
  sum+=v*w;total+=w
 }
 c.score=total&&c.eligible?sum/total:null
}
function render(){
 groups[3].clearLayers()
 $('list').replaceChildren()
 candidates.forEach(score)
 const max=+$('budget').value,kind=$('type').value
 ranking=candidates.filter(c=>c.eligible&&c.area<=+$('size').value&&(!$('rooms').value||c.rooms===+$('rooms').value)&&c.t<=+$('limit').value&&c.p[2].includes($('search').value.trim())
  &&(!kind||c.kind===kind)&&(!max||c.rent&&c.rent<=max)&&(!onlyFav||s.saved.includes(c.id))
  &&(!$('complete').checked||c.score!==null&&!c.missing.length))
 const key=['score','t','rent','age','m'][$('sort').selectedIndex]
 ranking.sort((a,b)=>(key==='score'?(b.score??-1)-(a.score??-1):(a[key]??Infinity)-(b[key]??Infinity))||a.t-b.t)
 $('count').textContent=ranking.length+' 处'
 $('coverage').textContent=ranking.filter(c=>c.rent).length+' 套整租 · '+ranking.filter(c=>c.year).length+' 处有年份'
 $('pending').textContent='补录小户型资料（'+candidates.filter(c=>!c.eligible).length+'）'
 $('audit').textContent='查看筛除记录（'+removed.length+'）'
 if(!ranking.length)$('list').innerHTML='<div class="empty">暂无匹配结果。请检查收藏、报价、资料完整度或其他筛选条件。</div>'
 if(selected&&!ranking.includes(selected)){selected=null;route.clearLayers()}
 ranking.forEach((c,i)=>{
  const label=c.score===null?'待补':c.score.toFixed(1),rank=i+1
  const item=document.createElement('div'),card=document.createElement('button'),star=document.createElement('button')
  item.className='item'
  card.className='card'+(selected===c?' chosen':'')
  const price=c.rent?'<span class="price">¥'+c.rent+' <small>/ 月 · '+(s.details[c.id]?.rent?'自填':'样本')+'</small></span>':'<small>暂无报价</small>'
  card.innerHTML='<b class="title"><span class="num">'+rank+'</span>'+esc(c.p[2])+(c.kind==='公寓'?'<span class="tag">公寓</span>':'')+'</b>'+
   '<div class="meta"><span>'+icon('bike')+c.t.toFixed(1)+' 分钟</span><span>'+icon('station')+esc(c.station[2])+' '+Math.round(c.m)+'m</span><span>'+(c.year?'约 '+c.age+' 年':'房龄未知')+'</span></div>'+
   '<section><div>'+price+'<small> · '+c.rooms+'室 '+c.area+'㎡</small></div>'+'<strong>'+(c.score!==null&&c.missing.length?'<span class="estimate">暂估</span>':'')+label+'</strong></section>'
  card.onclick=()=>show(c)
  star.className='save'+(s.saved.includes(c.id)?' active':'')
  star.innerHTML=icon('star')
  star.setAttribute('aria-label','收藏 '+c.p[2])
  star.setAttribute('aria-pressed',s.saved.includes(c.id))
  star.onclick=()=>{s.saved=s.saved.includes(c.id)?s.saved.filter(id=>id!==c.id):[...s.saved,c.id];save();render()}
  item.append(card,star);$('list').append(item)
  const mark=i<20?L.marker(ll(c.p),{icon:L.divIcon({className:'pin',html:String(rank),iconSize:[28,28]})}):L.circleMarker(ll(c.p),{radius:6,weight:2,color:'white',fillColor:c.kind==='公寓'?'#5279bd':colors[3],fillOpacity:1})
  mark.bindTooltip(esc(c.p[2])+' · '+label+(c.missing.length?' 暂估':'')).on('click',()=>{if(!mode)show(c)}).addTo(groups[3])
 })
}
function dialog(title){
 const e=$('edit')
 e.innerHTML='<section><h2>'+esc(title)+'</h2><button>关闭</button></section>'
 e.querySelector('button').onclick=()=>e.close()
 return e
}
$('audit').onclick=()=>{
 const e=dialog('20 分钟内的筛除记录')
 e.insertAdjacentHTML('beforeend','<p>按名称排除专用住宅、资格受限房源、社区级地名及用途不明的地点。可通过地图添加已核实的出租点。</p>'+removed.map(([n,reason])=>'<section>'+esc(n)+'<small>'+reason+'</small></section>').join(''))
 e.showModal()
}
$('pending').onclick=()=>{
 if(!candidates)return
 const e=dialog('补录小户型')
 e.insertAdjacentHTML('beforeend','<p>以下地点尚无符合条件的完整整租样本，不参加排名。点击补录 1–2 室、70㎡ 以内的实际房源。</p>')
 for(const c of candidates.filter(c=>!c.eligible).sort((a,b)=>a.t-b.t)){
  const btn=document.createElement('button')
  btn.textContent=c.p[2]+' · '+c.t.toFixed(1)+' 分钟'
  btn.className='pendingRow'
  btn.onclick=()=>{e.close();show(c)}
  e.append(btn)
 }
 e.showModal()
}
function show(c){
 selected=c;route.clearLayers()
 const path=[]
 for(let v=c.v;v;v=v.next)path.push(ll(v.p))
 L.polyline(path,{weight:6,color:'#274d99'}).addTo(route)
 L.polyline([[ll(c.p),path[0]],[path.at(-1),ll(origin)]],{dashArray:'4 5',color:'#274d99'}).addTo(route)
 map.fitBounds([ll(c.p),...path,ll(origin)],{padding:[32,32],maxZoom:16})
 const e=dialog(c.p[2]),[rent,unit,link,year,yearLink]=c.source
 const row=(a,b)=>'<section><small>'+esc(a)+'</small><b>'+esc(b)+'</b></section>'
 const ref=(url,title)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' ↗</a>'
 e.insertAdjacentHTML('beforeend','<p>'+c.kind+' · 骑行 '+c.t.toFixed(1)+' 分钟 · 估算接驳 '+Math.round(c.d)+' m<br>最近运营站 '+esc(c.station[2])+'站 · 直线 '+Math.round(c.m)+' m</p>'+
 '<div class="metrics">'+s.weights.map(([n,w])=>row(n,!w?'不计分':Number.isFinite(value(c,n))?value(c,n).toFixed(1)+' 分':'缺失')).join('')+'</div>'+
 '<h3>房源资料</h3><p>'+(rent?ref('https://hz.zu.anjuke.com/fangyuan/'+link,'整租样本 ¥'+rent+' / 月 · '+unit):'暂无租金样本')+'<br>'+
 (year?ref(yearLink,'参考建成年份 '+year):'建成年份待核')+'<br>查阅于 2026-12-18，单套挂牌不代表小区均价。自填值优先，清空后恢复参考值。</p>')
 const fields=[]
 function field(n,key,obj,max,min,placeholder){
  const wrap=document.createElement('label'),input=document.createElement('input')
  wrap.className='line';wrap.style.cssText='justify-content:space-between;margin:7px 0'
  wrap.textContent=n
  Object.assign(input,{type:'number',min,max,placeholder,value:obj?.[key]??''})
  fields.push([key,input,obj]);wrap.append(input);e.append(wrap)
 }
 const extra=s.details[c.id]??={},vals=s.scores[c.id]??={}
 field('整租月租（元）','rent',extra,999999,1,rent||'自填')
 field('卧室数（1–2 室）','rooms',extra,2,1,c.source[1]?.match(/([12])室/)?.[1]||'自填')
 field('面积（≤ 70㎡）','area',extra,70,0.01,c.source[1]?.match(/([\d.]+)㎡/)?.[1]||'自填')
 fields.at(-1)[1].step='0.01'
 field('建成年份','year',extra,yearNow,1800,year||'自填')
 e.insertAdjacentHTML('beforeend','<h3>最近收录的生活配套</h3><p>OSM 数据不完整，仅供参考。下方显示直线距离。</p>'+
 c.nearby.map(([n,p,m])=>row(n+' · '+p[2],Math.round(m)+' m')).join(''))
 field('生活配套分（0–100）','amenity',extra,100,0,c.amenity.toFixed(1))
 for(const [n] of s.weights)if(!auto.includes(n))field(n,n,vals,100,0,'0–100')
 const footer=document.createElement('footer')
 const ok=document.createElement('button')
 ok.className='primary';ok.textContent='保存并查看路线'
 ok.onclick=()=>{
  if(fields.some(([,f])=>!f.reportValidity()))return
  for(const [n,f,obj] of fields)obj[n]=f.value===''?null:+f.value
  save();render();e.close()
  if(!ranking.includes(c))$('hint').textContent=c.eligible?'已保存，不符合当前筛选条件':'已保存，补齐租金、户型和面积后入榜'
  setTimeout(()=>{if(!mode&&$('hint').textContent.startsWith('已保存'))$('hint').textContent=''},4000)
  if(innerWidth<=940)$('map').scrollIntoView()
 }
 if(c.custom){
  const del=document.createElement('button');del.textContent='移除自选点'
  del.onclick=()=>{s.places.splice(s.places.indexOf(c.p),1);save();e.close();compute()};footer.append(del)
 }
 footer.append(ok);e.append(footer)
 e.showModal();e.scrollTop=0
}
function pick(key){
 mode=mode===key?null:key
 $('map').style.cursor=mode?'crosshair':''
 $('hint').textContent=mode?'点击地图选择位置，再按原按钮取消':''
 if(mode)$('map').scrollIntoView({block:'nearest'})
}
$('move').onclick=()=>pick('move')
$('newPlace').onclick=()=>pick('place')
map.on('click',e=>{
 $('layers').hidden=true
 if(!mode||!data)return
 const p=[e.latlng.lng,e.latlng.lat]
 if(snap(p)[1]>800)return alert('距离收录路网过远，请重新选点')
 if(mode==='move')s.point=p
 else{
  const name=prompt('小区名称')?.trim()
  if(!name)return
  s.places.push([...p,name])
 }
 const adding=mode==='place'
 pick(mode);save();compute()
 if(adding){
  const c=candidates.find(c=>c.p===s.places.at(-1))
  if(c)show(c)
  else{ s.places.pop();save();alert('该点在 20 分钟可达范围外，未添加') }
 }
})
$('speed').onchange=()=>{s.speed=$('speed').value;save();compute()}
$('speed').value=s.speed||18
$('home').onclick=()=>map.setView(ll(s.point||startPoint),13)
$('rooms').onchange=$('size').onchange=$('budget').onchange=$('type').onchange=$('complete').onchange=$('sort').onchange=$('limit').onchange=$('search').oninput=()=>{if(candidates)render()}
weights()
fetch('data.json?v=23').then(r=>r.json()).then(d=>{data=d;build()}).catch(err=>{$('hint').textContent='路网加载失败，请刷新重试';console.error(err)})
function drawAreas(reachable,speed){
 // 20 m raster, up to 300 m of off-network interpolation.
 const size=800,step=20,half=size/2
 const values=new Float32Array(size*size).fill(Infinity)
 for(const v of reachable){
  const x=Math.round(half+(v.p[0]-origin[0])*96300/step)
  const y=Math.round(half-(v.p[1]-origin[1])*111000/step)
  for(let j=-15;j<=15;j++)for(let k=-15;k<=15;k++){
   if(j*j+k*k>225||x+k<0||x+k>=size||y+j<0||y+j>=size)continue
   const idx=(y+j)*size+x+k
   values[idx]=Math.min(values[idx],v.t/10+Math.sqrt(j*j+k*k)*step/speed)
  }
 }
 const dx=half*step/96300,dy=half*step/111000
 const bounds=[[origin[1]-dy,origin[0]-dx],[origin[1]+dy,origin[0]+dx]]
 for(let i=2;i>=0;i--){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size)
  const rgb=colors[i].slice(1).match(/../g).map(c=>parseInt(c,16))
  const limit=[600,900,1200][i]
  values.forEach((t,n)=>{
   if(t>limit)return
   const border=values[n-1]>limit||values[n+1]>limit||values[n-size]>limit||values[n+size]>limit
   img.data.set(rgb,4*n)
   img.data[4*n+3]=border?172:41
  })
  ctx.putImageData(img,0,0)
  L.imageOverlay(canvas.toDataURL(),bounds,{zIndex:3-i,interactive:false,pane:'areaPane'}).addTo(groups[i])
 }
}


