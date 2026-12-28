import { average, direction, price, volume } from './data.js'

const points = (values, x, y, start = 0) =>
  values.map((v, i) => `${x(i + start).toFixed(2)},${y(v).toFixed(2)}`).join(' ')
export function spark(bars, id) {
  const closes = bars.map((b) => b.close)
  if (closes.length === 1) closes.push(closes[0])
  const min = Math.min(...closes),
    max = Math.max(...closes)
  const path = points(
    closes,
    (i) => 1 + (128 * i) / Math.max(1, closes.length - 1),
    (v) => (max === min ? 25 : 47 - (43 * (v - min)) / (max - min)),
  )
  return `<svg class="spark ${direction(bars.at(-1).change)}" viewBox="0 0 130 56" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="s${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
  <polygon points="1,56 ${path} 129,56" fill="url(#s${id})"/>
  <polyline points="${path}" fill="none" stroke="currentColor" stroke-width="1.9" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`
}

export function drawChart(node, history, period, mode, focusDay, onDay) {
  const width = node.clientWidth,
    height = node.clientHeight
  if (!width || !height) return
  const data = history.slice(-period),
    n = data.length
  const start = history.length - n
  const sma = data.map((_, i) =>
    start + i >= 4 ? average(history.slice(start + i - 4, start + i + 1).map((d) => d.close)) : null,
  )
  const defined = sma.filter((v) => v !== null)
  const left = width < 500 ? 46 : 56,
    right = width - 6,
    top = 16,
    bottom = height - 104
  const volBase = height - 30,
    volHeight = 48
  const low = Math.min(...data.map((b) => b.low), ...defined),
    high = Math.max(...data.map((b) => b.high), ...defined)
  const pad = Math.max((high - low) * 0.06, 0.002)
  const step = (right - left) / n
  const x = (i) => left + step * (i + 0.5)
  const y = (p) => top + ((high + pad - p) / (high - low + 2 * pad)) * (bottom - top)
  const maxVol = Math.max(1, ...data.map((b) => b.volume))
  const barWidth = Math.max(2, Math.min(26, step * 0.56))
  let svg = ''
  for (let i = 0; i <= 4; i++) {
    const p = high + pad - ((high - low + 2 * pad) * i) / 4
    svg += `<line class="gridline" x1="${left}" y1="${y(p)}" x2="${right}" y2="${y(p)}"/>
      <text x="${left - 8}" y="${y(p) + 4}" text-anchor="end">${price(p)}</text>`
  }
  svg += `<text x="${left - 8}" y="${volBase - volHeight + 10}" text-anchor="end">万份</text>
    <line class="gridline" x1="${left}" y1="${volBase}" x2="${right}" y2="${volBase}"/>`
  const count = Math.min(n, Math.max(2, Math.floor((right - left) / 75)))
  for (let k = 0; k < count; k++) {
    const i = count === 1 ? 0 : Math.round(((n - 1) * k) / (count - 1))
    const tx = Math.min(right - 17, Math.max(left + 9, x(i)))
    svg += `<text x="${tx}" y="${height - 6}" text-anchor="middle">${data[i].date.slice(5)}</text>`
  }
  data.forEach((b, i) => {
    const tone = direction(b.close - b.open)
    const vol = (b.volume / maxVol) * volHeight
    svg += `<rect class="${tone}" x="${x(i) - barWidth / 2}" width="${barWidth}" y="${volBase - vol}" height="${vol}" fill="currentColor" opacity=".58" rx="1.2"/>`
    if (mode === 'candle') {
      svg += `<g class="${tone}"><line x1="${x(i)}" x2="${x(i)}" y1="${y(b.high)}" y2="${y(b.low)}" stroke="currentColor" stroke-width="1.4"/>
        <rect x="${x(i) - barWidth / 2}" y="${y(Math.max(b.open, b.close))}" width="${barWidth}" height="${Math.max(1.4, Math.abs(y(b.open) - y(b.close)))}" rx="1" fill="currentColor"/></g>`
    }
  })
  if (mode === 'line') {
    const line = points(
      data.map((b) => b.close),
      x,
      y,
    )
    svg += `<defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#38dfbf" stop-opacity=".25"/><stop offset="1" stop-color="#38dfbf" stop-opacity="0"/></linearGradient></defs>
      <polygon points="${x(0)},${bottom} ${line} ${x(n - 1)},${bottom}" fill="url(#area)"/>
      <polyline points="${line}" stroke="#38dfbf" fill="none" stroke-width="2.4" stroke-linejoin="round"/>`
    if (n <= 10)
      svg += data.map((b, i) => `<circle cx="${x(i)}" cy="${y(b.close)}" r="3" fill="#38dfbf"/>`).join('')
  }
  if (defined.length > 1)
    svg += `<polyline points="${points(defined, x, y, n - defined.length)}" stroke="#f5be68" stroke-width="1.7" fill="none" stroke-linejoin="round"/>`
  node.innerHTML = `<svg width="${width}" height="${height}">${svg}<g id="marker"></g></svg>`
  const marker = node.querySelector('#marker')
  let cursor = n - 1
  function focus(i, active = true) {
    cursor = Math.max(0, Math.min(i, n - 1))
    const b = data[cursor]
    onDay(b, sma[cursor], volume(b.volume))
    marker.innerHTML = active
      ? `<line x1="${x(cursor)}" x2="${x(cursor)}" y1="${top}" y2="${volBase}" stroke="#8ea3bb" stroke-dasharray="4 4"/><circle cx="${x(cursor)}" cy="${y(b.close)}" r="4" fill="#fff" stroke="#152130" stroke-width="2"/>`
      : ''
  }
  const reset = () => {
    const pinned = data.findIndex((b) => b.date === focusDay)
    focus(pinned < 0 ? n - 1 : pinned, pinned >= 0)
  }
  reset()
  node.onpointermove = node.onpointerdown = (e) =>
    focus(Math.floor((e.clientX - node.getBoundingClientRect().left - left) / step))
  node.onpointerleave = node.onblur = reset
  node.onkeydown = (e) => {
    if (e.key === 'Escape') reset()
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      focus(cursor + (e.key === 'ArrowLeft' ? -1 : 1))
    }
  }
}
