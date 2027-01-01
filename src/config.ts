import { Schema } from 'koishi'

export interface Config {
  defaultSource: 'diving_fish' | 'lxns'
  fallbackSource: 'diving_fish' | 'lxns' | 'none'
  dfToken?: string
  dfClientId?: string
  dfClientSecret?: string
  dfOAuthScope: string
  lxnsToken?: string
  lxnsClientId?: string
  lxnsClientSecret?: string
  lxnsRedirectUri?: string
  wechatToken?: string
  botName: string
  customWatermark: string
  staticAssetPath: string
  onlineCoverFallback: boolean
  yuzuAliasWhitelist: boolean
  maimaiProberProxy?: string
  enableAliasPush: boolean
  enableQQNativeMarkdown: boolean
  enableQQInlineCmd: boolean
  guessTimeout: number
  guessCooldown: number
}

export const Config: Schema<Config> = Schema.intersect([
  Schema.object({
    defaultSource: Schema.union(['diving_fish', 'lxns']).default('diving_fish').description('全局默认的数据源（只能选水鱼或落雪，用于输入QQ号查分等）'),
    fallbackSource: Schema.union(['diving_fish', 'lxns', 'none']).default('lxns').description('全局默认源失效时的降级兜底数据源'),
  }).description('多源数据设置'),
  Schema.object({
    dfToken: Schema.string().role('secret').description('水鱼旧版 Developer-Token（已逐步下线，仅作兼容保留，推荐使用下方 OAuth 2.0）'),
    dfClientId: Schema.string().description('水鱼 OAuth 2.0 Client ID（用于设备码授权与 on-behalf-of 换取用户 Token）'),
    dfClientSecret: Schema.string().role('secret').description('水鱼 OAuth 2.0 Client Secret（保密客户端用于 on-behalf-of 自动换取 Token）'),
    dfOAuthScope: Schema.string().default('prober.records.read').description('水鱼 OAuth 2.0 申请权限范围 (scope)，如 prober.records.read'),
    lxnsToken: Schema.string().role('secret').description('落雪开发者 Token (LXNS Developer API，用于按 QQ/好友码查询)'),
    lxnsClientId: Schema.string().description('落雪 OAuth 2.0 Client ID（可选，用于用户授权绑定）'),
    lxnsClientSecret: Schema.string().role('secret').description('落雪 OAuth 2.0 Client Secret（可选）'),
    lxnsRedirectUri: Schema.string().description('落雪 OAuth 2.0 回调地址 Redirect URI（可选）'),
    wechatToken: Schema.string().role('secret').description('如果支持设置全局微信登录缓存，可写在此处。无则留空。')
  }).description('鉴权密钥与 OAuth 2.0'),
  Schema.object({
    botName: Schema.string().default('Bot').description('海报底部渲染显示的 Bot 名称。'),
    customWatermark: Schema.string().default('Designed by Yuri-YuzuChaN & BlueDeer233.').description('自定义海报底部的作者署名/水印信息。'),
    staticAssetPath: Schema.string().default('file:///D:/koishi/data/maimaidx/').description('本地 Maimai 图片和字体资源的根目录绝对路径 URL（必须包含 `mai/pic` 等文件夹）。'),
    onlineCoverFallback: Schema.boolean().default(true).description('本地缺少曲绘封面时，是否自动回退到水鱼/落雪官方在线曲绘 URL。'),
  }).description('渲染与文件配置'),
  Schema.object({
    yuzuAliasWhitelist: Schema.boolean().default(false).description('是否在查歌时使用 Yuzu 别名白名单模式'),
    maimaiProberProxy: Schema.string().description('代理服务器地址，用于访问境外或者代理水鱼服务器 (留空即可)'),
    enableAliasPush: Schema.boolean().default(false).description('是否开启别名推送 (WebSocket服务器)'),
  }).description('高级网络与别名设置'),
  Schema.object({
    enableQQNativeMarkdown: Schema.boolean().default(false).description('是否使用原生 QQ Markdown 发送卡片（可附带按钮框）'),
    enableQQInlineCmd: Schema.boolean().default(true).description('搭配原生 QQ Markdown 一同发送内联指令交互按钮（Keyboard）'),
  }).description('QQ 操作增强'),
  Schema.object({
    guessTimeout: Schema.number().default(60).description('猜歌超时时间（秒）'),
    guessCooldown: Schema.number().default(5).description('猜歌冷却时间（秒）'),
  }).description('猜歌游戏设置')
])
