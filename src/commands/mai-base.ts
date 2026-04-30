import { Context, h } from 'koishi'
import { Config } from '../config'
import { MaimaiClient } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher } from '../fetcher'

export function applyBaseCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 帮助指令
  ctx.command('maimaidx', 'maimai DX 相关功能')
    .example('maimaidx')
    .alias('帮助maimaidx', '帮助maimaiDX')
    .action(async ({ session }) => {
      return await renderer.renderHelp()
    })

  // 项目地址
  ctx.command('maimaidx.repo', '显示项目地址')
    .alias('项目地址maimaidx', '项目地址maimaiDX')
    .action(() => {
      return '项目地址：https://github.com/ZhiheZier/astrbot_plugin_maimaidx\n当前为其 Koishi 社区 JS 移植版 (基于 koishi-plugin-maimaidx + maimai.js)'
    })

  // 更新数据
  ctx.command('maimaidx.update', '手动更新数据', { authority: 3 })
    .alias('更新maimai数据')
    .action(async ({ session }) => {
      try {
        if (session) await session.send('正在更新 maimai 数据...')
        // 强制刷新本地缓存
        await client.songs()
        return 'maimai数据更新完成'
      } catch (e: any) {
        return `数据更新失败: ${e.message}`
      }
    })

  ctx.command('maimai.bind <source:string> [credentials:text]', '绑定你的数据源与私人凭证 (可选: diving_fish/lxns/wechat)')
    .usage('maimai.bind diving_fish <账号>\nmaimai.bind lxns <token>\nmaimai.bind wechat <cookie>')
    .example('maimai.bind diving_fish player123')
    .action(async ({ session }, source, credentials) => {
      if (!session || !session.userId) return '无法获取会话用户信息，只能在正常聊天环境绑定。'
      
      const allowedSources = ['diving_fish', 'lxns', 'wechat']
      if (!allowedSources.includes(source)) {
        return '数据源不合法，仅支持绑定如下数据源之一: diving_fish, lxns, wechat。\n如果你需要绑定微信公众号，请将拦截到的 cookie 作为第二参数输入。'
      }

      const bindId = `${session.platform}:${session.userId}`
      // Update or insert database explicitly
      await ctx.database.upsert('maimaidx_bind', [
        { id: bindId, source: source as any, credentials: credentials || '' }
      ])
      
      return `[Maimaidx Binds]\n已成功绑定数据源偏好首选为: ${source}。` + (credentials ? '\n成功保存了您的隐私认证凭证。由于数据直接存储在本机核心库里，不泄露给落雪或水鱼，请放心使用。' : '')
    })
}
