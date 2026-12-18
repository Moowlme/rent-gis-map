'use strict'
const $=id=>document.getElementById(id),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const defaults=()=>[['骑行时间',45],['靠近地铁',15],['生活配套',20],['房龄',15],['菜市场',5],['月支出',0]]
const s=JSON.parse(localStorage.rentGIS||'null')||{weights:defaults(),places:[],scores:{},layers:{}}
s.saved??=[]
s.details??={}
if(s.version!==4){
 if(localStorage.rentGIS)s.beforeMarket=s.weights
 s.weights=defaults()
 s.version=4
}
$('prior').hidden=!s.beforeMarket
$('prior').onclick=()=>{
 s.weights=s.beforeMarket.map(([n,w])=>[n==='月租'?'月支出':n,w])
 weights()
}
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
const colors=['#009a77','#da9d28','#d9694c','#007c70','#4750bb','#ac4686','#577585','#ce4854',null,'#7964bd']
const auto=['骑行时间','靠近地铁','购物便利','月支出','房龄','生活配套','充电便利','菜市场'],preset=[...auto,'租金满意度','居住品质','停车充电','环境舒适度']
let data,candidates,origin,mode,selected,ranking=[],route=L.layerGroup().addTo(map),marker
let beyond=[],removed=[],onlyFav=false
const startPoint=[120.182624,30.142389]
const palette=['#0b8670','#5279bd','#db9d39','#8e73b5','#5e9faa','#d5745f']
$('help').onclick=()=>$('about').showModal()
$('layerBtn').onclick=()=>{panel($('layers').hidden)}
$('restore').onclick=()=>{delete s.point;save();compute();$('home').click()}
$('fav').onclick=()=>{onlyFav=!onlyFav;$('fav').classList.toggle('active',onlyFav);if(candidates)render()}
map.createPane('fallback').style.zIndex=150
map.createPane('areaPane').style.zIndex=350
map.setView(ll(s.point||startPoint),13)
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · ODbL'})
map.attributionControl.addAttribution(tiles.options.attribution)
function panel(open){
 $('layers').hidden=!open
 $('layerBtn').setAttribute('aria-expanded',open)
 $('layerBtn').classList.toggle('active',open)
}
const swatch=i=>'<span class="patch" style="--tint:'+colors[i]+'"></span>'
const basket='<span class="basket"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9h20M4 9l2 11h12l2-11M7 9l4-6m6 6-4-6M10 13v3m4-3v3"/></svg></span>'
const shapes=['','','','<span class="samplePin">1</span>','<span class="metroSign">M</span>','<span class="shopSign"></span>','<span class="roadSign"></span>','<span class="signalSign"></span>',basket]
const layerNames=['10 分钟内','15 分钟内','20 分钟内','小区排名','运营地铁站','生活配套','可骑行路网','红绿灯','菜市场','25 分钟内']
function layerRow(pic,title,more=''){
 return '<span class="keyPic">'+pic+'</span><span class="keyName">'+title+(more?'<small>'+more+'</small>':'')+'</span>'
}
const baseLabel=document.createElement('label')
baseLabel.innerHTML=layerRow(icon('layers'),'原始底图','可能含在建站文字')+'<input type="checkbox" role="switch">'
baseLabel.lastChild.onchange=e=>{if(e.target.checked)tiles.addTo(map);else tiles.remove()}
for(const i of [6,9,2,1,0,7,5,4,3,8]){
 groups[i]=L.layerGroup()
 if(i!==9&&(s.layers[i]??(i<5||i===8)))groups[i].addTo(map)
}
$('layers').innerHTML='<section><h2>地图图例</h2><button id="closeLayers" aria-label="关闭图例">×</button></section>'
$('closeLayers').onclick=()=>panel(false)
document.addEventListener('keydown',e=>{if(e.key==='Escape')panel(false)})
function heading(title){$('layers').insertAdjacentHTML('beforeend','<h4>'+title+'</h4>')}
function example(pic,title){$('layers').insertAdjacentHTML('beforeend','<div class="keyExample">'+layerRow(pic,title)+'</div>')}
;[0,1,2,9,3,4,8,5,6,7].forEach(i=>{
 const name=layerNames[i]
 if(i===0)heading('骑行可达范围 · 累计')
 if(i===3){
  heading('地点')
  example('<span class="workSign">'+icon('building')+'</span>','工作终点')
 }
 if(i===6){
  heading('道路与路线')
  example('<span class="lineSign"></span>','选中路线')
  example('<span class="lineSign dashed"></span>','估算接驳')
 }
 const label=document.createElement('label')
 label.innerHTML=layerRow(i<3||i===9?swatch(i):shapes[i],name,i===5?'购物、餐饮、医疗、休闲':'')+'<input type="checkbox" role="switch">'
 const toggle=label.lastChild
 toggle.checked=map.hasLayer(groups[i]);toggle.dataset.layer=i
 let btn
 if(i<3||i===9){
  btn=document.createElement('button')
  btn.innerHTML=swatch(i)+name
  btn.title='显示或隐藏 '+name+'的可达范围'
  btn.setAttribute('aria-pressed',toggle.checked)
  btn.onclick=()=>toggle.click()
  $('bands').append(btn)
 }
 toggle.onchange=()=>{
  if(i!==9)s.layers[i]=toggle.checked
  if(i===3)$('scale').hidden=!toggle.checked
  if(toggle.checked)groups[i].addTo(map);else groups[i].remove()
  positionMarkets()
  btn?.setAttribute('aria-pressed',toggle.checked)
  save()
 }
 $('layers').append(label)
})
heading('地图背景')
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
 data.markets=data.poi.filter(r=>r[3]==='菜市场')
 for(const [i,items] of [[4,data.metro],[5,data.poi.filter(r=>r[3]!=='菜市场')],[7,data.lights],[8,data.markets]]){
  const populate=()=>{
   for(const p of items){
   const size=i===8?25:i===4?19:i===5?14:12
   const html=i===4?'<span class="metroSign">M</span>':shapes[i]
   L.marker(ll(p),{icon:L.divIcon({className:'poiIcon',html,iconSize:[size,size]}),zIndexOffset:-700})
    .bindTooltip(esc(i===4?p[2]+'站':i===8?p[2]:i===5?p[3]+' · '+p[2]:'红绿灯')).addTo(groups[i])
   }
  }
  if(map.hasLayer(groups[i]))populate()
  else groups[i].once('add',populate)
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
 const queue=Array.from({length:18001},()=>[])
 root.t=Math.round(offset/speed*10)
 queue[root.t]?.push(root)
 for(let t=0;t<queue.length;t++){
  for(const v of queue[t]){
   if(t!==v.t)continue
   for(const [u,m] of v.edges){
    const cost=t+Math.max(1,Math.round((m/speed+v.delay)*10))
    if(cost<u.t&&cost<queue.length){u.t=cost;u.next=v;queue[cost].push(u)}
   }
  }
 }
 const lines=[[],[],[],[]],reachable=[]
 for(const v of nodes.values())if(v.t<=15000){
  reachable.push(v)
  for(const [u,m] of v.edges){
   const t=v.t+10*(m/speed+v.delay)
   if(t<=15000)lines[t<=6000?0:t<=9000?1:t<=12000?2:3].push([ll(v.p),ll(u.p)])
  }
 }
 for(let ix=3;ix>=0;ix--){
  const i=ix===3?9:ix
  groups[i].clearLayers()
  for(const [weight,opacity] of [[1.5,.44]])L.polyline(lines[ix],{color:colors[i],weight,opacity,interactive:false}).addTo(groups[i])
 }
 drawAreas(reachable,speed)
 candidates=[];removed=[];beyond=[]
 const homes=data.homes.filter(p=>p[2]!=='环亚航'&&!placeInfo.has(p[2])&&!/^冠新佳苑[东西]区$/.test(p[2]))
 const split=data.homes.filter(p=>/^冠新佳苑[东西]区$/.test(p[2]))
 if(split.length===2)homes.push([(split[0][0]+split[1][0])/2,(split[0][1]+split[1][1])/2,'冠新佳苑'])
 else homes.push(...split)
 for(const p of [...homes,...additions.map(r=>r.slice(0,3)),...s.places]){
  const [v,d]=snap(p)
  const t=(v.t/10+d/speed)/60
  if(t>30||d>800)continue
  const [station,m]=closest(p,data.metro),[,shop]=closest(p,data.shops)
  const custom=s.places.includes(p),info=custom?null:placeInfo.get(p[2])
  const raw=custom?'住宅':apartmentSources[p[2]]?'公寓':classify(p[2])
  const kind=info?info[3]==='住宅'?'住宅':'公寓':raw==='资格限制'?'资格房':raw
  if(t>25){
   if(!custom && ['住宅','公寓'].includes(kind))beyond.push({p,kind,t})
   continue
  }
  if(!['住宅','公寓','资格房'].includes(kind)){removed.push([p[2],kind]);continue}
  const nearby=['购物','餐饮','医疗','休闲'].map(k=>[k,...closest(p,data.poi.filter(a=>a[3]===k))])
  const amenity=nearby.reduce((sum,[,,meters])=>sum+25*Math.pow(.5,meters/1000),0)
  const [veg,vegDist]=closest(p,data.markets)
  candidates.push({p,v,t,d,station,m,veg,vegDist,id:p.join('|'),kind,info,nearby,amenity,custom,source:custom?[]:samples[p[2]]??[],values:[Math.min(100,115-t*3),100*Math.exp(-m/1800),Math.max(0,100-shop/15)]})
 }
 clearRoute()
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
const meters=m=>m>=1000?(m/1000).toFixed(2)+' km':Math.round(m)+' m'
function updateCompare(){
 const saved=candidates.filter(c=>c.eligible&&s.saved.includes(c.id))
 $('compare').textContent='对比收藏'+(saved.length?' · '+saved.length:'')
}
$('compare').onclick=()=>{
 if(!candidates)return
 const set=candidates.filter(c=>c.eligible&&s.saved.includes(c.id)).sort((a,b)=>(b.score??-1)-(a.score??-1))
 const e=dialog('收藏对比')
 e.classList.add('wide')
 e.addEventListener('close',()=>e.classList.remove('wide'),{once:true})
 if(!set.length){
  e.insertAdjacentHTML('beforeend','<p>点击小区右侧的星标收藏，再回到这里并排比较。仅显示当前终点 25 分钟内符合房源筛选条件的收藏。</p>')
 }else{
  const rows=[
   ['综合分',c=>c.score===null?'待补':c.score.toFixed(1)+(c.missing.length?' 暂估':''),c=>c.score,-1],
   ['租金中位',c=>c.rent==null?'待核实':money(c.rent),c=>c.rent,1],
   ['挂牌区间',c=>c.range],
   ['样本数',c=>c.rows.length+' 条'],
   ['月支出中位',c=>c.cost==null?'待核实':money(c.cost)+(c.costReady?'':' · 费用未齐'),c=>c.costReady?c.cost:null,1],
   ['民水民电标注',c=>c.rows.length?c.civil+' 条':'待核实'],
   ['停车充电',c=>c.parking],
   ['物业单价',c=>c.extra.property!=null?money(c.extra.property):c.fee?'参考 '+money(c.fee[0]):'待核实'],
   ['户型',c=>c.roomLabel],
   ['骑行时间',c=>c.t.toFixed(1)+' 分钟',c=>c.t,1],
   ['运营站点',c=>c.station[2]+'站'],
   ['最近菜市场',c=>c.veg?.[2]||'待核实'],
   ['菜市场直线距离',c=>meters(c.vegDist),c=>c.vegDist,1],
   ['地铁直线距离',c=>meters(c.m),c=>c.m,1],
   ['参考房龄',c=>c.year?c.age+' 年':'待核',c=>c.age,1],
   ['配套分',c=>c.values[5].toFixed(1),c=>c.values[5],-1],
   ['租金来源',c=>!c.rows.length?'待核实':c.rows.some(r=>!r.id)?'含自填':'安居客']
  ]
  const wrap=document.createElement('div')
  wrap.className='scrollTable'
  const html=rows.map(([name,format,get,order])=>{
   const best=get?Math.min(...set.map(get).filter(Number.isFinite).map(x=>x*order)):null
   return '<tr><th>'+name+'</th>'+set.map(c=>'<td class="'+(get&&Number.isFinite(get(c))&&get(c)*order===best?'best':'')+'">'+esc(format(c))+'</td>').join('')+'</tr>'
  }).join('')
  wrap.innerHTML='<table><thead><tr><th>指标</th>'+set.map(c=>'<td><button>'+esc(c.p[2])+' ↗</button></td>').join('')+'</tr></thead><tbody>'+html+'</tbody></table>'
  e.append(wrap)
  wrap.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{e.close();show(set[i])})
  e.insertAdjacentHTML('beforeend','<p>显示终点 25 分钟内匹配当前户型、面积、日期和水电条件的收藏。绿色标出每项已知最优值，点击名称查看来源及路线。</p>')
  if(set.length===2&&set.every(c=>c.rent!=null)){
   const [a,b]=set.slice().sort((a,b)=>a.rent-b.rent)
   const d=b.rent-a.rent,dt=a.t-b.t
   if(d>0&&dt>0.1)e.insertAdjacentHTML('beforeend','<div class="metrics">选择 '+esc(a.p[2])+'，月租中位数低 ¥'+d+'，单程多骑约 '+dt.toFixed(1)+' 分钟。</div>')
  }
 }
 e.showModal()
}
function clearRoute(){
 selected=null
 route.clearLayers()
 $('routeInfo').hidden=true
}
function routeInfo(c){
 $('routeInfo').hidden=false
 $('routeInfo').innerHTML='<div><b>'+esc(c.p[2])+' → '+(s.point?'自选终点':'D 座')+'</b><div>骑行 '+c.t.toFixed(1)+' 分钟 · '+esc(c.station[2])+'站 '+meters(c.m)+'</div></div><button id="backMap">全图</button>'
 $('backMap').onclick=()=>$('home').click()
}


