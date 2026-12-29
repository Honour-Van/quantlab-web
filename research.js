import { returnsChart, dividendBars, scatter, signed, series } from './plots.js'
import { pct, direction } from './data.js'

const $ = (id) => document.getElementById(id)
const report = $('report')
const modal = $('study-dialog')
const topics = {
  research: '红利 ETF',
  banks: '银行对比',
  dividends: '分红历史',
  financials: '财务指标',
}
const years = ['2021', '2022', '2023', '2024', '2025']
const symbols = {
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  more: '<path d="m9 6 6 6-6 6"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m16 16 5 5"/>',
  sort: '<path d="m8 10 4-4 4 4m-8 4 4 4 4-4"/>',
  asc: '<path d="m6 14 6-6 6 6"/>',
  desc: '<path d="m6 10 6 6 6-6"/>',
  cash: '<ellipse cx="10" cy="6" rx="7" ry="3"/><path d="M3 6v10c0 2 3 3 7 3M3 11c0 2 3 3 6 3m8-8v3"/><circle cx="17" cy="16" r="5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
}
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[k]}</svg>`
const percent = (n) => (n == null ? '—' : n.toFixed(2) + '%')
const number = (n) => n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const money = (n) => n.toFixed(5).replace(/0{1,2}$/, '')
const dateLine = (s) => `<span class="r-date">${icon('calendar')}${s}</span>`
const dot = (i) => `<i class="key key-${i}"></i>`
const heading = (labels) =>
  `<thead><tr>${labels.map((s) => `<th scope="col">${s}</th>`).join('')}</tr></thead>`
const external = (url, text) =>
  `<a class="link" href="${url}" rel="noreferrer" target="_blank">${text} ↗</a>`
const growth = (n) => `<span class="${direction(n)}">${signed(n)}</span>`
const codes = /^\d{6}$/
const date = /^\d{4}-\d\d-\d\d$/
const bankSort = { banks: ['fiscalYield', -1], dividends: ['2025', -1], financials: ['profit', -1] }
let topic,
  span = 0,
  period = '2026Q3',
  selected = '600036',
  query = '',
  etf,
  sample,
  observer,
  request
const choices = [...$('subjects').querySelectorAll('a')]
const yearsAndQ3 = ['2026Q3', ...years.slice().reverse()]
const periodLabel = (k) => (k === '2026Q3' ? '2026 年三季报' : k + ' 年报')

function dialog(title, content) {
  $('dialog-title').textContent = title
  $('dialog-body').innerHTML = content
  modal.showModal()
  modal.scrollTop = 0
}
$('dismiss').onclick = () => modal.close()
modal.onclick = (e) => {
  if (e.target !== modal) return
  const box = modal.getBoundingClientRect()
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    modal.close()
}

function sources() {
  dialog(
    '数据说明',
    `<h3>红利 ETF · 515180</h3>
    <p>2019-12-31 至 2025-11-17。根据分红记录反推未复权收盘价，结果取整至 0.001 元，仍待独立行情源核对。按除息日确认应收红利，到账日按收盘价再投或继续保留现金。未扣税费，未考虑整手交易。</p>
    <p>收益和回撤按日终估算，年化按实际天数折算。走势图保留每周最后一个交易日及最大回撤的峰谷。区间起点遇休市日取前一交易日。分红柱图始终展示完整派息样本。</p>
    <p>历史行情来自 YuxuanXiu 的 ${external('https://github.com/YuxuanXiu/China-ETF-LOF-Daily-Market-Data/tree/1befd61ca0df43f95a7d7f9b8f873db92fb0e3ee', 'China ETF & LOF Daily Market Data')}，按 ${external('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')} 使用。QuantLab 做了价格还原、收益换算和抽样。${external('https://fundf10.eastmoney.com/fhsp_515180.html', '基金分红记录')}</p>
    <h3>银行样本 · 2026-12-25</h3>
    <p>根据 ${external('https://finance.sina.com.cn/money/fund/aiassistant/etfssqd/2026-12-25/doc-inkfhyfa0946938.shtml', '515180 申赎清单')} 选取 24 家银行。权重估算用每百万份篮子中的股票市值除以 1,386,100 元。现金替代及净值取整会带来误差，实际持仓以基金披露为准。市净率和估值分母取自${external('https://www.legulegu.com/stockdata/index-basic-composition?indexCode=399986.SZ', '当日行情')}。</p>
    <p>分红按利润归属财年汇总税前现金派息。静态股息率用 2025 财年每股派息除以观察日价格。近 12 个月口径按 2025-12-26 至 2026-12-25 的除息日汇总，派息节奏会影响结果。两种口径均不预测未来分红。</p>
    <h3>银行财报</h3>
    <p>取 2021 至 2025 年报及 2026 年三季报。营收、归母净利为年初至报告期末累计金额，不良率和拨备覆盖率为期末值，ROE 为全年加权平均净资产收益率。北京银行 2026 年三季报资产质量存在多组候选口径，已标记待核。</p>
    <p>原始资料包括银行公告、巨潮资讯、新浪财经、同花顺等，部分字段来自第三方整理，仍需对照原始披露。点击银行名称可查公告及分红来源。历史样本按观察日筛选，存在选样偏差。</p>
    <p>近期行情和交易提示另用合成数据演示，与这些研究样本相互独立。</p>`,
  )
}
$('method').onclick = sources
const retry = () =>
  '<div class="panel empty">研究数据暂时无法加载。<button class="link" data-retry>重新加载</button></div>'
const finite = (values) => values.every(Number.isFinite)
function validateETF(d) {
  return (
    d.dividends.length === 6 &&
    d.dividends.every(([t, v]) => date.test(t) && Number.isFinite(v)) &&
    [0, 1, 3, 5].every((k) => {
      const { points, metrics } = d.periods[k]
      return (
        points.length > 1 &&
        points.every(([t, ...v]) => date.test(t) && v.length === 3 && finite(v)) &&
        metrics.length === 3 &&
        metrics.every(
          (m) =>
            finite([m.total, m.drawdown, m.annual]) &&
            date.test(m.peak) &&
            date.test(m.bottom) &&
            (!m.recovery || date.test(m.recovery)),
        )
      )
    })
  )
}
function validateBanks(d) {
  return (
    date.test(d.asOf) &&
    d.banks.length === 24 &&
    d.banks.every(
      (b) =>
        codes.test(b.code) &&
        /^[\u4e00-\u9fff]+$/.test(b.name) &&
        b.dps.length === 5 &&
        finite([b.pb, b.weight, b.growth, b.fiscalYield, b.trailingYield, b.ttm, ...b.dps]) &&
        /^https:\/\/(?:static\.cninfo\.com\.cn|dataclouds\.cninfo\.com\.cn|epaper\.cs\.com\.cn|www1\.hkexnews\.hk|(?:vip\.stock|money)\.finance\.sina\.com\.cn)\/[a-zA-Z0-9./_?&=%#-]+$/.test(
          b.report,
        ) &&
        yearsAndQ3.every((y) => {
          const r = b.financials[y]
          return (
            finite([r.revenue, r.profit, r.npl, r.coverage]) &&
            (y === '2026Q3' ? r.roe === null : Number.isFinite(r.roe))
          )
        }),
    )
  )
}

export function leaveStudy() {
  request?.abort()
  observer?.disconnect()
  if (modal.open) modal.close()
}

export async function showStudy() {
  leaveStudy()
  const name = location.hash.slice(1)
  topic = Object.hasOwn(topics, name) ? name : 'research'
  for (const link of choices) {
    if (link.hash === '#' + topic) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  document.title = 'QuantLab · ' + topics[topic]
  const controller = new AbortController()
  request = controller
  const fund = topic === 'research'
  report.setAttribute('aria-busy', 'true')
  report.innerHTML = '<div class="panel empty">正在加载研究快照…</div>'
  try {
    if (!(fund ? etf : sample)) {
      const res = await fetch(new URL(fund ? './etf.json' : './banks.json', import.meta.url), {
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
      })
      if (!res.ok) throw Error('无法读取快照')
      const data = await res.json()
      if (controller.signal.aborted) return
      if (!(fund ? validateETF(data) : validateBanks(data))) throw Error('快照格式错误')
      if (fund) etf = data
      else sample = data
    }
    if (fund) showETF()
    else showBanks()
  } catch (err) {
    if (!controller.signal.aborted) {
      report.innerHTML = retry()
      console.error(err)
    }
  } finally {
    if (!controller.signal.aborted) report.setAttribute('aria-busy', 'false')
  }
}

function watch(draw) {
  observer?.disconnect()
  observer = new ResizeObserver(draw)
  for (const el of report.querySelectorAll('.plot')) observer.observe(el)
  draw()
}

function showETF() {
  const { points, metrics } = etf.periods[span],
    divs = etf.dividends
  const range = points[0][0] + ' 至 ' + points.at(-1)[0]
  report.innerHTML = `<div class="r-grid">
    <section class="panel r-chart">
      <div class="panel-head">
        <div><h2>易方达中证红利 ETF <small class="tag">515180</small></h2>${dateLine(range)}</div>
        <div class="segments" role="group" aria-label="收益区间">
          ${[1, 3, 5, 0].map((k) => `<button data-span="${k}" aria-pressed="${k === span}">${k ? '近' + k + '年' : '全部'}</button>`).join('')}
        </div>
      </div>
      <div class="legend">${series.map((s, i) => `<div>${dot(i)}${s}<b class="color-${i}">${pct(metrics[i].total)}</b></div>`).join('')}</div>
      <div id="performance" class="plot" tabindex="0" role="slider" aria-label="区间累计收益，左右键查看各日期" aria-valuemin="0" aria-valuemax="${points.length - 1}" aria-valuenow="${points.length - 1}" aria-valuetext="${points.at(-1)[0]}"></div>
    </section>
    <section class="panel payments">
      <div class="panel-head"><h2>${icon('cash')}历年现金分红</h2><small>元 / 份</small></div>
      <div class="paid"><span>累计派息 · ${divs.length} 次</span><b>${divs.reduce((v, d) => v + d[1], 0).toFixed(3)} <small>元 / 份</small></b></div>
      <div id="payments" class="plot" role="img" aria-label="${divs.map(([t, v]) => t + ' 每份' + v + '元').join('，')}"></div>
      <div class="caption">样本内最后除息日 <b>${divs.at(-1)[0]}</b></div>
    </section>
  </div>
  <section class="panel">
    <div class="panel-head"><h2>收益与风险对照</h2><small>按日终估算 · 未扣税费</small></div>
    <div class="scroll"><table>${heading(['持有方式', '累计收益', '年化收益', '最大回撤', '回撤峰值日', '谷底日', '收复前高'])}
    <tbody>${metrics.map((m, i) => `<tr><td>${dot(i)}${series[i]}</td><td>${growth(m.total * 100)}</td><td>${pct(m.annual)}</td><td class="down">${pct(m.drawdown)}</td><td>${m.peak}</td><td>${m.bottom}</td><td>${m.recovery || '未收复'}</td></tr>`).join('')}</tbody></table></div>
    <p class="caption">分红在除息日计为应收，到账后再投资或保留现金。图中按周取样，表中按日计算。</p>
  </section>
  <a class="panel r-link" href="#banks"><div><h2>红利 ETF 里的银行股</h2><p>2026-12-25 的申赎篮子含 24 家银行，估算占基金净值 24.64%。</p></div><span>对比银行 ${icon('arrow')}</span></a>`
  watch(() => {
    returnsChart($('performance'), points)
    dividendBars($('payments'), divs)
  })
}

function bankColumns() {
  if (topic === 'banks')
    return [
      ['fiscalYield', '静态股息率', (b) => b.fiscalYield, percent],
      ['trailingYield', '近 12 月股息率', (b) => b.trailingYield, percent],
      ['growth', '前三季净利同比', (b) => b.growth, growth],
      ['pb', '市净率', (b) => b.pb, number],
      ['weight', '基金估算权重', (b) => b.weight, percent],
    ]
  if (topic === 'dividends')
    return [
      ...years.map((y, i) => [y, y + ' 财年', (b) => b.dps[i], money]).reverse(),
      ['ttm', '近 12 个月', (b) => b.ttm, money],
      ['cuts', '下调次数', (b) => b.dps.filter((x, i) => i && x < b.dps[i - 1]).length, String],
    ]
  return [
    ['revenue', '营业收入', number],
    ['profit', '归母净利润', number],
    ['npl', '不良贷款率', percent],
    ['coverage', '拨备覆盖率', percent],
    ...(period === '2026Q3' ? [] : [['roe', '加权 ROE', percent]]),
  ].map(([k, label, format]) => [k, label, (b) => b.financials[period][k], format])
}
function bankTable() {
  const cols = bankColumns()
  const [key, dir] = bankSort[topic]
  const col = cols.find((c) => c[0] === key)
  const banks = sample.banks
    .filter((b) => b.name.includes(query) || b.code.includes(query))
    .sort((a, b) => dir * (col[2](a) - col[2](b)) || a.code.localeCompare(b.code))
  $('bank-count').textContent = banks.length + ' 家'
  $('bank-rows').innerHTML = banks.length
    ? `<table><thead><tr><th scope="col">银行</th>
    ${cols.map(([k, title]) => `<th scope="col" aria-sort="${key === k ? (dir === 1 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${k}">${title} ${icon(key === k ? (dir === 1 ? 'asc' : 'desc') : 'sort')}</button></th>`).join('')}
    <th scope="col">详情</th></tr></thead><tbody>
    ${banks
      .map(
        (
          b,
        ) => `<tr data-row="${b.code}"><td><button data-bank="${b.code}">${b.name} <small>${b.code}</small></button></td>
      ${cols.map(([k, , val, format]) => `<td>${format(val(b))}${topic === 'financials' && period === '2026Q3' && b.code === '601169' && ['npl', 'coverage'].includes(k) ? '<sup title="存在多组口径，待核对">*</sup>' : ''}</td>`).join('')}
      <td>${icon('more')}</td></tr>`,
      )
      .join('')}</tbody></table>`
    : '<div class="empty">没有匹配的银行。<button data-reset class="link">清除搜索</button></div>'
}
function bankPreview(b) {
  selected = b.code
  $('pick').value = b.code
  $('selection').innerHTML = `<small>${b.code} · 2025 财年静态股息率</small>
  <strong>${percent(b.fiscalYield)}</strong><dl>
    <div><dt>近 12 个月股息率</dt><dd>${percent(b.trailingYield)}</dd></div>
    <div><dt>前三季归母净利同比</dt><dd>${growth(b.growth)}</dd></div>
    <div><dt>市净率</dt><dd>${number(b.pb)} 倍</dd></div>
    <div><dt>基金估算权重</dt><dd>${percent(b.weight)}</dd></div>
  </dl><button class="r-action" data-bank="${b.code}">查看${b.name}详情 ${icon('arrow')}</button>`
}
function drawScatter() {
  scatter(
    $('scatter'),
    sample.banks,
    sample.banks.find((b) => b.code === selected),
    bankPreview,
  )
}
function compare() {
  return `<div class="r-grid"><section class="panel r-chart">
    <div class="panel-head"><div><h2>股息率与盈利变化</h2>${dateLine(sample.asOf + ' 估值 · 2026 年前三季归母净利同比')}</div>
    <div class="dots">${dot(0)}同比增长 <i class="key neg"></i>同比下降</div></div>
    <div id="scatter" class="plot" role="img" aria-label="横轴为静态股息率，纵轴为前三季归母净利同比。点击圆点或从银行列表查看明细。"></div>
    <p class="axis">2025 财年静态股息率 · 点击圆点查看银行</p>
    </section>
    <section class="panel selected-bank">
    <div class="panel-head"><label class="picker"><select id="pick" aria-label="选择银行">${sample.banks.map((b) => `<option value="${b.code}">${b.name}</option>`).join('')}</select>${icon('desc')}</label><small>个股概览</small></div>
    <div id="selection"></div></section></div>`
}
function summary() {
  const a = sample.banks
  const median = (v) => {
    const m = v.slice().sort((a, b) => a - b)
    return (m[Math.floor((m.length - 1) / 2)] + m[Math.floor(m.length / 2)]) / 2
  }
  const d = topic === 'dividends'
  const increased = a.filter((b) => b.dps.every((v, i) => !i || v > b.dps[i - 1])).length
  const fields = d
    ? [
        ['连续四年上调每股分红', increased + ' 家'],
        ['2025 财年每股分红中位数', money(median(a.map((b) => b.dps.at(-1)))) + ' 元'],
        ['2025 财年分红同比下调', a.filter((b) => b.dps[4] < b.dps[3]).length + ' 家'],
      ]
    : [
        ['归母净利润中位数', number(median(a.map((b) => b.financials[period].profit))) + ' 亿元'],
        ['不良贷款率中位数', percent(median(a.map((b) => b.financials[period].npl)))],
        ['拨备覆盖率中位数', percent(median(a.map((b) => b.financials[period].coverage)))],
      ]
  return `<div class="r-summary panel">${fields.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`
}
function showBanks() {
  observer?.disconnect()
  const isReport = topic === 'financials'
  const text = {
    banks: [
      '银行估值对照',
      '静态股息率按 2025 财年派息计算。24 家银行中，静态股息率达到 5% 的 6 家前三季归母净利均同比下降。单期数据无法预测后续分红。',
    ],
    dividends: [
      '每股现金分红',
      '按归属财年合计税前每股派息，单位为元。近 12 个月按除息日计入，下调次数统计 2022 至 2025 财年中，每股分红低于上年的年份数。',
    ],
    financials: [
      '经营与资产质量',
      '营收与净利润为年初至报告期末累计金额，单位为亿元。资产质量取期末值。' +
        (period === '2026Q3'
          ? '* 北京银行两项资产质量指标存在多组口径，待核对。'
          : 'ROE 为全年加权平均值。'),
    ],
  }[topic]
  report.innerHTML = `${topic === 'banks' ? compare() : summary()}
    <section class="panel r-banks">
    <div class="panel-head"><div><h2>${text[0]} <small id="bank-count" aria-live="polite"></small></h2>
      ${dateLine(isReport ? periodLabel(period) + ' · 24 家银行样本' : '515180 申赎篮子 · ' + sample.asOf)}</div>
      <div class="filters"><label class="search">${icon('search')}<input type="search" id="bank-search" placeholder="搜索银行或代码" aria-label="搜索银行或代码"/></label>
      ${isReport ? `<label class="picker"><select id="period" aria-label="报告期">${yearsAndQ3.map((y) => `<option value="${y}">${periodLabel(y)}</option>`).join('')}</select>${icon('desc')}</label>` : ''}</div>
    </div>
    <p class="r-context">${text[1]}</p>
    <div id="bank-rows" class="scroll"></div>
    <p class="caption">点击银行名称查看历年分红、财务指标和来源。<button class="link" data-method>数据说明</button></p></section>`
  $('bank-search').value = query
  if (isReport) $('period').value = period
  if (topic === 'banks') {
    bankPreview(sample.banks.find((b) => b.code === selected))
    watch(drawScatter)
  }
  bankTable()
}

function detail(code) {
  const b = sample.banks.find((b) => b.code === code)
  const history = yearsAndQ3
    .map((y) => {
      const r = b.financials[y]
      return `<tr><td>${y}</td><td>${number(r.revenue)}</td><td>${number(r.profit)}</td><td>${percent(r.npl)}</td><td>${percent(r.coverage)}</td><td>${percent(r.roe)}</td></tr>`
    })
    .join('')
  dialog(
    b.name + ' · ' + code,
    `<p>${sample.asOf}　静态股息率 ${percent(b.fiscalYield)}　近 12 个月股息率 ${percent(b.trailingYield)}　市净率 ${number(b.pb)} 倍</p>
    <h3>每股现金分红 <small>税前，元 / 股</small></h3>
    <div class="scroll"><table>${heading([...years, '近 12 个月'])}<tbody><tr>${[...b.dps, b.ttm].map((n) => `<td>${money(n)}</td>`).join('')}</tr></tbody></table></div>
    <h3>经营与资产质量 <small>金额单位为亿元</small></h3>
    <div class="scroll"><table>${heading(['报告期', '营业收入', '归母净利润', '不良率', '拨备覆盖率', '加权 ROE'])}<tbody>${history}</tbody></table></div>
    <p>2026Q3 为前三季度累计金额，归母净利润同比 ${growth(b.growth)}。其余年份为全年金额。${code === '601169' ? '北京银行三季报不良率及拨备覆盖率存在多组口径，待核对。' : ''}</p>
    <p class="references">${external(b.report, '2026 年三季报')} ${external('https://basic.10jqka.com.cn/' + code + '/bonus.html', '分红记录')} ${external('https://vip.stock.finance.sina.com.cn/corp/go.php/vCB_AllBulletin/stockid/' + code + '/page_type/yjdbg.phtml', '历年年报')}</p>`,
  )
}

report.addEventListener('input', (e) => {
  if (e.target.id === 'bank-search') {
    query = e.target.value.trim()
    bankTable()
  }
})
report.addEventListener('change', (e) => {
  if (e.target.id === 'period') {
    period = e.target.value
    if (period === '2026Q3' && bankSort.financials[0] === 'roe') bankSort.financials = ['profit', -1]
    showBanks()
    $('period').focus({ preventScroll: true })
  }
  if (e.target.id === 'pick') {
    bankPreview(sample.banks.find((b) => b.code === e.target.value))
    drawScatter()
  }
})
report.addEventListener('click', (e) => {
  const action = e.target.closest('button,[data-row]')
  if (!action) return
  const data = action.dataset
  if (data.retry != null) return showStudy()
  if (data.method != null) return sources()
  if (data.span != null) {
    span = Number(data.span)
    showETF()
    report.querySelector('[aria-pressed="true"]').focus({ preventScroll: true })
  } else if (data.reset != null) {
    query = $('bank-search').value = ''
    bankTable()
    $('bank-search').focus()
  } else if (data.bank || data.row) {
    detail(data.bank || data.row)
  } else if (data.sort) {
    const [key, dir] = bankSort[topic]
    bankSort[topic] = [data.sort, key === data.sort ? -dir : -1]
    bankTable()
    report.querySelector(`[data-sort="${data.sort}"]`).focus({ preventScroll: true })
  }
})
