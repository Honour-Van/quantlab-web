export const palette = ['#39dfbc','#9990ff','#f4b765','#619fff','#fa849b','#64ddeb','#e187f8']
export const pct = (x, sign=false) => x == null ? '—' : (sign && x>0 ? '+' : '')+(100*x).toFixed(2)+'%'
export const esc = x => String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let uid = 0
const path = (values, x, y) => values.map((n,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(n).toFixed(2)).join('')
const fill = (id,color,alpha) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="${alpha}"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>`
export function spark(values,color,small=false) {
  const id = 'spark'+uid++
  // Show the intraperiod shape at a readable horizontal resolution.
  const step = Math.max(1,Math.ceil(values.length/48))
  const sampled = values.filter((_,i)=>i%step===0 || i===values.length-1)
  if (sampled.length === 1) sampled.push(sampled[0])
  const lo = Math.min(...sampled), hi = Math.max(...sampled)
  const d = path(sampled,i=>2+116*i/(sampled.length-1),v=>hi===lo ? 26 : 42-37*(v-lo)/(hi-lo))
  return `<svg viewBox="0 0 120 52" preserveAspectRatio="none" class="${small?'table-spark':'spark'}" aria-hidden="true">
    ${fill(id,color,0.24)}
    <path d="${d}L118 52H2Z" fill="url(#${id})"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" stroke-width="${small?1.45:1.9}"/>
  </svg>`
}

export function ring(rows, average) {
  let offset = 0
  const arcs = rows.map(({weight,symbol,color},i)=>{
    const start = offset
    offset += weight * 100
    if (weight < 0.00001) return ''
    const gap = weight>=0.99999 ? 0 : Math.min(weight*20,0.65)
    return `<circle class="arc" data-slice="${i}" r="43" cx="52" cy="52" stroke="${color}" stroke-width="12" pathLength="100"
      stroke-dasharray="${weight*100-gap} 100" stroke-dashoffset="${-start-gap/2}"><title>${esc(symbol)} ${pct(weight)}</title></circle>`
  }).join('')
  return `<div class="ring-box"><div class="ring"><svg viewBox="0 0 104 104" fill="none" role="img" aria-label="平均持仓权重">${arcs}</svg>
    <div class="center"><strong>${pct(average)}</strong><span>平均仓位</span></div></div></div>
    <div class="alloc-list">${rows.map((r,i)=>`<button data-slice="${i}"><span class="color-label"><i class="dot" style="--c:${r.color}"></i>${esc(r.symbol)}</span><strong>${pct(r.weight)}</strong></button>`).join('')}</div>`
}

export function plot(node, lines, dates) {
  const width = node.clientWidth, height = node.clientHeight
  if (!width || !height || !lines.length) return
  const compact = width < 550
  let low = 0, high = 0
  for (const {values} of lines) for (const v of values) {
    low = Math.min(low,v); high = Math.max(high,v)
  }
  const unit = Math.max(.01,(high-low)*100 / (compact?5:6))
  const base = 10**Math.floor(Math.log10(unit))
  const step = [1,2,2.5,5,10].find(k=>k*base >= unit)*base
  const min = Math.floor(low*100/step)*step, max = Math.ceil(high*100/step)*step || (min<0?0:step)
  const digits = step < 1 ? 2 : (step % 1 ? 1 : 0)
  const left = (compact?39:50) + (digits ? 16 : 0), right = width-(compact?14:22), top = 14, bottom = height-35
  const x = i => left+(right-left)*i/(dates.length-1)
  const y = v => top+(bottom-top)*(max-v*100)/(max-min)
  const id = 'shade'+uid++
  let grid = ''
  for(let tick = 0; tick<=Math.round((max-min)/step); tick++) {
    const v = max - tick*step, ty = y(v/100)
    grid += `<line x1="${left}" x2="${right}" y1="${ty}" y2="${ty}" stroke="${v===0?'#3b495a':'#293441'}" stroke-dasharray="${v===0?'0':'4 5'}"/><text x="${left-10}" y="${ty+4}" text-anchor="end">${v.toFixed(digits)}%</text>`
  }
  const ticks = Math.min(dates.length,Math.max(3, Math.min(9, Math.round((right-left)/100))))
  for(let j=0;j<ticks;j++) {
    const i = Math.round(j*(dates.length-1)/(ticks-1))
    const day = dates[i]
    grid += `<text x="${x(i)}" y="${height-8}" text-anchor="${j===0?'start':j===ticks-1?'end':'middle'}">${dates.length>150?day.slice(0,7):day.slice(5)}</text>`
  }
  const strokes = lines.map(({values,color},i)=>{
    const d = path(values,x,y)
    return `${!i ? fill(id,color,.21)+`<path d="${d}L${right} ${bottom}H${left}Z" fill="url(#${id})"/>`:''}
      <path d="${d}" fill="none" stroke="${color}" stroke-width="${i?1.9:2.25}" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${right}" cy="${y(values.at(-1))}" r="4" fill="${color}" stroke="#121923" stroke-width="1.5"/>`
  }).reverse().join('')
  node.innerHTML = `<svg width="${width}" height="${height}">${grid}${strokes}<g class="cursor"></g></svg><div class="tooltip" hidden></div>`
  const tooltip = node.querySelector('.tooltip'), cursor = node.querySelector('.cursor')
  let index=dates.length-1
  function focus(i) {
    index = Math.min(dates.length-1,Math.max(0,i))
    const cx = x(index)
    cursor.innerHTML = `<path d="M${cx} ${top}V${bottom}" stroke="#8395ad" stroke-dasharray="4 3"/>` +
      lines.map(l=>`<circle cx="${cx}" cy="${y(l.values[index])}" fill="${l.color}" r="4" stroke="#101822" stroke-width="2"/>`).join('')
    tooltip.innerHTML = `<span>${dates[index]}</span>`+lines.map(l=>`<div class="flex">${esc(l.name)}<b style="color:${l.color}">${pct(l.values[index],true)}</b></div>`).join('')
    tooltip.hidden = false
    tooltip.style.left = Math.max(0,cx+tooltip.offsetWidth+15 > width ? cx-tooltip.offsetWidth-12 : cx+12)+'px'
    tooltip.style.top = '6px'
  }
  node.onpointermove = e => focus(Math.round((e.clientX-node.getBoundingClientRect().left-left)/(right-left)*(dates.length-1)))
  node.onpointerleave = node.onblur = ()=>{cursor.replaceChildren();tooltip.hidden = true}
  node.onkeydown = e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight') {e.preventDefault();focus(index+(e.key==='ArrowLeft'?-1:1))}
  }
}
