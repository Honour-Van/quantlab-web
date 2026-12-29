import { readQuotes, marketAlerts, direction, pct, price, volume } from './data.js'
import { showStudy, leaveStudy } from './research.js'
import { spark, drawChart } from './charts.js'

const $ = (id) => document.getElementById(id)
const view = $('content'),
  search = $('search'),
  asof = $('asof')
const kindNames = { all: '全部', price: '价格异动', volume: '成交量', halt: '停牌' }
let feed,
  symbol,
  kind = 'all',
  period = 30,
  mode = 'candle',
  page = 1,
  focusDay = ''
const pageSize = 8
const marketPage = () => ['#market', '#alerts'].includes(location.hash)
const alertsPage = () => location.hash === '#alerts'
const pressed = (active) => 'aria-pressed="' + active + '"'
const icons = {
  up: '<path d="m3 17 7-7 4 4 7-8m-6 0h6v6"/>',
  down: '<path d="m3 7 7 7 4-4 7 8m-6 0h6v-6"/>',
  volume: '<path d="M5 20v-6m7 6V4m7 16V9"/>',
  flat: '<path d="M8 5v14m8-14v14"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 3 6 3 8H3c0-2 3-2 3-8ZM10 21h4M12 2v1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
  prev: '<path d="m15 6-6 6 6 6"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
}
const icon = (name) => `<svg aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`
const rulesButton = `<button class="info" data-rules aria-label="交易提示规则" title="交易提示规则">${icon('info')}</button>`
const empty = (message) => `<p class="empty">${message}</p>`
const reset = () => {
  page = 1
  focusDay = ''
}

function matches() {
  const term = search.value.trim().toUpperCase()
  return feed.quotes
    .filter((q) => q.symbol.toUpperCase().includes(term))
    .map((q) => ({
      symbol: q.symbol,
      bars: q.bars.filter((b) => b.date <= asof.value),
    }))
}

function quoteCards(quotes) {
  return `<section class="cards" aria-label="行情标的">${quotes
    .map((q, i) => {
      const b = q.bars.at(-1)
      return `<button class="card" data-code="${q.symbol}" ${pressed(symbol === q.symbol)}>
        <span class="ticker">${q.symbol}</span>
        <span class="quote-value">${price(b.close)}</span>
        <span class="delta ${direction(b.change)}">${b.status === 'HALTED' ? '停牌' : pct(b.change)}</span>
        ${spark(q.bars, i)}</button>`
    })
    .join('')}</section>`
}

function dayDetail(b, ma, vol) {
  $('day').innerHTML = `<b>${b.date}</b>
    <span>开 <em>${price(b.open)}</em></span><span>高 <em>${price(b.high)}</em></span>
    <span>低 <em>${price(b.low)}</em></span><span>收 <em class="${direction(b.close - b.open)}">${price(b.close)}</em></span>
    <span>量 <em>${vol} 万份</em></span><span class="ma">MA5 ${ma === null ? '—' : price(ma)}</span>`
}

function chartCard(q) {
  const periods = [5, 10, 20, 30].filter((p) => p <= feed.quotes[0].bars.length)
  if (!periods.includes(feed.quotes[0].bars.length)) periods.push(feed.quotes[0].bars.length)
  return `<section class="panel main-chart"><div class="panel-head"><h2>${q.symbol} <small>元 / 份</small></h2>
    <div class="chart-options"><div class="segments" role="group" aria-label="图表类型">
    <button data-mode="candle" ${pressed(mode === 'candle')}>日 K</button><button data-mode="line" ${pressed(mode === 'line')}>收盘线</button>
    </div><div class="segments" role="group" aria-label="显示天数">
    ${periods.map((p) => `<button data-period="${p}" ${pressed(period === p)}>${p}日</button>`).join('')}</div></div></div>
    <div id="day"></div><div id="chart" tabindex="0" role="figure" aria-label="${q.symbol} 价格与成交量，可使用左右键查看每日行情"></div>
    </section>`
}

function pager(count) {
  const total = Math.ceil(count / pageSize)
  if (total <= 1) return ''
  return `<div class="pager"><span>共 ${count} 条</span><button data-turn="-1" aria-label="上一页" ${page === 1 ? 'disabled' : ''}>${icon('prev')}</button>
    ${page} / ${total}<button data-turn="1" aria-label="下一页" ${page >= total ? 'disabled' : ''}>${icon('next')}</button></div>`
}
const paged = (items) => items.slice((page - 1) * pageSize, page * pageSize)

function table(q) {
  const rows = q.bars.slice(-period).reverse()
  return `<section class="panel history"><div class="panel-head"><h2>历史行情 <small>${q.symbol}</small></h2>
    <span>${rows.at(-1).date} 至 ${rows[0].date}</span></div>
    <div class="scroll"><table><thead><tr>${['日期', '开盘', '最高', '最低', '收盘', '涨跌幅', '成交量（万份）'].map((label) => `<th>${label}</th>`).join('')}</tr></thead>
    <tbody>${paged(rows)
      .map(
        (
          b,
        ) => `<tr class="${b.date === focusDay ? 'selected' : ''}"><td><button class="date" data-date="${b.date}" title="在图表中查看">${b.date}</button></td>
    <td>${price(b.open)}</td><td>${price(b.high)}</td><td>${price(b.low)}</td><td>${price(b.close)}</td>
    <td class="${direction(b.change)}">${b.status === 'HALTED' ? '停牌' : pct(b.change)}</td><td>${volume(b.volume)}</td></tr>`,
      )
      .join('')}</tbody></table></div>
    ${pager(rows.length)}</section>`
}

