'use strict'
const $=id=>document.getElementById(id),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const defaults=()=>[['骑行时间',85],['靠近地铁',15]]
const s=JSON.parse(localStorage.rentGIS||'null')||{weights:defaults(),places:[],scores:{},layers:{}}
const save=()=>localStorage.rentGIS=JSON.stringify(s)
const ll=([x,y])=>[y,x],dist=(a,b)=>Math.hypot((a[0]-b[0])*96300,(a[1]-b[1])*111000)
const map=L.map('map',{preferCanvas:true}),groups={},nodes=new Map()
const colors=['#009e81','#f2a516','#e86442','#007c70','#4750bb','#ac4686','#577585','#ce4854']
const names=['10 分钟','15 分钟','20 分钟','小区','地铁站','便利店 / 超市','骑行路网','信号灯']
const auto=['骑行时间','靠近地铁','购物便利'],preset=[...auto,'租金满意度','居住品质','停车充电','环境舒适度']
let data,candidates,origin,mode,selected,ranking=[],route=L.layerGroup().addTo(map),marker
const startPoint=[120.181834,30.142456]
map.createPane('areaPane').style.zIndex=350
map.setView(ll(s.point||startPoint),13)
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · ODbL'}).addTo(map)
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
  save()
 }
 $('layers').append(label)
})
function closest(p,items,coord=x=>x){
 let d=Infinity,v
 for(const a of items){
  const m=dist(p,coord(a))
  if(m<d){d=m;v=a}
 }
 return [v,d]
}
function build(){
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
 for(const [i,items] of [[4,data.metro],[5,data.shops],[7,data.lights]]){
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
 marker=L.marker(ll(point),{icon:L.divIcon({className:'pin',html:'★',iconSize:[30,30]}),zIndexOffset:1000}).bindTooltip('工作终点').addTo(map)
 $('locationText').textContent=(s.point?'自选终点':'先临三维园区 · D 座待校准')+' · 接驳约 '+Math.round(offset)+' m'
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
  for(const [weight,opacity] of [[3,.68]])L.polyline(lines[i],{color:colors[i],weight,opacity,interactive:false}).addTo(groups[i])
 }
 drawAreas(reachable,speed)
 candidates=[]
 for(const p of [...data.homes,...s.places]){
  const [v,d]=snap(p)
  const t=(v.t/10+d/speed)/60
  if(t>20||d>800)continue
  const [station,m]=closest(p,data.metro),[,shop]=closest(p,data.shops)
  candidates.push({p,v,t,d,station,m,id:p.join('|'),values:[Math.min(100,115-t*3),100*Math.exp(-m/1800),Math.max(0,100-shop/15)]})
 }
 selected=null
 route.clearLayers()
 $('hint').textContent=reachable.length?'彩色路段为预计可达范围 · 点击小区查看路线':'附近路网不可达，请重新校准'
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
 document.querySelectorAll('#weights small').forEach((el,i)=>{
  const w=s.weights[i][1]
  el.textContent=w+' · '+(100*w/(total||1)).toFixed(1)+'%'
 })
 $('note').textContent=total?'滑动调整相对权重，右侧显示实际占比。手填项未完成时暂不排名。':'请至少添加一个权重大于 0 的指标'
 if(candidates)render()
}
$('add').onclick=()=>{
 const name=$('kind').value||prompt('输入手动评分项名称')?.trim()
 if(!name)return
 if(s.weights.some(a=>a[0]===name)||name.length>20)return alert('名称已存在或超过 20 字')
 s.weights.push([name,10]);weights()
}
$('reset').onclick=()=>{s.weights=defaults();weights()}
function score(c){
 let sum=0,total=0
 for(const [n,w] of s.weights){
  if(!w)continue
  const v=auto.includes(n)?c.values[auto.indexOf(n)]:s.scores[c.id]?.[n]
  if(!Number.isFinite(v))return null
  sum+=v*w;total+=w
 }
 return total?sum/total:null
}
function render(){
 groups[3].clearLayers()
 $('list').replaceChildren()
 ranking=candidates.filter(c=>c.t<=+$('limit').value&&c.p[2].includes($('search').value.trim()))
 ranking.forEach(c=>c.score=score(c))
 ranking.sort((a,b)=>(b.score??-1)-(a.score??-1)||a.t-b.t)
 $('count').textContent=ranking.length+' 处'
 if(!ranking.length)$('list').textContent='暂无匹配结果，试试放宽时间或调整终点。'
 if(selected&&!ranking.includes(selected)){selected=null;route.clearLayers()}
 ranking.forEach((c,i)=>{
  const label=c.score===null?'待补':c.score.toFixed(1),rank=c.score===null?'·':i+1
  const card=document.createElement('button')
  card.className='card'+(selected===c?' chosen':'')
  card.innerHTML='<section><span class="num">'+rank+'</span><b>'+esc(c.p[2])+'</b><strong>'+label+'</strong></section><small>骑行 '+c.t.toFixed(1)+' 分 · '+esc(c.station[2])+'站 '+Math.round(c.m)+' m</small>'
  card.onclick=()=>show(c)
  $('list').append(card)
  const mark=i<10&&c.score!==null?L.marker(ll(c.p),{icon:L.divIcon({className:'pin',html:String(rank),iconSize:[28,28]})}):L.circleMarker(ll(c.p),{radius:6,weight:2,color:'white',fillColor:colors[3],fillOpacity:1})
  mark.bindTooltip(esc(c.p[2])+' · '+label).on('click',()=>show(c)).addTo(groups[3])
 })
}
function show(c){
 selected=c;route.clearLayers()
 const path=[]
 for(let v=c.v;v;v=v.next)path.push(ll(v.p))
 L.polyline(path,{weight:6,color:'#203f88'}).addTo(route)
 L.polyline([[ll(c.p),path[0]],[path.at(-1),ll(origin)]],{dashArray:'4 5',color:'#203f88'}).addTo(route)
 map.fitBounds([ll(c.p),...path,ll(origin)],{padding:[32,32],maxZoom:16})
 const e=$('edit')
 e.innerHTML='<h3>'+esc(c.p[2])+'</h3><p>预计骑行 '+c.t.toFixed(1)+' 分钟 · 小区接驳 '+Math.round(c.d)+' m<br>最近地铁 '+esc(c.station[2])+'站 · 直线 '+Math.round(c.m)+' m</p>'
 const fields=[]
 for(const [n] of s.weights){
  const row=document.createElement('section')
  row.textContent=n
  if(auto.includes(n))row.append(c.values[auto.indexOf(n)].toFixed(1)+' 分')
  else{
   const input=document.createElement('input')
   Object.assign(input,{type:'number',min:0,max:100,placeholder:'0–100',value:s.scores[c.id]?.[n]??''})
   fields.push([n,input]);row.append(input)
  }
  e.append(row)
 }
 const ok=document.createElement('button')
 ok.className='primary';ok.textContent=fields.length?'保存评分并查看路线':'查看路线'
 ok.onclick=()=>{
  if(fields.some(([,f])=>!f.reportValidity()))return
  const vals=s.scores[c.id]??={}
  for(const [n,f] of fields)vals[n]=f.value===''?null:+f.value
  save();render();e.close()
 }
 e.append(ok)
 const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>e.close();e.append(close)
 if(s.places.includes(c.p)){
  const del=document.createElement('button');del.textContent='移除自选点'
  del.onclick=()=>{s.places.splice(s.places.indexOf(c.p),1);save();e.close();compute()};e.append(del)
 }
 e.showModal()
}
function pick(key){
 mode=mode===key?null:key
 $('map').style.cursor=mode?'crosshair':''
 $('hint').textContent=mode?'点击地图选择位置，再按原按钮取消':'彩色路段为预计可达范围'
 if(mode)$('map').scrollIntoView({block:'nearest'})
}
$('move').onclick=()=>pick('move')
$('newPlace').onclick=()=>pick('place')
map.on('click',e=>{
 if(!mode||!data)return
 const p=[e.latlng.lng,e.latlng.lat]
 if(snap(p)[1]>800)return alert('距离收录路网过远，请重新选点')
 if(mode==='move')s.point=p
 else{
  const name=prompt('小区名称')?.trim()
  if(!name)return
  s.places.push([...p,name])
 }
 pick(mode);save();compute()
})
$('speed').onchange=()=>{s.speed=$('speed').value;save();compute()}
$('speed').value=s.speed||18
$('home').onclick=()=>map.setView(ll(s.point||startPoint),13)
$('limit').onchange=$('search').oninput=()=>{if(candidates)render()}
weights()
fetch('data.json').then(r=>r.json()).then(d=>{data=d;build()}).catch(err=>{$('hint').textContent='路网加载失败，请刷新重试';console.error(err)})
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
   img.data[4*n+3]=border?195:46
  })
  ctx.putImageData(img,0,0)
  L.imageOverlay(canvas.toDataURL(),bounds,{zIndex:3-i,interactive:false,pane:'areaPane'}).addTo(groups[i])
 }
}

