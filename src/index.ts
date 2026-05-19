import { Context, Schema } from 'koishi'
import { Config } from './config'
import { MaimaiClient, DivingFishProvider, LXNSProvider, WechatProvider, plate_to_version, Version, UNSET } from 'maimai.js'
import { applyBaseCommands } from './commands/mai-base'
import { applyScoreCommands } from './commands/mai-score'
import { applySearchCommands } from './commands/mai-search'
import { applyGuessCommands } from './commands/mai-guess'
import { applyTableCommands } from './commands/mai-table'
import { applyAliasCommands } from './commands/mai-alias'
import { Renderer } from './renderer'
import { Fetcher } from './fetcher'

export * from './config'

export const name = 'maimaidx'

export const inject = {
  required: ['database', 'puppeteer', 'server'],
  optional: ['server.temp']
}

declare module 'koishi' {
  interface Tables {
    maimaidx_bind: MaimaidxBind
    maimaidx_guess_switch: MaimaidxGuessSwitch
    maimaidx_alias_switch: MaimaidxAliasSwitch
  }
}

export interface MaimaidxBind {
  id: string
  source: 'diving_fish' | 'lxns' | 'wechat'
  credentials?: string
}

export interface MaimaidxGuessSwitch {
  groupId: string
  enabled: boolean
}

export interface MaimaidxAliasSwitch {
  groupId: string
  enabled: boolean
}

export function apply(ctx: Context, config: Config) {
  // 修复 maimai.js 版本分界
  if (plate_to_version && Version) {
    plate_to_version['辉'] = Version.MAIMAI_DX_PRISM || 25000
    try {
      const { plate_to_version_jp } = require('maimai.js')
      if (plate_to_version_jp) plate_to_version_jp['辉'] = Version.MAIMAI_DX_PRISM || 25000
    } catch {}
  }

  // 数据表
  ctx.model.extend('maimaidx_bind', {
    id: 'string',
    source: 'string',
    credentials: 'text'
  }, { primary: 'id' })

  ctx.model.extend('maimaidx_guess_switch', {
    groupId: 'string',
    enabled: 'boolean'
  }, { primary: 'groupId' })

  ctx.model.extend('maimaidx_alias_switch', {
    groupId: 'string',
    enabled: 'boolean'
  }, { primary: 'groupId' })

  // 初始化组件
  const client = new MaimaiClient()
  const dfProvider = new DivingFishProvider(config.dfToken)
  const lxnsProvider = new LXNSProvider(config.lxnsToken)
  const wechatProvider = new WechatProvider()

  const renderer = new Renderer(ctx, config)
  const fetcher = new Fetcher(client, dfProvider, lxnsProvider, wechatProvider, config, ctx)

  // 注册所有命令模块
  applyBaseCommands(ctx, config, client, renderer, fetcher)
  applyScoreCommands(ctx, config, client, renderer, fetcher)
  applySearchCommands(ctx, config, client, renderer, fetcher)
  applyGuessCommands(ctx, config, client, renderer)
  applyTableCommands(ctx, config, client, renderer, fetcher)
  applyAliasCommands(ctx, config, client, renderer)

  ctx.on('ready', async () => {
    ctx.logger('maimaidx').info('maimaidx 插件已加载。正在后台初始化必要数据...')
    try {
      await client.songs(UNSET, UNSET, dfProvider)
      ctx.logger('maimaidx').info('maimai 曲目与拟合数据预加载完成！')
    } catch (e) {
      ctx.logger('maimaidx').error('预加载数据失败:', e)
    }
  })
}
