import {readDefault,validate,allocation,traces} from './data.js'
import {pct,esc,spark,plot,ring,palette} from './charts.js'
import {icon} from './icons.js'

const $=s=>document.querySelector(s)
const app=$('#app'),modal=$('#modal')
const pages={overview:'回测概览',compare:'策略对比',trades:'交易明细',data:'数据管理'}
const stages=new Map([['train','训练集'],['validation','验证集'],['test','测试集']])
const names=new Map([['momentum','动量趋势策略'],['no_trend_filter','无趋势过滤'],['cost_stress','高成本情景'],['equal_weight','等权策略'],['buy_hold','买入持有']])
const reasons=new Map([['filled','全部成交'],['previous_volume_cap','前日成交量限制'],['cash_constraint','可用资金不足'],['opening_limit','开盘涨跌停'],['halted','停牌']])
const help={
  ret:['累计收益率','期末权益除以初始资金后减 1，包含交易费用和滑点。右侧小图展示累计收益变化。'],
  vol:['年化波动率','日收益率的样本标准差乘以 √252。小图展示 20 个交易日的滚动年化波动率。'],
  sharpe:['夏普比率','假设无风险利率为零，日平均收益率除以日收益率标准差，再乘以 √252。小图为 20 日滚动值，零波动时小图按 0 绘制。'],
  dd:['最大回撤','每日权益相对截至当日的最高权益的跌幅，取区间内最深的一次。小图为每日回撤。'],
  allocation:['持仓分布','每日收盘时各标的市值占总权益的比例，在整个窗口内的算术平均值。平均仓位为非现金资产的平均权重。']
}
let bundle,original,page,stage=0,variant=0,span=0,currentPage=1
let hidden=new Set(),filters={},sortKey='',sortDirection=-1
let toastTimer,currentLines,currentDates,weights
const selectedWindow=()=>bundle.windows[stage]
const series=()=>selectedWindow().series
const selected=()=>series()[variant]
const display=s=>names.get(s.id)||s.id
const windowName=w=>stages.get(w.name)||w.name
const color=i=>palette[i%palette.length]
const sign=v=>v>0?'positive':v<0?'negative':''
const num=(v,d=2)=>v==null?'—':v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const money=v=>'¥'+num(v)
const range=s=>s.nav[0].date+' — '+s.nav.at(-1).date
const info=k=>`<button class="info" data-help="${k}" aria-label="${help[k][0]}说明" title="${help[k][1]}">${icon('info')}</button>`
const button=(action,text,ico,cls='btn')=>`<button class="${cls}" data-action="${action}">${ico?icon(ico):''}${text}</button>`
const iconButton=(action,text,ico,cls='icon')=>`<button class="${cls}" data-action="${action}" title="${text}" aria-label="${text}">${icon(ico)}</button>`
const description=pairs=>`<dl>${pairs.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
function dropdown(key,label,choices,value,ico,short) {
  const options=choices.map(([v,text])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(text)}</option>`).join('')
  return `<label class="select" ${short?'data-short="'+esc(short)+'"':''}>${ico?icon(ico):''}<select aria-label="${label}" data-key="${key}">${options}</select>${icon('down')}</label>`
}
function heading() {
  const status=bundle.synthetic?icon('lab')+'合成数据':'历史模拟'
  const strategy=dropdown('variant','当前策略',series().map((s,i)=>[i,display(s)]),variant,'layers')
  const windowSelect=dropdown('stage','回测窗口',bundle.windows.map((w,i)=>[i,windowName(w)+' · '+range(w.series[0])]),stage,'calendar',windowName(selectedWindow()))
  const label=page==='data'?'导出归档 JSON':page==='trades'?'导出筛选后的交易 CSV':'导出策略指标 CSV'
  return `<div class="heading"><div class="title"><h1>${pages[page]}</h1><span class="chip">${status}</span></div>
  <div class="controls">${page==='overview'||page==='trades'?strategy:''}${page==='data'?'':windowSelect}${iconButton('download',label,'download','btn square')}</div></div>`
}
function metricsCards() {
  const s=selected(),m=s.metrics,data=traces(s,bundle.capital)
  const metrics=[
    ['ret',pct(m.total_return,true),sign(m.total_return),m.total_return<0?'#ff7b86':color(0)],
    ['vol',pct(m.annual_vol),'','#699dff'],
    ['sharpe',num(m.sharpe_rf0),'','#af8aff'],
    ['dd',pct(m.max_drawdown),'negative','#ff7b86']
  ]
  return `<section class="metrics" aria-label="策略指标">${metrics.map(([k,v,cls,col])=>`<div class="metric">
  <div class="metric-title">${help[k][0]}${info(k)}</div><div class="value ${cls}">${v}</div>${spark(data[k],col)}</div>`).join('')}</section>`
}
function distribution() {
  const s=selected(),list=allocation(s,bundle.symbols)
  const cash=list.pop()
  const rows=list.slice(0,list.length>3?2:3)
  if(list.length>3) rows.push({symbol:'其他标的',weight:list.slice(2).reduce((sum,r)=>sum+r.weight,0)})
  weights=[...rows.map((row,i)=>({...row,color:color(i)})),{...cash,color:'#58687e'}]
  return `<section class="panel distribution"><div class="panel-head"><h2>持仓分布 ${info('allocation')}</h2></div>
  ${ring(weights,s.metrics.mean_exposure)}</section>`
}
function buildLines(){
  const data=series()
  const base=data.findIndex(s=>s.strategy==='equal_weight')
  const compare=base!==-1&&base!==variant?base:variant===0?1:0
  const indexes=page==='compare'?data.map((_,i)=>i):[variant,compare].filter(i=>data[i])
  const dates=data[0].nav.map(r=>r.date)
  const end=new Date(dates.at(-1)+'T00:00:00Z')
  const day=end.getUTCDate()
  end.setUTCDate(1)
  end.setUTCMonth(end.getUTCMonth()-span)
  end.setUTCDate(Math.min(day,new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate()))
  const cutoff=end.toISOString().slice(0,10)
  const start=span?Math.min(dates.length-2,dates.findIndex(d=>d>=cutoff)):0
  currentDates=dates.slice(start)
  currentLines=indexes.map((idx,i)=>{
    const s=data[idx]
    return {name:display(s),color:page==='compare'?color(idx):color(i),idx,values:s.nav.slice(start).map(row=>row.equity/s.nav[start].equity-1)}
  })
  if(currentLines.every(l=>hidden.has(l.idx))) hidden.clear()
}
function legend(){
  return `<div class="legend">${currentLines.map(l=>`<button class="${hidden.has(l.idx)?'off':''}" aria-pressed="${!hidden.has(l.idx)}" data-line="${l.idx}" style="--c:${l.color}"><span class="line-key"></span>${esc(l.name)}<b>${pct(l.values.at(-1),true)}</b></button>`).join('')}</div>`
}
const chartNode='<div class="chart" tabindex="0" role="figure" aria-label="累计收益曲线，可用左右方向键逐日查看"></div>'
function chartCard() {
  return `<section class="panel chart-card"><div class="panel-head"><h2>收益曲线</h2><div class="actions">
  <div class="segments" role="group" aria-label="曲线时间范围">${[1,3,6,0].map(n=>`<button class="${n===span?'active':''}" data-span="${n}" aria-pressed="${n===span}">${n?n+'个月':'全部'}</button>`).join('')}</div>
  ${iconButton('expand','放大收益曲线','expand')}</div></div>${legend()}${chartNode}
  ${span?'<p class="range-note">曲线以区间首日为基准，其他指标仍按完整窗口计算。</p>':''}</section>`
}
const draw=node=>plot(node,currentLines.filter(l=>!hidden.has(l.idx)),currentDates)
const observer=new ResizeObserver(entries=>{
  for(const {target} of entries) if(target.isConnected&&currentLines) draw(target)
})
const columns=[
  ['total_return','累计收益率',v=>pct(v,true)],['cagr','年化收益率',v=>pct(v,true)],
  ['annual_vol','年化波动率',pct],['sharpe_rf0','夏普比率',v=>num(v)],['max_drawdown','最大回撤',pct],
  ['gross_turnover_over_mean_equity','双边换手',v=>num(v)+'×']
]
function strategyTable(){
  const comparison=page==='compare'
  let unused=2
  const rows=series().map((s,i)=>({s,i,col:currentLines.find(l=>l.idx===i)?.color||color(unused++)}))
  if(sortKey) rows.sort((a,b)=>sortDirection*(a.s.metrics[sortKey]-b.s.metrics[sortKey]))
  const cols=comparison?[...columns,['fees','手续费',money],['slippage','滑点成本',money]]:columns
  const headings=cols.map(([k,title])=>`<th><button data-sort="${k}">${title}${k===sortKey?(sortDirection>0?'▴':'▾'):icon('sort')}</button></th>`).join('')
  const body=rows.map(({s,i,col})=>{
    const active=!comparison&&i===variant
    const cells=cols.map(([k,_,format])=>`<td class="${['total_return','cagr','max_drawdown'].includes(k)?sign(s.metrics[k]):''}">${format(s.metrics[k])}</td>`).join('')
    return `<tr class="${active?'current':''}"><td><button class="cell" data-variant="${i}"><i class="dot" style="--c:${col}"></i>${esc(display(s))}${active?'<span class="tag">当前</span>':''}</button></td>
      ${cells}${comparison?'':'<td>'+spark(s.nav.map(row=>row.equity),col,true)+'</td>'}</tr>`
  }).join('')
  return `<section class="panel section-table">
  <div class="panel-head"><h2>策略表现</h2>${comparison?'<span class="mini muted">点击策略名称查看概览</span>':'<a href="#compare" class="link">对比策略 '+icon('compare')+'</a>'}</div>
  <div class="table-scroll"><table><thead><tr><th>策略名称</th>${headings}${comparison?'':'<th>收益走势</th>'}</tr></thead><tbody>${body}</tbody></table></div></section>`
}

