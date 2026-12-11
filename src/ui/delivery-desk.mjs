import {
  changeSlip, pressReceipt, quotation, samplePacket, transcription
} from '../delivery/documents.mjs'
import { overflowList, pressCheck } from '../delivery/preflight.mjs'
import { saveDocument } from '../delivery/download.mjs'
import { comparisonRecord, experimentRecord } from '../delivery/experiment.mjs'
import { showDelivery } from './delivery-panel.mjs'

export class DeliveryDesk {
  constructor(ui, session, board, getDesk, announce) {
    this.ui = ui
    this.session = session
    this.board = board
    this.getDesk = getDesk
    this.announce = announce
    this.result = null
    this.refresh()
  }

  refresh() {
    // 溢出定位依赖实时版面，应用来稿后若面板仍开着就按新尺寸重测，
    // 让窄版/标准版切换后的横移程度变化直接反映在同一面板上。
    if (this.result?.type === 'overflow') {
      this.result = { type: 'overflow', value: overflowList(this.board) }
    }
    showDelivery(this.ui, this.result)
  }

  close() {
    this.result = null
    this.refresh()
  }

  display(type, value) {
    this.result = { type, value }
    this.refresh()
    const node = this.ui.decision.querySelector('[data-result]')
    this.announce(node.querySelector('h3')?.textContent ?? node.querySelector('.state')?.textContent)
  }

  check() {
    return pressCheck(this.getDesk(), this.session.current, this.session.latest)
  }

  save(label, type, value) {
    saveDocument(this.ui.document, label, type, value)
    this.announce('已准备下载 ' + label)
  }

  handle(key, id) {
    const current = this.session.current
    switch (key) {
      case 'verify-press':
        this.display('approval', this.check())
        break
      case 'receipt':
        this.save('签样-' + current.revision, 'json',
          pressReceipt(current, this.session.latest, this.getDesk(), this.check()))
        break
      case 'download-experiment':
        if (this.session.latest) this.save('更新观测-' + current.revision, 'json',
          experimentRecord(this.session.latest))
        break
      case 'download-comparison':
        if (this.session.comparison) this.save('对照记录-' + current.revision, 'json',
          comparisonRecord(this.session.comparison))
        break
      case 'revoke-signoff':
        this.getDesk().revoke(id)
        this.display('approval', this.check())
        break
      case 'change-slip':
        this.display('changes', changeSlip(this.session.latest))
        break
      case 'download-changes':
        this.save('变更单-' + current.revision, 'json', changeSlip(this.session.latest))
        break
      case 'scope-report':
        this.display('sample', samplePacket(this.board))
        break
      case 'download-sample':
        this.save('抽样-' + current.revision, 'json', samplePacket(this.board))
        break
      case 'transcription':
        this.display('transcription', transcription(this.session.opening, 'stations'))
        break
      case 'download-table':
        this.save('站位观测表', 'csv', transcription(this.session.opening, 'stations').csv)
        break
      case 'overflow-report':
        this.display('overflow', overflowList(this.board))
        break
      case 'locate-overflow': {
        const [cardId, region] = String(id).split('|')
        const target = this.board.goToRegion(cardId, region)
        if (target) {
          const title = this.board.card(cardId)?.querySelector('h3').textContent ?? cardId
          this.announce('已定位 ' + title + ' 的内层横移区')
        }
        break
      }
      case 'export-quote': {
        const quote = quotation(this.getDesk(), current)
        if (quote) this.save('暂存引文', 'json', quote)
        break
      }
      default:
        return false
    }
    return true
  }
}
