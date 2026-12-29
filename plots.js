// Native SVG keeps the static site self-contained under its same-origin CSP.
export const series = ['分红再投', '分红留存', '仅看价格']
const colors = ['var(--mint)', 'var(--blue)', 'var(--gold)']
export const signed = (p) => `${p > 0 ? '+' : ''}${p.toFixed(2)}%`
const label = (x, y, s, align = 'middle', extra = '') =>
  `<text x="${x}" y="${y}" text-anchor="${align}" ${extra}>${s}</text>`
const svg = (w, h, content) =>
  `<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}" aria-hidden="true">${content}</svg>`
const line = (x, y, X, Y) => `<path d="M${x},${y} L${X},${Y}" class="gridline"/>`
const clamp = (v, low, high) => Math.min(high, Math.max(low, v))
const dot = (x, y, color, r = 4) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="var(--surface)" stroke-width="1.5"/>`

// Use calendar time, since weekly data also contains exceptional daily peaks and troughs.
export function returnsChart(el, points) {
  const w = el.clientWidth,
    h = el.clientHeight
  if (!w || !h) return
  const start = Date.parse(points[0][0]),
    end = Date.parse(points.at(-1)[0])
  const left = 43,
    right = w - 15,
    top = 13,
    bottom = h - 31
  const values = points.flatMap((d) => d.slice(1).map((x) => 100 * x))
  const min = Math.min(...values),
    max = Math.max(...values)
  const step = [1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50, 100].find((s) => (max - min) / s <= 5.7) || 100
  const lo = Math.floor(min / step) * step,
    hi = Math.ceil(max / step) * step || step
  const x = (d) => left + ((right - left) * (Date.parse(d[0]) - start)) / (end - start)
  const y = (p) => bottom - ((bottom - top) * (100 * p - lo)) / (hi - lo)
  let markup = `<defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
    <stop stop-color="var(--mint)" stop-opacity=".22"/><stop offset="1" stop-color="var(--mint)" stop-opacity="0"/>
    </linearGradient></defs>`
  for (let v = lo; v <= hi; v += step) {
    const at = y(v / 100)
    markup += line(left, at, right, at) + label(left - 8, at + 4, v + '%', 'end')
  }
  const ticks = Math.min(7, Math.max(3, Math.floor((right - left) / 82)))
  for (let i = 0; i < ticks; i++) {
    const t = i / (ticks - 1)
    const month = new Date(start + (end - start) * t).toISOString().slice(0, 7)
    markup += label(
      left + (right - left) * t,
      h - 5,
      month,
      i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle',
    )
  }
  for (const i of [2, 1, 0]) {
    const path = points.map((d) => x(d).toFixed(1) + ',' + y(d[i + 1]).toFixed(1)).join(' ')
    if (i === 0)
      markup += `<polygon points="${left},${bottom} ${path} ${right},${bottom}" fill="url(#wash)"/>`
    markup += `<polyline fill="none" stroke-linejoin="round" points="${path}" stroke="${colors[i]}" stroke-width="${i === 0 ? 2.35 : 1.85}"/>`
    markup += dot(right, y(points.at(-1)[i + 1]), colors[i])
  }
  el.innerHTML = svg(w, h, markup + '<g class="cursor"></g>')
  const cursor = el.querySelector('.cursor')
  let index = points.length - 1
  function show(next) {
    index = clamp(next, 0, points.length - 1)
    const d = points[index],
      cx = x(d)
    const box = clamp(cx + (cx > w / 2 ? -188 : 14), 0, w - 174)
    const tip = series
      .map(
        (k, i) =>
          dot(15, 45 + i * 23, colors[i], 4) +
          label(28, 49 + i * 23, k, 'start') +
          label(161, 49 + i * 23, signed(d[i + 1] * 100), 'end', `fill="${colors[i]}"`),
      )
      .join('')
    cursor.innerHTML =
      `<path d="M${cx},${top}V${bottom}" stroke="#a7bdce" stroke-dasharray="3 4"/>` +
      colors.map((c, i) => dot(cx, y(d[i + 1]), c, 4.6)).join('') +
      `<g transform="translate(${box},8)"><rect width="174" height="110" rx="9" class="tip"/>
      ${label(13, 23, d[0], 'start')}${tip}</g>`
    el.setAttribute('aria-valuenow', index)
    el.setAttribute(
      'aria-valuetext',
      d[0] + ' ' + series.map((k, i) => k + signed(100 * d[i + 1])).join('，'),
    )
  }
  const move = (e) => {
    const at = e.clientX - el.getBoundingClientRect().left
    let a = 0,
      b = points.length - 1
    while (a < b) {
      const m = (a + b) >> 1
      if (x(points[m]) < at) a = m + 1
      else b = m
    }
    show(a && at - x(points[a - 1]) < x(points[a]) - at ? a - 1 : a)
  }
  el.onpointerdown = el.onpointermove = move
  el.onpointerleave = el.onblur = () => {
    cursor.replaceChildren()
  }
  el.onfocus = () => show(index)
  el.onkeydown = (e) => {
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: points.length - 1 }[e.key]
    if (next !== undefined) {
      e.preventDefault()
      show(next)
    }
    if (e.key === 'Escape') cursor.replaceChildren()
  }
}

export function dividendBars(el, data) {
  const w = el.clientWidth,
    h = el.clientHeight
  if (!w || !h) return
  const max = Math.max(...data.map((r) => r[1]))
  const space = w / data.length,
    bar = Math.min(space * 0.59, 48),
    base = h - 31
  const bars = data
    .map(([date, amount], i) => {
      const cx = space * (i + 0.5),
        y = base - (amount / max) * (base - 28)
      return `<g><title>${date} 除息，每份 ${amount.toFixed(3)} 元</title>
    <rect x="${cx - bar / 2}" y="${y}" width="${bar}" height="${base - y}" rx="4" fill="url(#cashbar)" />
    ${label(cx, y - 9, amount.toFixed(3), 'middle', 'fill="var(--text)"')}${label(cx, h - 8, date.slice(0, 4))}</g>`
    })
    .join('')
  el.innerHTML = svg(
    w,
    h,
    `<defs><linearGradient id="cashbar" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#4ee4c6"/><stop offset="1" stop-color="#1c8e87" stop-opacity=".58"/></linearGradient></defs>${line(0, base, w, base)}${bars}`,
  )
}