const status=o=>o.filled===0?'未成交':o.filled===o.requested?'全部成交':'部分成交'
function filteredOrders(){
  return selected().orders.map((o,i)=>({...o,i})).reverse().filter(o=>
    (!filters.symbol||o.symbol===filters.symbol)&&(!filters.side||o.side===filters.side)&&(!filters.status||status(o)===filters.status))
}
function trades(){
  const rows=filteredOrders(), pageCount=Math.ceil(rows.length/12)||1
  const controls=dropdown('symbol','标的',[['','全部标的'],...bundle.symbols.map(s=>[s,s])],filters.symbol)+
    dropdown('side','交易方向',[['','全部方向'],['BUY','买入'],['SELL','卖出']],filters.side)+
    dropdown('status','成交状态',[['','全部状态'],...['全部成交','部分成交','未成交'].map(x=>[x,x])],filters.status)
  const body=rows.slice((currentPage-1)*12,currentPage*12).map(o=>`<tr>
    <td>${o.date}</td><td>${esc(o.symbol)}</td><td class="${o.side==='BUY'?'positive':'negative'}">${o.side==='BUY'?'买入':'卖出'}</td>
    <td>${num(o.price,4)}</td><td>${num(o.filled,0)}</td><td>${money(o.notional)}</td><td>${money(o.fee)}</td>
    <td>${status(o)}</td><td><button class="link" data-order="${o.i}">详情</button></td></tr>`).join('')
  return `<section class="panel trades"><div class="panel-head"><h2>订单记录</h2><div class="controls">${controls}</div></div>
    <div class="table-scroll"><table><thead><tr>${['交易日期','标的','方向','成交价','成交份数','成交金额','手续费','成交状态','操作'].map(x=>'<th>'+x+'</th>').join('')}</tr></thead>
    <tbody>${body||'<tr><td class="empty" colspan="9">当前条件下没有订单</td></tr>'}</tbody></table></div>
    <div class="pager">共 ${rows.length} 笔订单<div class="flex"><button class="icon" data-change="-1" aria-label="上一页" ${currentPage===1?'disabled':''}>${icon('prev')}</button>${currentPage} / ${pageCount}<button class="icon" data-change="1" aria-label="下一页" ${currentPage===pageCount?'disabled':''}>${icon('next')}</button></div></div></section>`
}
const guide=()=>`<p>在 QuantLab 项目根目录中，将已完成的回测导出成 JSON。将命令中的 &lt;实验目录&gt; 替换为实际目录名。</p><code>python3 -m quantlab.web runs/&lt;实验目录&gt; -o quantlab.json</code><p>导入生成的 quantlab.json 即可浏览。文件只在当前页面中读取，刷新页面会恢复默认归档。</p>`
function dataPage(){
  return `<section class="panel details"><h2>当前回测归档</h2>
    ${description([['快照 ID',bundle.snapshot],['数据来源',bundle===original?'默认归档':'本次导入 · 仅当前标签页'],['初始资金',money(bundle.capital)],['标的池',bundle.symbols.join('、')]])}
    <p>${bundle.synthetic?'当前为合成行情，无法用于判断真实市场收益。':'当前为导入的历史模拟，尚未核验实盘成交。'}</p>
    <div class="actions">${button('import','导入回测','upload','primary')}${button('download','导出归档','download')}${bundle!==original?button('reset','恢复默认数据'):''}</div>
    </section>
    <section class="panel section-table"><div class="panel-head"><h2>回测窗口</h2></div><div class="table-scroll"><table><thead><tr><th>窗口</th><th>日期范围</th><th>交易日</th><th>策略数</th><th>操作</th></tr></thead>
    <tbody>${bundle.windows.map((w,i)=>`<tr><td>${esc(windowName(w))}</td><td>${range(w.series[0])}</td><td>${w.series[0].nav.length}</td><td>${w.series.length}</td><td><button class="link" data-stage="${i}">查看概览</button></td></tr>`).join('')}</tbody></table></div></section>
    <section class="panel details"><h2>接入本地实验</h2>${guide()}</section>`
}

