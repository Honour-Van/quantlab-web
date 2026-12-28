// This is the only network read. A same-origin API can return the same JSON.
export async function readDefault() {
  const result = await fetch(new URL('./data.json', import.meta.url), {cache: 'no-cache'})
  if (!result.ok) throw new Error('无法读取默认数据文件 data.json')
  return validate(await result.json())
}

function check(ok, message) {
  if (!ok) throw new Error(message)
}
const finite = Number.isFinite
const label = str => typeof str === 'string' && /^[\p{L}\p{N}_-]{1,100}$/u.test(str)
const date = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
const unique = values => new Set(values).size === values.length

export function validate(bundle) {
  check(bundle?.format === 'quantlab-web-v1', '请选择用 python -m quantlab.web 导出的 JSON 文件。')
  const {capital, windows, symbols, synthetic, snapshot} = bundle
  check(typeof synthetic === 'boolean' && typeof snapshot === 'string' && /^[0-9a-f]{20}$/.test(snapshot)
     && finite(capital) && capital > 0, '快照信息或初始资金无效')
  check(Array.isArray(symbols) && symbols.length && unique(symbols)
     && symbols.every(s => typeof s === 'string' && s.length && s.length <= 100), '标的列表错误')
  check(Array.isArray(windows) && windows.length && unique(windows.map(w=>w.name)), '回测窗口无效')
  const universe = new Set(symbols)
  for (const {name, series} of windows) {
    check(label(name) && Array.isArray(series) && series.length && unique(series.map(s=>s.id)), '策略列表无效')
    let dates
    for (const {nav, orders, positions, metrics:m, id, strategy} of series) {
      check(label(id) && label(strategy) && Array.isArray(nav) && nav.length >= 2
        && nav.length === m.sessions && ['total_return','annual_vol','max_drawdown','mean_exposure','fees','slippage','gross_turnover_over_mean_equity'].every(k=>finite(m[k]))
        && ['cagr','sharpe_rf0'].every(k=>m[k] === null || finite(m[k])), '策略指标不完整')
      dates ??= nav.map(n=>n.date)
      check(nav.length === dates.length && nav.every(({date:d, equity, cash, exposure}, i) =>
        date(d) && d === dates[i] && (!i || d > dates[i-1]) && finite(equity) && equity > 0 && finite(cash) && finite(exposure)), '净值日期或数值无效')
      const days = new Set(dates)
      check(Array.isArray(orders) && orders.every(o=>days.has(o.date) && date(o.signal_date) && universe.has(o.symbol)
        && ['BUY','SELL'].includes(o.side) && typeof o.reason === 'string'
        && (finite(o.price) || (o.price === null && o.filled === 0))
        && [o.filled,o.requested,o.fee,o.slippage_cost,o.notional].every(finite)), '交易记录无效')
      check(Array.isArray(positions) && positions.length === nav.length * symbols.length
        && positions.every(p=>days.has(p.date) && universe.has(p.symbol) && finite(p.shares) && finite(p.close)), '持仓数据无效')
    }
  }
  return bundle
}

export function allocation(series, symbols) {
  const nav = new Map(series.nav.map(row=>[row.date, row.equity]))
  const weights = new Map(symbols.map(symbol=>[symbol,0]))
  for (const p of series.positions) {
    weights.set(p.symbol, weights.get(p.symbol) + p.shares * p.close / nav.get(p.date) / nav.size)
  }
  const rows = Array.from(weights, ([symbol,weight])=>({symbol,weight})).sort((a,b)=>b.weight-a.weight)
  rows.push({symbol:'现金', weight:Math.max(0, 1-series.metrics.mean_exposure)})
  return rows
}

export function traces(series, capital) {
  const ret = [], dd = [], vol = [], sharpe = [], daily = []
  let peak = capital
  series.nav.forEach(({equity}, i) => {
    peak = Math.max(peak, equity)
    ret.push(equity / capital - 1)
    dd.push(equity / peak - 1)
    if (!i) return
    daily.push(equity / series.nav[i-1].equity - 1)
    if (daily.length > 20) daily.shift()
    const n = daily.length
    if (n < Math.min(20, series.nav.length - 1)) return
    const mean = daily.reduce((a,b)=>a+b, 0) / n
    const sd = Math.sqrt(daily.reduce((sum,r)=>sum+(r-mean)**2, 0) / Math.max(1,n-1))
    vol.push(sd * Math.sqrt(252))
    sharpe.push(sd ? mean / sd * Math.sqrt(252) : 0)
  })
  return {ret, dd, vol, sharpe}
}
