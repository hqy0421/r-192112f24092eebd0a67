function round(value) {
  return Math.round(value * 10) / 10
}

function relRect(rect, origin) {
  return {
    top: round(rect.top - origin.top),
    left: round(rect.left - origin.left),
    width: round(rect.width),
    height: round(rect.height)
  }
}

function visibleIn(rect, frame) {
  return rect.height > 0 && rect.bottom > frame.top && rect.top < frame.bottom
}

function regionOverflow(card) {
  // 横滚发生在展签内部的滚动窗（如表格横移区），外层卡片自身并不溢出，
  // 因此逐区读取 scrollWidth/clientWidth 才能发现需要横移的内层区域。
  const regions = []
  for (const region of card.querySelectorAll('[data-region]')) {
    const overflow = region.scrollWidth - region.clientWidth
    if (overflow > 1) {
      regions.push({
        key: region.dataset.region,
        label: region.dataset.regionLabel ?? region.dataset.region,
        pixels: round(overflow),
        clientWidth: region.clientWidth,
        scrollWidth: region.scrollWidth
      })
    }
  }
  return regions
}

export function readLayout(board) {
  const reference = board.frame.getBoundingClientRect()
  const lanes = new Map()
  const cards = []
  const clipped = []
  for (const card of board.cardNodes()) {
    if (card.hidden) continue
    const rect = card.getBoundingClientRect()
    if (rect.height === 0) continue
    const lane = card.closest('[data-lane]').dataset.lane
    const id = card.dataset.card
    const cardWidth = card.clientWidth
    const item = {
      id,
      lane,
      ...relRect(rect, reference),
      onScreen: visibleIn(rect, reference),
      overflow: Math.max(0, card.scrollWidth - cardWidth),
      regions: regionOverflow(card)
    }
    clipped.push(...item.regions.map(region => ({
      id,
      lane,
      region: region.key,
      regionLabel: region.label,
      pixels: region.pixels,
      clientWidth: region.clientWidth,
      scrollWidth: region.scrollWidth
    })))
    cards.push(item)
    lanes.set(lane, (lanes.get(lane) ?? 0) + 1)
  }
  return {
    at: round(performance.now()),
    width: board.frame.clientWidth,
    height: board.frame.clientHeight,
    extent: board.frame.scrollHeight,
    scrollTop: round(board.frame.scrollTop),
    visible: cards.filter(card => card.onScreen).map(card => card.id),
    cards,
    lanes: Array.from(lanes, ([id, count]) => ({ id, count })),
    clipped
  }
}

export function readMovement(before, after) {
  const previous = new Map(before.cards.map(card => [card.id, card]))
  const moved = []
  const resized = []
  let largestShift = 0
  for (const card of after.cards) {
    const start = previous.get(card.id)
    if (!start) continue
    const displacement = round(card.top + after.scrollTop - start.top - before.scrollTop)
    if (Math.abs(displacement) >= 1) {
      largestShift = Math.max(largestShift, Math.abs(displacement))
      moved.push({ id: card.id, lane: card.lane, vertical: displacement })
    }
    const height = round(card.height - start.height)
    const width = round(card.width - start.width)
    if (Math.abs(width) >= 1 || Math.abs(height) >= 1) {
      resized.push({ id: card.id, lane: card.lane, width, height })
    }
  }
  return {
    largestShift,
    extentDelta: after.extent - before.extent,
    moved,
    resized,
    visibleBefore: before.visible,
    visibleAfter: after.visible
  }
}

export function nextFrame(window) {
  return new Promise(resolve => window.requestAnimationFrame(resolve))
}

export function collectPulse(board, layout) {
  return {
    t: layout.at,
    scroll: layout.scrollTop,
    visible: layout.visible.length,
    extent: layout.extent,
    activeAnimations: board.surface.getAnimations({ subtree: true })
      .filter(item => item.playState === 'running').length
  }
}