function render() {
  observer.disconnect()
  const hash=location.hash.slice(1)
  page=Object.hasOwn(pages,hash)?hash:'overview'
  document.title=pages[page]+' · QuantLab'
  document.querySelectorAll('nav a').forEach(link=>{
    if(link.hash==='#'+page) link.setAttribute('aria-current','page')
    else link.removeAttribute('aria-current')
  })
  $('#disclaimer').textContent = bundle.synthetic?'合成数据演示，仅供研究，不代表真实投资收益。':'历史回测仅供研究，不代表未来收益。'
  buildLines()
  let body
  switch(page) {
    case 'overview': body=metricsCards()+'<div class="dashboard">'+chartCard()+distribution()+'</div>'+strategyTable();break
    case 'compare': body=chartCard()+strategyTable();break
    case 'trades': body=trades();break
    case 'data': body=dataPage();break
  }
  app.innerHTML=heading()+body
  if($('.chart')) observer.observe($('.chart'))
  if(page==='overview') {
    document.querySelectorAll('[data-slice]').forEach(element=>{
      const i=Number(element.dataset.slice)
      function highlight(on) {
        $('.center strong').textContent=pct(on?weights[i].weight:selected().metrics.mean_exposure)
        $('.center span').textContent=on?weights[i].symbol:'平均仓位'
        document.querySelectorAll('.arc').forEach(arc=>arc.style.opacity=!on||Number(arc.dataset.slice)===i?1:.32)
      }
      element.onmouseenter=element.onfocus=()=>highlight(true)
      element.onmouseleave=element.onblur=()=>highlight(false)
    })
  }
}