function alertRows(items) {
  if (!items.length) return empty('所选范围内暂无符合条件的提示')
  return `<div class="items">${items
    .map(
      (a) => `<button class="item" data-event="${a.date}" data-symbol="${a.symbol}">
    <span class="tile ${a.tone}">${icon(a.tone)}</span>
    <span class="event"><span class="row"><strong>${a.title}</strong><b>${a.symbol}</b>
    <time>${alertsPage() ? a.date : a.date.slice(5)}</time></span><span class="detail">${a.detail}</span></span>
    </button>`,
    )
    .join('')}</div>`
}
function recent(alerts) {
  return `<section class="panel recent"><div class="panel-head"><h2>${icon('bell')}交易提示 ${rulesButton}</h2>
    <a href="#alerts">查看全部</a></div>${alertRows(alerts.slice(0, 5))}</section>`
}
function alertsView(alerts) {
  const filtered = alerts.filter((a) => kind === 'all' || a.kind === kind)
  return `<section class="panel alerts"><div class="panel-head"><h2>行情异动 ${rulesButton}</h2>
    <div class="segments" role="group" aria-label="提示类别">${Object.entries(kindNames)
      .map(([k, label]) => `<button data-kind="${k}" ${pressed(kind === k)}>${label}</button>`)
      .join('')}</div></div>
    ${alertRows(paged(filtered))}${pager(filtered.length)}</section>`
}

let observer
function render() {
  if (!feed || !marketPage()) return
  observer?.disconnect()
  const alertsOnly = alertsPage()
  $('title').textContent = alertsOnly ? '交易提示' : '近期行情'
  document.title = 'QuantLab · ' + $('title').textContent
  const quotes = matches()
  if (!quotes.length) {
    view.innerHTML =
      '<div class="panel empty">未找到相关标的。<button class="link" data-clear>清除搜索</button></div>'
    return
  }
  const alerts = marketAlerts(quotes)
  if (alertsOnly) {
    view.innerHTML = alertsView(alerts)
    return
  }
  const q = quotes.find((row) => row.symbol === symbol) || quotes[0]
  symbol = q.symbol
  page = Math.min(page, Math.ceil(Math.min(q.bars.length, period) / pageSize))
  view.innerHTML =
    quoteCards(quotes) + `<div class="workspace">${chartCard(q)}${recent(alerts)}</div>` + table(q)
  const node = $('chart')
  const draw = () => drawChart(node, q.bars, period, mode, focusDay, dayDetail)
  observer = new ResizeObserver(draw)
  observer.observe(node)
  draw()
  const card = view.querySelector('[data-code][aria-pressed="true"]')
  if (card) card.parentNode.scrollLeft = card.offsetLeft - card.parentNode.offsetLeft
}

async function reload() {
  $('reload').disabled = true
  try {
    const data = await readQuotes()
    feed = data
    asof.replaceChildren(
      ...data.quotes[0].bars
        .slice()
        .reverse()
        .map((b) => new Option('截至 ' + b.date, b.date)),
    )
    period = [5, 10, 20, 30].includes(period)
      ? Math.min(period, data.quotes[0].bars.length)
      : data.quotes[0].bars.length
    $('source').textContent = data.synthetic ? '合成演示' : '日线快照'
    $('notice').textContent =
      (data.synthetic ? '合成数据演示，非实时行情。' : '日终快照，非实时行情。') +
      '交易提示仅供研究，不构成交易建议。'
    $('status').hidden = true
    $('view').hidden = false
    reset()
    render()
  } catch {
    $('status').hidden = false
    $('status').textContent = feed
      ? '刷新失败，仍显示上次载入的快照。'
      : '无法加载行情，请点击右上角重新加载。'
  } finally {
    $('reload').disabled = false
  }
}
function route() {
  const market = marketPage()
  const active = market ? location.hash : '#research'
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === active) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  for (const id of ['study', 'study-tools', 'study-note']) $(id).hidden = market
  for (const id of ['market-panel', 'market-tools', 'notice']) $(id).hidden = !market
  $('foot-label').textContent = market ? 'QuantLab · 日频行情' : 'QuantLab · 红利研究'
  observer?.disconnect()
  window.scrollTo(0, 0)
  if (!market) {
    reset()
    showStudy()
    return
  }
  leaveStudy()
  if (!feed) {
    document.title = 'QuantLab · ' + (alertsPage() ? '交易提示' : '近期行情')
    if (!$('reload').disabled) reload()
    return
  }
  if (alertsPage()) {
    reset()
    kind = 'all'
  }
  render()
  if (!alertsPage() && focusDay) $('chart')?.scrollIntoView({ block: 'center' })
}
window.addEventListener('hashchange', route)
search.oninput = asof.onchange = () => {
  reset()
  render()
}
$('reload').onclick = reload
$('close').onclick = () => $('rules').close()
view.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const d = button.dataset
  if (d.rules != null) return $('rules').showModal()
  if (d.turn) page += Number(d.turn)
  else if (d.kind) {
    kind = d.kind
    page = 1
  } else if (d.clear != null) {
    search.value = ''
    reset()
    search.focus()
  } else if (d.code) {
    symbol = d.code
    reset()
  } else if (d.mode) mode = d.mode
  else if (d.period) {
    period = Number(d.period)
    reset()
  } else if (d.date || d.event) {
    if (d.symbol) symbol = d.symbol
    focusDay = d.date || d.event
    const rows = matches().find((q) => q.symbol === symbol).bars
    const offset = rows.length - 1 - rows.findIndex((b) => b.date === focusDay)
    if (offset >= period) period = feed.quotes[0].bars.length
    page = Math.floor(offset / pageSize) + 1
    if (alertsPage()) {
      location.hash = 'market'
      return
    }
  }
  render()
  if (d.event || d.date) $('chart')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
})
route()
