import { Context, h } from 'koishi'
import { Config } from './config'
import { renderB50Html } from './renderer/b50'
import { renderSongInfoHtml } from './renderer/info'
import { renderMinfoHtml } from './renderer/minfo'
import { renderTableHtml } from './renderer/table'
import { renderTextToImageHtml } from './utils/text-image'
import { DivingFishPlayer, PlayerBests, Song } from 'maimai.js'
import { readFileSync, existsSync, statSync } from 'fs'
import { extname, join } from 'path'
import { fileURLToPath } from 'url'

export class Renderer {
  public ctx: Context
  public config: Config

  constructor(ctx: Context, config: Config) {
    this.ctx = ctx
    this.config = config
  }

  private assetCache: Map<string, string> = new Map()

  public hasAsset(relativePath: string): boolean {
    if (this.assetCache.has(relativePath)) return true
    let basePath = this.config.staticAssetPath
    if (basePath.startsWith('file://')) basePath = fileURLToPath(basePath)
    const fullPath = join(basePath, relativePath)
    return existsSync(fullPath) && statSync(fullPath).isFile()
  }

  public getCoverUrl(music_id: number | string): string {
    let id = Number(music_id)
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
    return this.getAssetUrl('mai/cover/11000.png')
  }

  public getAssetUrl(relativePath: string): string {
    if (this.assetCache.has(relativePath)) return this.assetCache.get(relativePath)!
    let basePath = this.config.staticAssetPath
    if (basePath.startsWith('file://')) basePath = fileURLToPath(basePath)
    const fullPath = join(basePath, relativePath)

    if (existsSync(fullPath) && statSync(fullPath).isFile()) {
      const ext = extname(fullPath).toLowerCase()
      let mime = 'application/octet-stream'
      if (ext === '.png') mime = 'image/png'
      else if (ext === '.jpg' || ext === '.jpeg') mime = 'image/jpeg'
      else if (ext === '.ttf') mime = 'font/ttf'
      else if (ext === '.otf') mime = 'font/otf'

      const buf = readFileSync(fullPath)
      const base64 = `data:${mime};base64,${buf.toString('base64')}`
      this.assetCache.set(relativePath, base64)
      return base64
    } else {
      const transparentBuf = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
      this.assetCache.set(relativePath, transparentBuf)
      return transparentBuf
    }
  }

  public async renderHelp(): Promise<any> {
    const helpAsset = this.getAssetUrl('maimaidxhelp.png')
    return h.image(helpAsset)
  }

  public async renderB50(player: DivingFishPlayer, bests: PlayerBests): Promise<any> {
    const html = renderB50Html(player, bests, this)
    return await this._screenshot(html, 1400, 1650)
  }

  public async renderSongInfo(song: Song): Promise<any> {
    const html = renderSongInfoHtml(song, this)
    return await this._screenshot(html, 1200, 1250)
  }

  public async renderMinfo(song: Song, scores: any): Promise<any> {
    const html = renderMinfoHtml(song, scores, this)
    return await this._screenshot(html, 1200, 900)
  }

  public async renderTable(entries: any[], level: string): Promise<any> {
    const html = renderTableHtml(entries, level, this, false)
    // 动态高度：每行5个封面，每个封面约120px高
    const rows = Math.ceil(entries.length / 5)
    const height = 200 + rows * 150
    return await this._screenshot(html, 1200, height)
  }

  public async renderProgressTable(entries: any[], level: string): Promise<any> {
    const html = renderTableHtml(entries, level, this, true)
    const rows = Math.ceil(entries.length / 5)
    const height = 200 + rows * 150
    return await this._screenshot(html, 1200, height)
  }

  public async renderTextImage(text: string): Promise<any> {
    const html = renderTextToImageHtml(text, this)
    const lines = text.split('\n').length
    const height = Math.max(400, lines * 28 + 100)
    return await this._screenshot(html, 880, height)
  }

  public async renderCroppedCover(musicId: number | string): Promise<any> {
    // 渲染一个随机裁剪的封面区域用于猜曲绘
    const coverUrl = this.getCoverUrl(musicId)
    const cropX = Math.floor(Math.random() * 150)
    const cropY = Math.floor(Math.random() * 150)
    const html = `
      <!DOCTYPE html><html><head><style>
        body { margin:0; width:200px; height:200px; overflow:hidden; }
        img { position:absolute; left:-${cropX}px; top:-${cropY}px; width:400px; height:400px; }
      </style></head>
      <body><img src="${coverUrl}" /></body></html>
    `
    return await this._screenshot(html, 200, 200)
  }

  private async _screenshot(html: string, width: number, height: number): Promise<any> {
    const page = await (this.ctx as any).puppeteer.page()
    try {
      await page.setViewport({ width, height })
      await page.setContent(html, { waitUntil: 'load' })
      const buf = await page.screenshot({ type: 'jpeg', fullPage: true, quality: 90 })
      return h.image(buf, 'image/jpeg')
    } finally {
      await page.close()
    }
  }
}
