import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium, eventually } from './chromium.mjs'

const ready = run => eventually(() => run(`document.querySelector('[data-current]').dataset.busy === 'false'`))
const tableOverflow = "(() => {" +
  "const win = document.querySelector('[data-card=\"stations\"] [data-table-window]');" +
  "return { pixels: win.scrollWidth - win.clientWidth, clientWidth: win.clientWidth }" +
  "})()"

test('density switch keeps card controls and reading state, and overflow report tracks inner regions', {
  timeout: 60000
}, async t => {
  const browser = await chromium({ output: true })
  t.after(() => browser.close())
  const page = await browser.open()
  const run = expression => page.evaluate(expression)
  t.diagnostic(browser.version.product)

  // 在「清晨潮窗」写一条旁注，并在站位观测表留下已读与横移现场。
  await run(`document.querySelector('[data-card="tide-window"] [data-note]').focus()`)
  await page.call('Input.insertText', { text: '潮位备注待复核' })
  await run(`
    const tableCard = document.querySelector('[data-card="stations"]')
    tableCard.querySelector('[data-row-check="pier"]').click()
    tableCard.querySelector('[data-table-window]').scrollLeft = 120
  `)
  assert.equal(await run(`document.querySelector('[data-card="tide-window"] [data-note]').value`),
    '潮位备注待复核')

  // 旧逻辑只看外层卡片，必然漏报内层表格横移；新逻辑应能列出该内层区域及程度。
  const wide = await run(tableOverflow)
  await run(`document.querySelector('[data-action="overflow-report"]').click()`)
  const wideText = await run(`document.querySelector('[data-result="overflow"]').textContent`)
  if (wide.pixels > 1) {
    assert.match(wideText, /站位观测表/)
    assert.match(wideText, /表格横移区/)
    assert.match(wideText, new RegExp('横移 ' + wide.pixels + ' px'))
  }

  // 局部应用「紧凑版式」：版心变窄。
  await run(`document.querySelector('[data-revision="compact-proof"] [data-action="apply"]').click()`)
  await ready(run)
  assert.equal(await run(`document.querySelector('[data-surface]').dataset.density`), 'compact')

  // 旁注、复选框与焦点全部保留在同一组节点上；表格横移位置因窗口缩窄被浏览器
  // 钳到新的最大可滚位置（而非清零），证明内层滚动现场得到保留。
  assert.equal(await run(`document.querySelector('[data-card="tide-window"] [data-note]').value`),
    '潮位备注待复核')
  assert.equal(await run(`document.querySelector('[data-card="stations"] [data-row-check="pier"]').checked`), true)
  assert.equal(await run(`document.activeElement.dataset.note`), '')
  const keptScroll = await run("(() => {" +
    "const win = document.querySelector('[data-card=\"stations\"] [data-table-window]');" +
    "return { left: win.scrollLeft, max: win.scrollWidth - win.clientWidth }" +
    "})()")
  assert.ok(keptScroll.left > 0)
  assert.ok(keptScroll.left <= keptScroll.max)
  // 密度切换是局部更新，连续性面板不应记录任何状态丢失。
  assert.equal(await run(`document.querySelector('[data-metric="notes"] dd').textContent`), '0')
  assert.equal(await run(`document.querySelector('[data-metric="read"] dd').textContent`), '0')
  assert.equal(await run(`document.querySelector('[data-metric="table"] dd').textContent`), '0')

  // 溢出面板在应用来稿后仍然开着，并反映窄版下更大的横移程度。
  const narrow = await run(tableOverflow)
  assert.ok(narrow.clientWidth < wide.clientWidth, '窄版区域宽度应变小')
  assert.ok(narrow.pixels > wide.pixels, '窄版横移程度应增大')
  const narrowText = await run(`document.querySelector('[data-result="overflow"]').textContent`)
  assert.match(narrowText, /站位观测表/)
  assert.match(narrowText, /表格横移区/)
  assert.match(narrowText, new RegExp('横移 ' + narrow.pixels + ' px'))
  assert.equal(await run(`document.querySelector('[data-overflow]').dataset.overflow`), 'stations|table')

  // 点定位：直接检查该内层区域（焦点落到表格横移窗，而不是只滚到卡片）。
  await run(`document.querySelector('[data-overflow="stations|table"] [data-action="locate-overflow"]').click()`)
  assert.equal(await run(`document.activeElement.dataset.tableWindow`), '')

  // 拉宽回标准版心：同一面板保持打开并反映实际变化，横移程度回到宽版基线。
  await run(`document.querySelector('[data-action="reset"]').click()`)
  await ready(run)
  assert.equal(await run(`document.querySelector('[data-surface]').dataset.density`), 'standard')
  const backToWide = await run(tableOverflow)
  assert.ok(Math.abs(backToWide.pixels - wide.pixels) <= 1, '拉宽后横移应回到原基线')
  const resetText = await run(`document.querySelector('[data-result="overflow"]').textContent`)
  if (backToWide.pixels <= 1) assert.match(resetText, /未找到/)
  else assert.match(resetText, new RegExp('横移 ' + backToWide.pixels + ' px'))

  // 重新开稿会整页重建，旁注按预期清空；再次应用紧凑版式后焦点与取值仍保留在原控件上。
  await run(`document.querySelector('[data-card="tide-window"] [data-note]').focus()`)
  await page.call('Input.insertText', { text: '第二轮旁注' })
  await run(`document.querySelector('[data-revision="compact-proof"] [data-action="apply"]').click()`)
  await ready(run)
  assert.equal(await run(`document.querySelector('[data-card="tide-window"] [data-note]').value`), '第二轮旁注')
  assert.equal(await run(`document.activeElement.dataset.note`), '')
})
