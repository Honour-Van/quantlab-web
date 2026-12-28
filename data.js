// A same-origin ETF endpoint can replace this static resource.
export async function readQuotes() {
  const response = await fetch(new URL('./quotes.json', import.meta.url), {
    cache: 'no-cache',
    credentials: 'omit',
    redirect: 'error',
  })
  if (!response.ok) throw new Error('行情读取失败')
  return validate(await response.json())
}

function check(condition) {
  if (!condition) throw new Error('行情格式错误')
}
function shape(row, keys) {
  check(row && Object.keys(row).length === keys.length && keys.every((k) => Object.hasOwn(row, k)))
}

export function validate(feed) {
  shape(feed, ['format', 'synthetic', 'asOf', 'quotes'])
  check(feed.format === 'quantlab-quotes-v1' && typeof feed.synthetic === 'boolean')
  check(Array.isArray(feed.quotes) && feed.quotes.length > 0)
  const codes = new Set()
  let dates
  for (const quote of feed.quotes) {
    shape(quote, ['symbol', 'bars'])
    const { symbol, bars } = quote
    check(typeof symbol === 'string' && /^[a-zA-Z0-9_.-]{1,32}$/.test(symbol) && !codes.has(symbol))
    codes.add(symbol)
    check(Array.isArray(bars) && bars.length >= 2 && bars.length <= 30)
    dates ??= bars.map((b) => b.date)
    check(bars.length === dates.length && dates.at(-1) === feed.asOf)
    bars.forEach((b, i) => {
      shape(b, ['date', 'open', 'high', 'low', 'close', 'volume', 'change', 'status'])
      check(
        typeof b.date === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(b.date) &&
          b.date === dates[i] &&
          (!i || b.date > dates[i - 1]),
      )
      check([b.open, b.close, b.high, b.low].every((n) => Number.isFinite(n) && n > 0))
      check(b.high >= Math.max(b.close, b.open) && b.low <= Math.min(b.close, b.open))
      check(Number.isFinite(b.volume) && b.volume >= 0 && ['TRADING', 'HALTED'].includes(b.status))
      check(Number.isFinite(b.change) || (!i && b.change === null))
      if (i) check(Math.abs(b.close / bars[i - 1].close - 1 - b.change) < 1e-8)
    })
  }
  return feed
}

export const pct = (n) => (n == null ? '—' : (n > 0 ? '+' : '') + (n * 100).toFixed(2) + '%')
export const price = (n) => n.toFixed(3)
export const direction = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat')
export const volume = (n) =>
  (n / 10000).toLocaleString('zh-CN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
export const average = (values) => values.reduce((s, v) => s + v, 0) / values.length

export function marketAlerts(quotes) {
  const result = []
  for (const { symbol, bars } of quotes) {
    bars.forEach((b, i) => {
      const add = (kind, tone, title, detail) =>
        result.push({ date: b.date, symbol, kind, tone, title, detail })
      if (b.status === 'HALTED') {
        add('halt', 'flat', '停牌', '当日暂停交易')
        return
      }
      if (b.change !== null && Math.abs(b.change) >= 0.02 - 1e-12) {
        add(
          'price',
          direction(b.change),
          b.change > 0 ? '涨幅提醒' : '跌幅提醒',
          `收盘 ${price(b.close)} 元，较前收盘 ${pct(b.change)}`,
        )
      }
      if (i >= 5) {
        const mean = average(bars.slice(i - 5, i).map((r) => r.volume))
        if (mean > 0 && b.volume >= mean * 1.5) {
          add(
            'volume',
            'volume',
            '成交量放大',
            `成交量为前 5 日均量的 ${(b.volume / mean).toFixed(2)} 倍`,
          )
        }
      }
    })
  }
  return result.sort((a, b) => b.date.localeCompare(a.date))
}
