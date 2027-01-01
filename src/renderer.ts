import { Context, h } from 'koishi'
import { Config } from './config'
import { renderB50Html } from './renderer/b50'
import { renderSongInfoHtml } from './renderer/info'
import { renderMinfoHtml } from './renderer/minfo'
import { renderTableHtml } from './renderer/table'
import { renderHelpHtml } from './renderer/help'
import { renderPlateTableHtml, PlateTableData } from './renderer/plate-table'
import { renderAnalysisHtml } from './renderer/analysis'
import { renderRankingHtml, RankingRenderData } from './renderer/ranking'
import { renderActivityHtml } from './renderer/activity'
import type { LxnsActivityData } from './fetcher'
import { renderTextToImageHtml } from './utils/text-image'
import { DivingFishPlayer, LXNSPlayer, Player, PlayerBests, Song, DivingFishProvider, LXNSProvider, normalizeSongId } from 'maimai.js'
import { readFileSync, existsSync, statSync } from 'fs'
import { extname, resolve, sep } from 'path'
import { fileURLToPath } from 'url'

const TRANSPARENT_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const MAX_ASSET_CACHE_ENTRIES = 500

export class Renderer {
  public ctx: Context
  public config: Config

  constructor(ctx: Context, config: Config) {
    this.ctx = ctx
    this.config = config
  }

  private assetCache: Map<string, string> = new Map()

  private resolveAssetPath(relativePath: string): string | null {
    if (!relativePath || relativePath.includes('\0')) return null
    let basePath = this.config.staticAssetPath
    if (!basePath) return null
    if (basePath.startsWith('file://')) {
      try {
        basePath = fileURLToPath(basePath)
      } catch {
        return null
      }
    }

    const resolvedBase = resolve(basePath)
    const candidates: string[] = [relativePath]
    if (!relativePath.includes('/')) {
      candidates.push(`font/${relativePath}`)
    }
    if (relativePath.startsWith('mai/pic/')) {
      const file = relativePath.slice('mai/pic/'.length)
      const aliasMap: Record<string, string> = {
        'b50_bg.png': 'b50.png',
        'song_bg.png': 'chart_info.png',
        'info_bg.png': 'play_info.png',
        'ra-dx.png': 'ra_dx.png',
      }
      const mapped = aliasMap[file]
      if (mapped) {
        candidates.push(`mai/pic/prism_plus/${mapped}`, `mai/pic/circle/${mapped}`)
      }
      candidates.push(`mai/pic/prism_plus/${file}`, `mai/pic/circle/${file}`)
    }

    for (const rel of candidates) {
      const fullPath = resolve(resolvedBase, rel)
      if (fullPath !== resolvedBase && !fullPath.startsWith(resolvedBase + sep)) {
        continue
      }
      try {
        if (existsSync(fullPath) && statSync(fullPath).isFile()) return fullPath
      } catch {
        continue
      }
    }
    return null
  }

  public hasAsset(relativePath: string): boolean {
    if (this.assetCache.has(relativePath)) return true
    return this.resolveAssetPath(relativePath) !== null
  }

  public getCoverUrl(music_id: number | string): string {
    const rawId = Number(music_id)
    let id = rawId
    if (this.hasAsset(`mai/cover/${id}.png`)) return this.getAssetUrl(`mai/cover/${id}.png`)
    if (id > 100000) {
      id -= 100000
      if (this.hasAsset(`mai/cover/${id}.png`)) return this.getAssetUrl(`mai/cover/${id}.png`)
    }
    if ((1000 < id && id < 10000) || (10000 < id && id <= 11000)) {
      for (const _id of [id + 10000, id - 10000]) {
        if (this.hasAsset(`mai/cover/${_id}.png`)) return this.getAssetUrl(`mai/cover/${_id}.png`)
      }
    }
    if (this.config.onlineCoverFallback !== false && Number.isFinite(rawId) && rawId > 0) {
      const normalizedId = normalizeSongId(rawId)
      return this.config.defaultSource === 'lxns'
        ? LXNSProvider.assetUrl('jacket', normalizedId)
        : DivingFishProvider.coverUrl(normalizedId)
    }
    return this.getAssetUrl('mai/cover/11000.png')
  }

  public getAssetUrl(relativePath: string): string {
    if (this.assetCache.has(relativePath)) return this.assetCache.get(relativePath)!
    const fullPath = this.resolveAssetPath(relativePath)

    if (fullPath) {
      const ext = extname(fullPath).toLowerCase()
      let mime = 'application/octet-stream'
      if (ext === '.png') mime = 'image/png'
      else if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg'
      else if (ext === '.ttf') mime = 'font/ttf'
      else if (ext === '.otf') mime = 'font/otf'

      const buf = readFileSync(fullPath)
      const base64 = `data:${mime};base64,${buf.toString('base64')}`
      if (this.assetCache.size >= MAX_ASSET_CACHE_ENTRIES) {
        const oldestKey = this.assetCache.keys().next().value
        if (oldestKey !== undefined) this.assetCache.delete(oldestKey)
      }
      this.assetCache.set(relativePath, base64)
      return base64
    }
    return TRANSPARENT_PNG
  }