function resetView() {
  span=0; hidden.clear(); sortKey=''; filters={}; currentPage=1
}
function setStage(index) {
  const id=selected().id
  stage=index
  variant=Math.max(0,series().findIndex(s=>s.id===id))
  resetView()
}
function load(bundleData) {
  bundle=bundleData
  stage=variant=0
  resetView()
  render()
}
function show(title,contents,wide=false) {
  modal.className=wide?'wide':''
  modal.innerHTML=`<div class="panel-head"><h2 id="dialog-title">${esc(title)}</h2>${iconButton('close','关闭','close')}</div>${contents}`
  modal.showModal()
  if(wide) observer.observe(modal.querySelector('.chart'))
}
function notify(text) {
  clearTimeout(toastTimer)
  $('#toast').textContent=text
  $('#toast').hidden=false
  toastTimer=setTimeout(()=>$('#toast').hidden=true,4000)
}
function save(filename,body,type) {
  const url=URL.createObjectURL(new Blob([body],{type}))
  const link=document.createElement('a')
  link.href=url
  link.download=filename
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function csv(name,rows) {
  if(!rows.length) return notify('没有可导出的记录')
  const keys=Object.keys(rows[0])
  const quote=value=>{
    const prefix = typeof value==='string' && /^\s*[=+\-@]/.test(value)?"'":''
    return '"'+prefix+String(value??'').replaceAll('"','""')+'"'
  }
  const text=[keys,...rows.map(row=>keys.map(k=>row[k]))].map(row=>row.map(quote).join(',')).join('\r\n')
  save(name+'.csv','\uFEFF'+text,'text/csv;charset=utf-8')
}
function download() {
  const name=selectedWindow().name
  if(page==='data') save('quantlab.json',JSON.stringify(bundle),'application/json')
  else if(page==='trades') csv(name+'-'+selected().id+'-orders',filteredOrders().map(o=>selected().orders[o.i]))
  else csv(name+'-summary', series().map(s=>({window:name,variant:s.id,...s.metrics})))
}

document.querySelectorAll('[data-icon]').forEach(n=>n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon)))
window.addEventListener('hashchange',()=>{
  if(!bundle) return
  if(modal.open) modal.close()
  resetView()
  render()
  window.scrollTo(0,0)
})
document.addEventListener('change',e=>{
  const key=e.target.dataset.key
  if(!key) return
  const value=e.target.value
  if(key==='variant') {variant=Number(value);resetView()}
  else if(key==='stage') setStage(Number(value))
  else {filters[key]=value;currentPage=1}
  render()
})
modal.addEventListener('close',()=>{
  const chart=modal.querySelector('.chart')
  if(chart) observer.unobserve(chart)
  modal.replaceChildren()
})
modal.addEventListener('click',e=>{
  if(e.target===modal) {
    const box=modal.getBoundingClientRect()
    if(e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) modal.close()
  }
})
document.addEventListener('click',e=>{
  const element=e.target.closest('button, .arc')
  if(!element) return
  const d=element.dataset
  if(d.help) return show(help[d.help][0],'<p>'+help[d.help][1]+'</p>')
  if(d.slice!=null) return show('平均持仓分布',description(allocation(selected(),bundle.symbols).map(r=>[r.symbol,pct(r.weight)]))+'<p>'+help.allocation[1]+'</p>')
  if(d.order!=null) {
    const o=selected().orders[Number(d.order)]
    return show(o.symbol+' · '+(o.side==='BUY'?'买入':'卖出'),description([
      ['信号日',o.signal_date],['订单日',o.date],['委托份数',num(o.requested,0)],['成交份数',num(o.filled,0)],
      ['成交价',num(o.price,4)],['成交金额',money(o.notional)],['手续费',money(o.fee)],['滑点成本',money(o.slippage_cost)],
      ['成交状态',status(o)],['执行说明',reasons.get(o.reason)||o.reason]]))
  }
  if(d.line!=null) {
    const i=Number(d.line)
    if(hidden.has(i)) hidden.delete(i)
    else if(currentLines.filter(l=>!hidden.has(l.idx)).length>1) hidden.add(i)
    else if(!modal.open) return notify('请至少保留一条收益曲线')
    document.querySelectorAll('.legend').forEach(l=>l.outerHTML=legend())
    document.querySelectorAll('.chart').forEach(draw)
    return
  }
  if(d.action) {
    switch(d.action){
      case 'close':return modal.close()
      case 'expand':return show('收益曲线 · '+currentDates[0]+' 至 '+currentDates.at(-1),legend()+chartNode,true)
      case 'import':return show('导入回测',guide()+button('pick','选择 JSON 文件','upload','primary'))
      case 'pick':$('#import').click();return
      case 'help':return show('使用指南',`<h3>浏览回测</h3><p>选择策略和回测窗口。每个窗口从初始资金独立开始。切换图表范围可查看区间收益，点击图例隐藏或恢复曲线。</p>
        <h3>比较与核对</h3><p>在策略对比页点击指标表头排序。在交易明细页筛选标的、方向和成交状态。下载按钮会导出当前窗口的指标或筛选后的订单。</p><h3>导入新实验</h3>${guide()}`)
      case 'reset':if(!original) return location.reload()
        load(original);notify('已恢复默认数据');return
      case 'download':download();return
      case 'retry':location.reload();return
    }
  }
  if(d.variant!=null || d.stage!=null) {
    if(d.variant!=null) {variant=Number(d.variant);resetView()}
    else setStage(Number(d.stage))
    if(page!=='overview') {location.hash='overview';return}
    window.scrollTo({top:0,behavior:'smooth'})
  } else if(d.span!=null) span=Number(d.span)
  else if(d.change) currentPage+=Number(d.change)
  else if(d.sort) {sortDirection=sortKey===d.sort?-sortDirection:-1;sortKey=d.sort}
  else return
  render()
})
$('#import').onchange=async e=>{
  const file=e.target.files[0]
  if(!file) return
  e.target.value=''
  try {
    const parsed=validate(JSON.parse(await file.text()))
    modal.close()
    load(parsed)
    notify('回测归档已导入')
  } catch(err) {
    const message=err instanceof SyntaxError || err instanceof TypeError ? '无法解析文件，请选择 QuantLab 导出的完整 JSON 归档。':err.message
    show('导入失败',`<p>${esc(message)}</p>`+button('pick','重新选择','upload','primary'))
  }
}
try {
  original=await readDefault()
  if(!bundle) load(original)
} catch {
  if(!bundle) app.innerHTML=`<section class="panel details"><h2>无法加载默认数据</h2><p>请检查 data.json 是否完整，并通过本地 HTTP 服务或静态网站打开页面。</p><div class="actions">${button('retry','重试')}${button('import','导入回测','upload','primary')}</div></section>`
}