// Keep all observations visible. Overlapping points remain individually selectable in the list.
export function scatter(el, banks, active, choose) {
  const w = el.clientWidth,
    h = el.clientHeight
  if (!w || !h) return
  const left = 48,
    right = w - 24,
    base = h - 32
  const x = (t) => left + ((right - left) * (t - 3)) / 3.5
  const y = (t) => base - ((base - 12) * (t + 30)) / 45
  let content = ''
  for (let v = -30; v <= 15; v += 5) {
    content += line(left, y(v), right, y(v)) + label(left - 8, y(v) + 4, v + '%', 'end')
  }
  for (let v = 3; v <= 6.5; v += 0.5) {
    if (w < 470 && v % 1) continue
    content += label(x(v), h - 7, v + '%')
  }
  content += `<path d="M${left},${y(0)}H${right}" stroke="#526174"/>`
  for (const [i, b] of banks.entries()) {
    const cx = x(b.fiscalYield),
      cy = y(b.growth)
    const color = b.growth < 0 ? 'var(--red)' : 'var(--mint)'
    const anchor = cx > right - 78 ? 'end' : 'start'
    const name = ['上海银行', '华夏银行', '贵阳银行', '重庆银行'].includes(b.name) && w > 470
    content += `<g data-dot="${i}"><title>${b.name} · 股息率 ${b.fiscalYield.toFixed(2)}% · 净利同比 ${signed(b.growth)}</title><circle cx="${cx}" cy="${cy}" r="11" fill="transparent"/>
      ${dot(cx, cy, color, 5.8)}
      ${name ? label(cx + (anchor === 'end' ? -10 : 10), cy + 4, b.name, anchor) : ''}</g>`
  }
  el.innerHTML = svg(
    w,
    h,
    content + '<circle class="locator" r="10" fill="none" stroke="var(--text)" stroke-width="1.5"/>',
  )
  const locate = (b) => {
    const mark = el.querySelector('.locator')
    mark.setAttribute('cx', x(b.fiscalYield))
    mark.setAttribute('cy', y(b.growth))
  }
  locate(active)
  el.onclick = (event) => {
    const item = event.target.closest('[data-dot]')
    if (item) {
      const b = banks[+item.dataset.dot]
      locate(b)
      choose(b)
    }
  }
}
