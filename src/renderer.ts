import { Context } from 'koishi'
import { Config } from './config'
import { renderB50Html } from './renderer/b50'
import { renderSongInfoHtml } from './renderer/info'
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
    if (basePath.startsWith('file://')) {
      basePath = fileURLToPath(basePath)
    }
    const fullPath = join(basePath, relativePath)
    return existsSync(fullPath) && statSync(fullPath).isFile()
  }

  // 获取封面，带回退逻辑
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

  // 获取资源的绝对或者本地可访问 URL
  public getAssetUrl(relativePath: string): string {
    if (this.assetCache.has(relativePath)) {
      return this.assetCache.get(relativePath)!
    }

    let basePath = this.config.staticAssetPath
    if (basePath.startsWith('file://')) {
      basePath = fileURLToPath(basePath)
    }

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
      // 找不到图片的话返回 1x1 透明图片防止 Puppeteer 一直挂机寻找或者报错
      const transparentBuf = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
      this.assetCache.set(relativePath, transparentBuf)
      return transparentBuf
    }
  }

  public async renderHelp(): Promise<string | any> {
    const helpAsset = this.getAssetUrl('maimaidxhelp.png')
    return `<image url="${helpAsset}"/>`
  }

  public async renderB50(player: DivingFishPlayer, bests: PlayerBests): Promise<any> {
    const html = renderB50Html(player, bests, this)

    const page = await (this.ctx as any).puppeteer.page()
    try {
      await page.setViewport({ width: 1400, height: 1650 }) // 假设原本 b50 大概在这个宽度
      await page.setContent(html, { waitUntil: 'load' })
      const buf = await page.screenshot({ type: 'jpeg', fullPage: true, quality: 90 })
      return require('koishi').h.image(buf, 'image/jpeg')
    } finally {
      await page.close()
    }
  }

  public async renderSongInfo(song: Song): Promise<any> {
    const html = renderSongInfoHtml(song, this)

    const page = await (this.ctx as any).puppeteer.page()
    try {
      await page.setViewport({ width: 1200, height: 1250 }) // fit to our background logic
      await page.setContent(html, { waitUntil: 'load' })
      const buf = await page.screenshot({ type: 'jpeg', fullPage: true, quality: 90 })
      return require('koishi').h.image(buf, 'image/jpeg')
    } finally {
      await page.close()
    }
  }
}