  public async renderHelp(): Promise<any> {
    if (this.hasAsset('maimaidxhelp.png')) {
      return h.image(this.getAssetUrl('maimaidxhelp.png'))
    }
    const html = renderHelpHtml(this)
    return await this._screenshot(html, 1280, 900)
  }

  public async renderB50(player: DivingFishPlayer | LXNSPlayer | Player, bests: PlayerBests, variantTitle = 'BEST 50'): Promise<any> {
    const html = renderB50Html(player, bests, this, variantTitle)
    return await this._screenshot(html, 1400, 1650)
  }

  public async renderSongInfo(song: Song): Promise<any> {
    const html = renderSongInfoHtml(song, this)
    const isNative = this.hasAsset('mai/pic/song_bg.png')
    return await this._screenshot(html, isNative ? 1200 : 1120, isNative ? 1300 : 1000)
  }

  public async renderMinfo(song: Song, scores: any): Promise<any> {
    const html = renderMinfoHtml(song, scores, this)
    const isNative = this.hasAsset('mai/pic/info_bg.png')
    return await this._screenshot(html, isNative ? 1200 : 1120, isNative ? 900 : 760)
  }

  public async renderTable(entries: any[], level: string): Promise<any> {
    const html = renderTableHtml(entries, level, this, false)
    const dsMap = new Map<string, number>()
    for (const e of entries) {
      const k = Number(e.ds ?? 0).toFixed(1)
      dsMap.set(k, (dsMap.get(k) || 0) + 1)
    }
    let lines = 0
    for (const count of dsMap.values()) {
      lines += count === 0 ? 1 : Math.ceil(count / 14)
    }
    const height = 325 + dsMap.size * 20 + 85 * lines
    return await this._screenshot(html, 1400, height)
  }

  public async renderProgressTable(entries: any[], level: string): Promise<any> {
    const html = renderTableHtml(entries, level, this, true)
    const dsMap = new Map<string, number>()
    for (const e of entries) {
      const k = Number(e.ds ?? 0).toFixed(1)
      dsMap.set(k, (dsMap.get(k) || 0) + 1)
    }
    let lines = 0
    for (const count of dsMap.values()) {
      lines += count === 0 ? 1 : Math.ceil(count / 14)
    }
    const height = 325 + dsMap.size * 20 + 85 * lines
    return await this._screenshot(html, 1400, height)
  }

  public async renderPlateTable(data: PlateTableData): Promise<any> {
    const html = renderPlateTableHtml(data, this)
    return await this._screenshot(html, 1360, 800)
  }

  public async renderAnalysis(player: DivingFishPlayer | LXNSPlayer | Player, bests: PlayerBests): Promise<any> {
    const html = renderAnalysisHtml(player, bests, this)
    return await this._screenshot(html, 1200, 920)
  }

  public async renderRanking(data: RankingRenderData): Promise<any> {
    const html = renderRankingHtml(data, this)
    return await this._screenshot(html, 1080, 900)
  }

  public async renderActivity(data: LxnsActivityData): Promise<any> {
    const html = renderActivityHtml(data, this)
    const hasRecent = (data.recentScores?.length || 0) > 0
    return await this._screenshot(html, 1200, hasRecent ? 1160 : 920)
  }

  public async renderTextImage(text: string): Promise<any> {
    const html = renderTextToImageHtml(text, this)
    const lines = text.split('\n')
    const fontSize = 24
    const lineMargin = 4
    const padding = 10
    const lineHeight = fontSize + lineMargin
    const height = lineHeight * lines.length + padding * 2

    let maxColWidth = 0
    for (const line of lines) {
      let w = 0
      for (const ch of line) {
        const code = ch.codePointAt(0) || 0
        w += code > 0x7f ? 2 : 1
      }
      maxColWidth = Math.max(maxColWidth, w)
    }
    const charWidth = fontSize * 0.6
    const width = Math.ceil(maxColWidth * charWidth) + padding * 2

    return await this._screenshot(html, Math.max(width, 200), Math.max(height, 50))
  }

  public async renderCroppedCover(musicId: number | string): Promise<any> {
    const coverUrl = this.getCoverUrl(musicId)
    const cropX = Math.floor(Math.random() * 150)
    const cropY = Math.floor(Math.random() * 150)
    const html = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body { margin:0; width:200px; height:200px; overflow:hidden; background:#1e2240; }
      img { position:absolute; left:-${cropX}px; top:-${cropY}px; width:400px; height:400px; object-fit:cover; }
    </style>
  </head>
  <body><img src="${coverUrl}" /></body>
</html>`
    return await this._screenshot(html, 200, 200)
  }

  private async _screenshot(html: string, width: number, height: number): Promise<any> {
    const page = await (this.ctx as any).puppeteer.page()
    try {
      await page.setViewport({ width, height })
      await page.setContent(html, { waitUntil: 'networkidle0' })
      const buf = await page.screenshot({ type: 'jpeg', fullPage: true, quality: 90 })
      return h.image(buf, 'image/jpeg')
    } finally {
      await page.close()
    }
  }
}