const yearNow=new Date().getFullYear()
function value(c,n){
 return auto.includes(n)?c.values[auto.indexOf(n)]:s.scores[c.id]?.[n]
}
function score(c){
 const extra=s.details[c.id]||{}
 getMarket(c,extra)
 c.year=extra.year??c.source[3]??c.fee?.[2]
 c.age=c.year?Math.max(0,yearNow-c.year):null
 c.values[3]=c.rent?Math.min(100,Math.max(0,100-(c.cost-1500)/40)):null
 c.values[4]=c.year?Math.max(0,100-3*c.age):null
 c.values[5]=extra.amenity??c.amenity
 c.values[6]=({'可停可充':100,'只能停车':40,'无法停车':0})[c.parking]??null
 c.values[7]=c.veg?100*Math.pow(.5,c.vegDist/1000):null
 c.sampleSort=-c.rows.length
 c.expenseSort=c.costReady&&c.cost!=null?c.cost:Infinity
 let sum=0,total=0
 c.missing=[]
 for(const [n,w] of s.weights){
  if(!w)continue
  const v=value(c,n)
  if(!Number.isFinite(v)){c.missing.push(n);continue}
  sum+=v*w;total+=w
 }
 c.score=total?sum/total:null
}
// Keep a leader line back to the market when a ranking badge overlaps it.
function positionMarkets(){
 if(!map.hasLayer(groups[8]))return
 const occupied=map.hasLayer(groups[3])?ranking.map(c=>map.latLngToContainerPoint(ll(c.p))):[]
 groups[8].eachLayer(mark=>{
  const el=mark.getElement()
  if(!el)return
  const pt=map.latLngToContainerPoint(mark.getLatLng())
  const [dx,dy]=[[0,0],[-36,0],[36,0],[0,-36],[0,36],[-30,-30],[30,-30]].find(([x,y])=>occupied.every(q=>Math.hypot(q.x-pt.x-x,q.y-pt.y-y)>28))||[0,0]
  el.querySelector('.basket').style.transform='translate('+dx+'px,'+dy+'px)'
  el.querySelector('.leader')?.remove()
  if(dx||dy){
   const line=document.createElement('span')
   line.className='leader'
   line.style.cssText='width:'+Math.hypot(dx,dy)+'px;transform:rotate('+Math.atan2(dy,dx)+'rad)'
   el.prepend(line)
  }
 })
}
map.on('zoomend',positionMarkets)
function colorScale(){
 const scores=ranking.map(c=>c.score).filter(Number.isFinite)
 const lo=Math.min(...scores),hi=Math.max(...scores)
 const legend=$('scale')
 legend.hidden=!map.hasLayer(groups[3])||!scores.length
 legend.innerHTML=hi>lo?'<b>推荐度</b><span>较低 '+lo.toFixed(1)+'</span><i></i><span>'+hi.toFixed(1)+' 较高</span>':'综合分 '+(scores.length?hi.toFixed(1):'待补')
 for(const c of ranking){
  if(c.score===null){c.tint='#64748b';continue}
  const t=hi===lo?1:(c.score-lo)/(hi-lo)
  const shades=[[163,69,38],[128,103,42],[0,91,87]]
  const idx=t<.5?0:1
  c.tint='rgb('+shades[idx].map((v,j)=>Math.round(v+(shades[idx+1][j]-v)*(2*t-idx))).join(',')+')'
 }
}
function within(t){
 const limit=$('limit').value
 return limit==='reserve'?t>20&&t<=25:t<=Number(limit)
}
function render(){
 groups[3].clearLayers()
 $('list').replaceChildren()
 candidates.forEach(score)
 updateCompare()
 const budget=$('budget').value,kind=$('type').value
 ranking=candidates.filter(c=>c.eligible&&(!$('stable').checked||c.rows.length>=3)
  &&(!$('chargeOnly').checked||c.parking==='可停可充')&&(!$('fullCost').checked||c.costReady&&c.cost!=null)&&within(c.t)&&(c.p[2]+' '+(c.info?.[4]||'')+' '+c.all.map(r=>r.origin).join(' ')).includes($('search').value.trim())
  &&(!kind?c.kind!=='资格房':kind==='品牌长租'?c.info?.[3]===kind:c.kind===kind)&&(!budget||(budget==='pending'?c.rent==null:c.rent!=null&&(budget==='known'||c.rent<=+budget)))&&(!onlyFav||s.saved.includes(c.id))
  &&(!$('complete').checked||c.score!==null&&!c.missing.length))
 const key=['score','t','rent','age','m','sampleSort','expenseSort','vegDist'][$('sort').selectedIndex]
 ranking.sort((a,b)=>(key==='score'?(b.score??-1)-(a.score??-1):(a[key]??Infinity)-(b[key]??Infinity))||a.t-b.t)
 colorScale()
 $('count').textContent=ranking.length+' 处'
 $('coverage').textContent=ranking.reduce((n,c)=>n+c.rows.length,0)+' 条样本 · '+ranking.filter(c=>!c.rows.length).length+' 处待核实'
 $('pending').textContent='补录小户型资料（'+candidates.filter(c=>within(c.t)&&!c.all.length&&c.kind!=='资格房').length+'）'
 $('audit').textContent='查看筛除记录（'+removed.length+'）'
 if(!ranking.length)$('list').innerHTML='<div class="empty">暂无匹配结果。请检查收藏、报价、资料完整度或其他筛选条件。</div>'
 if(selected&&!ranking.includes(selected))clearRoute()
 ranking.forEach((c,i)=>{
  const label=c.score===null?'待补':c.score.toFixed(1),rank=i+1
  const item=document.createElement('div'),card=document.createElement('button'),star=document.createElement('button')
  item.className='item'
  card.style.setProperty('--tint',c.tint)
  card.className='card'+(selected===c?' chosen':'')
  const price=c.rent==null?'<span class="unverified">租金待核实</span>':'<span class="price">'+money(c.rent)+' <small>中位/月 · '+c.rows.length+' 条</small></span>'
  const range=!c.rows.length?'<small>尚未收录小户型整租样本</small>':'<div class="marketLine"><small>'+(c.rows.length===1?'单条参考':c.range)+' · '+c.roomLabel+'</small><small>'+(c.civil?'民水民电 '+c.civil+' 条':'水电待核')+'</small></div>'
  const expense='<small class="expense">'+(c.hasFees&&c.cost!=null?'月支出 '+money(c.cost)+' · ':'')+(c.costReady&&c.cost!=null?'费用已齐':'费用未齐')+' · '+(c.parking==='待核实'?'停车充电待核':c.parking)+'</small>'
  card.innerHTML='<b class="title"><span class="num">'+rank+'</span>'+esc(c.p[2])+(c.kind!=='住宅'?'<span class="tag">'+(c.info?.[3]||c.kind)+'</span>':'')+'</b>'+
   '<div class="meta"><span>'+icon('bike')+c.t.toFixed(1)+' 分钟</span><span>'+icon('station')+esc(c.station[2])+' '+meters(c.m)+'</span><span>'+(c.year?'约 '+c.age+' 年':'房龄未知')+'</span></div>'+
   '<section><div>'+price+'</div>'+'<strong>'+(c.score!==null&&c.missing.length?'<span class="estimate">暂估</span>':'')+label+'</strong></section>'+range+'<div class="vegLine">'+basket+esc(c.veg?.[2]||'菜市场待核')+' · '+meters(c.vegDist)+'</div>'+expense
  card.onclick=()=>show(c)
  star.className='save'+(s.saved.includes(c.id)?' active':'')
  star.innerHTML=icon('star')
  star.setAttribute('aria-label','收藏 '+c.p[2])
  star.setAttribute('aria-pressed',s.saved.includes(c.id))
  star.onclick=()=>{s.saved=s.saved.includes(c.id)?s.saved.filter(id=>id!==c.id):[...s.saved,c.id];save();render()}
  item.append(card,star);$('list').append(item)
  const mark=i<999?L.marker(ll(c.p),{icon:L.divIcon({className:'rankPin',html:'<span style="background:'+c.tint+'">'+rank+'</span>',iconSize:[28,28]})}):L.circleMarker(ll(c.p),{radius:6,weight:2,color:'white',fillColor:c.kind==='公寓'?'#5279bd':colors[3],fillOpacity:1})
  mark.bindTooltip(esc(c.p[2])+' · '+label+(c.missing.length?' 暂估':'')+(c.rent==null?' · 租金待核实':'')).on('click',()=>{if(!mode)show(c)}).addTo(groups[3])
 })
 positionMarkets()
}
function dialog(title){
 const e=$('edit')
 e.innerHTML='<section><h2>'+esc(title)+'</h2><button>关闭</button></section>'
 e.querySelector('button').onclick=()=>e.close()
 return e
}
$('audit').onclick=()=>{
 const e=dialog('25 分钟内的筛除记录')
 e.insertAdjacentHTML('beforeend','<p>按名称排除专用住宅、社区级地名及用途不明的地点。可通过地图添加已核实的出租点。</p>'+removed.map(([n,reason])=>'<section>'+esc(n)+'<small>'+reason+'</small></section>').join(''))
 e.showModal()
}
$('pending').onclick=()=>{
 if(!candidates)return
 const e=dialog('补录小户型')
 e.insertAdjacentHTML('beforeend','<p>以下小区租金待核实，默认按其他已知指标参与排名。点击补录 1–2 室、70㎡ 以内的实际房源。</p>')
 for(const c of candidates.filter(c=>within(c.t)&&!c.all.length&&c.kind!=='资格房').sort((a,b)=>a.t-b.t)){
  const btn=document.createElement('button')
  btn.textContent=c.p[2]+' · '+c.t.toFixed(1)+' 分钟'
  btn.className='pendingRow'
  btn.onclick=()=>{e.close();show(c)}
  e.append(btn)
 }
 e.showModal()
}
function show(c){
 panel(false);selected=c;route.clearLayers();routeInfo(c)
 const path=[]
 for(let v=c.v;v;v=v.next)path.push(ll(v.p))
 L.polyline(path,{weight:6,color:'#274d99'}).addTo(route)
 L.polyline([[ll(c.p),path[0]],[path.at(-1),ll(origin)]],{dashArray:'4 5',color:'#274d99'}).addTo(route)
 map.fitBounds([ll(c.p),...path,ll(origin)],{padding:[32,32],maxZoom:16})
 const e=dialog(c.p[2]),year=c.source[3]??c.fee?.[2],yearLink=c.source[4]??c.fee?.[1]
 const row=(a,b)=>'<section><small>'+esc(a)+'</small><b>'+esc(b)+'</b></section>'
 const ref=(url,title)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+esc(title)+' ↗</a>'
 if(c.info)e.insertAdjacentHTML('beforeend',infoLink(c.info))
 else if(!c.custom&&apartmentSources[c.p[2]])e.insertAdjacentHTML('beforeend',infoLink([0,0,0,0,'按公开房源归类为公寓',apartmentSources[c.p[2]]]))
 else e.insertAdjacentHTML('beforeend','<p>位置来源 · '+(c.custom?'自选点':'OpenStreetMap 住宅点或地块中心，入口待核实')+'</p>')
 if(c.kind==='资格房')e.insertAdjacentHTML('beforeend','<p class="unverified">需核实申请资格、开放批次和可租状态。'+(c.p[2]==='滨之舟人才公寓'?'<a href="https://hznews.hangzhou.com.cn/chengshi/content/2024-10/15/content_8800213.htm" target="_blank" rel="noopener">历史招租说明 ↗</a>':'')+'</p>')
 e.insertAdjacentHTML('beforeend','<p>'+c.kind+' · 骑行 '+c.t.toFixed(1)+' 分钟 · 估算接驳 '+Math.round(c.d)+' m<br>最近运营站 '+esc(c.station[2])+'站 · 直线 '+Math.round(c.m)+' m<br>最近收录菜市场 · '+esc(c.veg?.[2]||'待核实')+' · 直线 '+meters(c.vegDist)+'</p>'+
 '<div class="metrics">'+s.weights.map(([n,w])=>row(n,!w?'不计分':Number.isFinite(value(c,n))?value(c,n).toFixed(1)+' 分':'缺失')).join('')+'</div>'+
 sourcePanel(c)+'<p>'+(year?ref(yearLink,'参考建成年份 '+year):'建成年份待核')+' · 查阅于 2026-12-18</p><h3>个人房源</h3><p>可添加一条小户型报价。仅修改部分字段时，其余项沿用输入框内的参考值。清空个人报价、卧室数和面积即可撤回。</p>')
 const fields=[]
 function field(n,key,obj,max,min,placeholder){
  const wrap=document.createElement('label'),input=document.createElement('input')
  wrap.className='line';wrap.style.cssText='justify-content:space-between;margin:7px 0'
  wrap.textContent=n
  Object.assign(input,{type:'number',min,max,placeholder,value:obj?.[key]??''})
  fields.push([key,input,obj]);wrap.append(input);e.append(wrap)
 }
 const extra=s.details[c.id]??={},vals=s.scores[c.id]??={}
 field('整租月租（元）','rent',extra,999999,1,c.ref?.rent||'自填')
 field('卧室数（1–2 室）','rooms',extra,2,1,c.ref?.rooms||'自填')
 field('面积（≤ 70㎡）','area',extra,70,0.01,c.ref?.area||'自填')
 fields.at(-1)[1].step='0.01'
 field('建成年份','year',extra,yearNow,1800,year||'自填')
 const commitCosts=costForm(c,e,fields,field)
 e.insertAdjacentHTML('beforeend','<h3>最近收录的生活配套</h3><p>OSM 数据不完整，仅供参考。下方显示直线距离。</p>'+
 c.nearby.map(([n,p,m])=>row(n+' · '+p[2],Math.round(m)+' m')).join(''))
 field('生活配套分（0–100）','amenity',extra,100,0,c.amenity.toFixed(1))
 for(const [n] of s.weights)if(!auto.includes(n))field(n,n,vals,100,0,'0–100')
 const footer=document.createElement('footer')
 const ok=document.createElement('button')
 ok.className='primary';ok.textContent='保存并查看路线'
 ok.onclick=()=>{
  if(fields.some(([,f])=>!f.reportValidity()))return
  commitCosts()
  for(const [n,f,obj] of fields)obj[n]=f.value===''?null:+f.value
  save();render();e.close()
  if(!ranking.includes(c))$('hint').textContent=c.all.length?'已保存，不符合当前筛选条件':'已保存，当前筛选条件需要完整的小户型报价'
  setTimeout(()=>{if(!mode&&$('hint').textContent.startsWith('已保存'))$('hint').textContent=''},4000)
  if(innerWidth<=940)$('map').scrollIntoView()
 }
 if(c.custom){
  const del=document.createElement('button');del.textContent='移除自选点'
  del.onclick=()=>{s.places.splice(s.places.indexOf(c.p),1);save();e.close();compute()};footer.append(del)
 }
 footer.append(ok);e.append(footer)
 e.addEventListener('close',()=>{if(innerWidth<=940&&selected)$('map').scrollIntoView({block:'nearest'})},{once:true});e.showModal();e.scrollTop=0
}
function pick(key){
 panel(false)
 mode=mode===key?null:key
 $('map').style.cursor=mode?'crosshair':''
 $('hint').textContent=mode?'点击地图选择位置，再按原按钮取消':''
 if(mode)$('map').scrollIntoView({block:'nearest'})
}
$('move').onclick=()=>pick('move')
$('newPlace').onclick=()=>pick('place')
map.on('click',e=>{
 panel(false)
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
  else{ s.places.pop();save();alert('该点在 25 分钟可达范围外，未添加') }
 }
})
$('speed').onchange=()=>{s.speed=$('speed').value;save();compute()}
$('speed').value=s.speed||18
$('home').onclick=()=>{clearRoute();panel(false);if(candidates)render();map.setView(ll(s.point||startPoint),13)}
$('chargeOnly').onchange=$('fullCost').onchange=$('stable').onchange=$('recent').onchange=$('civil').onchange=$('rooms').onchange=$('size').onchange=$('budget').onchange=$('type').onchange=$('complete').onchange=$('sort').onchange=$('search').oninput=()=>{if(candidates)render()}
$('limit').onchange=()=>{
 const toggle=document.querySelector('[data-layer="9"]')
 if(toggle.checked!==['25','reserve'].includes($('limit').value))toggle.click()
 if(candidates){
  render()
  if(ranking.length&&['25','reserve'].includes($('limit').value)){
   map.fitBounds([ll(origin),...ranking.map(c=>ll(c.p))],{padding:[34,60],maxZoom:13})
  }else map.setView(ll(origin),13)
 }
}
weights()
fetch('data.json?v=34').then(r=>r.json()).then(d=>{data=d;build()}).catch(err=>{$('hint').textContent='路网加载失败，请刷新重试';console.error(err)})
function drawAreas(reachable,speed){
 // 20 m raster, up to 300 m of off-network interpolation.
 const size=960,step=20,half=size/2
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
 for(let ix=3;ix>=0;ix--){
  const i=ix===3?9:ix
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size)
  const rgb=colors[i].slice(1).match(/../g).map(c=>parseInt(c,16))
  const limit=[600,900,1200,1500][ix]
  values.forEach((t,n)=>{
   if(t>limit)return
   const border=values[n-1]>limit||values[n+1]>limit||values[n-size]>limit||values[n+size]>limit
   img.data.set(rgb,4*n)
   img.data[4*n+3]=border?172:41
  })
  ctx.putImageData(img,0,0)
  L.imageOverlay(canvas.toDataURL(),bounds,{zIndex:4-ix,interactive:false,pane:'areaPane'}).addTo(groups[i])
 }
}
function infoLink(info){
 const url=info[5].startsWith('https://')?info[5]:'https://hz.zu.anjuke.com/fangyuan/'+info[5]
 return '<p>'+esc(info[4])+' · <a href="'+url+'" target="_blank" rel="noopener noreferrer">核对来源 ↗</a></p>'
}
$('survey').onclick=()=>{
 if(!candidates)return
 const e=dialog('住宅与公寓普查')
 const normal=candidates.filter(c=>c.kind!=='资格房')
 const count=normal.filter(c=>c.t<=20).length
 e.insertAdjacentHTML('beforeend','<p>按当前终点和均速计算，主榜 '+count+' 处，20–25 分钟备选 '+(normal.length-count)+' 处。另有 '+(candidates.length-normal.length)+' 处资格房，可在住宅类型中单独查看。以上数量未应用其他筛选。</p><h3>补充核对的住宅与公寓</h3>')
 for(const info of additions){
  const c=candidates.find(x=>x.info===info)
  const btn=document.createElement('button')
  btn.className='pendingRow'
  btn.textContent=info[2]+' · '+(c?c.t.toFixed(1)+' 分钟':'范围外或未接入')
  btn.disabled=!c
  btn.onclick=()=>{e.close();show(c)}
  e.append(btn)
  e.insertAdjacentHTML('beforeend',infoLink(info))
 }
 if(beyond.length){
  const rows=beyond.slice().sort((a,b)=>a.t-b.t).map(c=>'<li><span>'+esc(c.p[2])+' · '+c.kind+'</span><b>'+c.t.toFixed(1)+' 分</b></li>').join('')
  e.insertAdjacentHTML('beforeend','<details class="overTime"><summary>超过 25 至 30 分钟 · '+beyond.length+' 处未入榜</summary><p>按当前终点与均速估算，仅供核查通勤边界。未确认在租。</p><ul>'+rows+'</ul></details>')
 }
 e.insertAdjacentHTML('beforeend','<h3>更新公寓分类</h3>'+Object.entries(apartmentSources).map(([name,url])=>infoLink([0,0,0,0,name,url])).join(''))
 e.insertAdjacentHTML('beforeend','<h3>待定位或疑似重复 · 未入榜</h3>'+leads.map(([n,desc,url])=>'<p><a href="'+url+'" target="_blank" rel="noopener noreferrer">'+n+' ↗</a><br>'+desc+'</p>').join(''))
 e.showModal()
}
