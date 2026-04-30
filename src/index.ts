import { Context, Schema } from 'koishi'
import { Config } from './config'
import { MaimaiClient, DivingFishProvider, LXNSProvider, WechatProvider, plate_to_version, Version, UNSET } from 'maimai.js'
import { applyBaseCommands } from './commands/mai-base'
import { applyScoreCommands } from './commands/mai-score'
import { applySearchCommands } from './commands/mai-search'
import { Renderer } from './renderer'
import { Fetcher } from './fetcher'

export * from './config'

export const name = 'maimaidx'

export const inject = {
  required: ['database', 'puppeteer'],
  optional: ['server.temp']
}

declare module 'koishi' {
  interface Tables {
    maimaidx_bind: MaimaidxBind
  }
}

export interface MaimaidxBind {
  id: string // Format: `${platform}:${userId}`
  source: 'diving_fish' | 'lxns' | 'wechat'
  credentials?: string
}

export function apply(ctx: Context, config: Config) {
  // 注入环境修复：修复 maimai.js 内部长期未更新的 b35/b15 版本分界限
  // 目前新服已步入 PRiSM，B15 应仅为 PRiSM (25000) 之后的曲目。
  //由于 maimai.js 中写死了以 "辉" 作为判断界限，我们运行时动态覆盖其映射关系
  if (plate_to_version && Version) {
    plate_to_version['辉'] = Version.MAIMAI_DX_PRISM || 25000
    // 同时也修正关联的日服版（这不影响国服判断，但是防患于未然）
    const { plate_to_version_jp } = require('maimai.js')
    if (plate_to_version_jp) plate_to_version_jp['辉'] = Version.MAIMAI_DX_PRISM || 25000
  }

  // 注入数据表
  ctx.model.extend('maimaidx_bind', {
    id: 'string',
    source: 'string',
    credentials: 'text'
  }, { primary: 'id' })

  // Initialize Maimai.js Components
  const client = new MaimaiClient()
  const dfProvider = new DivingFishProvider(config.dfToken)
  const lxnsProvider = new LXNSProvider(config.lxnsToken)
  const wechatProvider = new WechatProvider() // Token can be passed in credentials
  
  const renderer = new Renderer(ctx, config)
  const fetcher = new Fetcher(client, dfProvider, lxnsProvider, wechatProvider, config, ctx)

  // Register commands
  applyBaseCommands(ctx, config, client, renderer, fetcher)
  applyScoreCommands(ctx, config, client, renderer, fetcher)
  applySearchCommands(ctx, config, client, renderer)
  
  ctx.on('ready', async () => {
    ctx.logger('maimaidx').info('maimaidx 插件已加载。正在后台初始化必要数据...')
    try {
      // 预加载基础曲目数据
      // 预加载基础曲目数据 (连带曲线拟合数据，否则铺面详情没有拟合分数)
      await client.songs(UNSET, UNSET, dfProvider)
      ctx.logger('maimaidx').info('maimai 曲目与拟合数据预加载完成！')
    } catch (e) {
      ctx.logger('maimaidx').error('预加载数据失败:', e)
    }
  })
}
