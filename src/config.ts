import { Schema } from 'koishi'

export interface Config {
  defaultSource: 'diving_fish' | 'lxns'
  fallbackSource: 'diving_fish' | 'lxns' | 'none'
  dfToken?: string
  lxnsToken?: string
  wechatToken?: string
  botName: string
  customWatermark: string
  staticAssetPath: string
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
    dfToken: Schema.string().role('secret').description('查分器 Token (DivingFish) [必须填写以完全使用水鱼功能]'),
    lxnsToken: Schema.string().role('secret').description('落雪开发者 Token (LXNS) [必须填写以完全使用落雪功能]'),
    wechatToken: Schema.string().role('secret').description('如果支持设置全局微信登录缓存，可写在此处。无则留空。')
  }).description('鉴权密钥'),
  Schema.object({
    botName: Schema.string().default('Bot').description('海报底部渲染显示的 Bot 名称。'),
    customWatermark: Schema.string().default('Designed by Yuri-YuzuChaN & BlueDeer233.').description('自定义海报底部的作者署名/水印信息。'),
    staticAssetPath: Schema.string().default('file:///D:/koishi/data/maimaidx/').description('本地 Maimai 图片和字体资源的根目录绝对路径 URL（必须包含 `mai/pic` 等文件夹）。'),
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
