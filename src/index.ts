import { Context } from 'koishi'
import { Config } from './config'
import { MaimaiClient, DivingFishProvider, LXNSProvider, WechatProvider, UNSET } from 'maimai.js'
import { applyBaseCommands } from './commands/mai-base'
import { applyScoreCommands } from './commands/mai-score'
import { applySearchCommands } from './commands/mai-search'
import { applyGuessCommands } from './commands/mai-guess'
import { applyTableCommands } from './commands/mai-table'
import { applyAliasCommands } from './commands/mai-alias'
import { Renderer } from './renderer'
import { Fetcher } from './fetcher'

export * from './config'
export { formatMaimaiError } from './fetcher'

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
  accessToken?: string
  refreshToken?: string
  tokenExpiresAt?: number
  authType?: 'oauth' | 'user_token' | 'import_token' | 'cookie'
  dfSubject?: string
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
  // 数据表（保留向后兼容字段，扩展 OAuth 2.0 字段）
  ctx.model.extend('maimaidx_bind', {
    id: 'string',
    source: 'string',
    credentials: 'text',
    accessToken: 'text',
    refreshToken: 'text',
    tokenExpiresAt: 'double',
    authType: 'string',
    dfSubject: 'string',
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
  const dfProvider = new DivingFishProvider(config.dfToken ? { developer_token: config.dfToken } : undefined)
  if (config.maimaiProberProxy?.trim()) {
    const proxy = config.maimaiProberProxy.trim()
    dfProvider.base_url = proxy.endsWith('/') ? proxy : `${proxy}/`
  }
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
