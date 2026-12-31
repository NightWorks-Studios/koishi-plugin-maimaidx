# koishi-plugin-maimaidx

基于 Koishi 的 maimai DX 查分/查歌插件（已升级至 `maimai.js@^2.0.0`），支持水鱼 / 落雪 OAuth 2.0 绑定、B50、单曲成绩、全服统计、定数表、完成表、牌子进度、等级进度、猜歌等功能。

## 功能概览

- 多数据源查分：DivingFish（公开查询 / OAuth 2.0 设备码与 `on-behalf-of` / 导入 Token）、LXNS（开发者 API / OAuth 2.0 / 个人 Token / 好友码）、Wechat
- 常用成绩查询：`b50`（支持 QQ 号、`@提及`、水鱼用户名）、`minfo`、`ginfo`、`分数线`、`计算分数`
- 曲库检索：`查歌`、`id`、`随歌`、`来个`、`定数查歌`、`bpm查歌`、`曲师查歌`、`谱师查歌`、`别名查歌`、`查看别名`
- 进度类功能：`定数表`、`完成表`、`牌子进度`、`等级进度`
- 娱乐与群功能：`今日mai`、`猜歌`（支持曲名与别名作答）、`猜曲绘`、`猜歌开关`、`别名推送`
- QQ 适配增强：可选原生 Markdown 卡片与内联按钮

## 前置依赖

插件注入要求：

- `database`
- `puppeteer`
- `server`

可选：

- `server.temp`

## 资源准备

请在本地准备 maimai 资源目录，并在配置中设置 `staticAssetPath`。

- 默认值：`file:///D:/koishi/data/maimaidx/`
- 目录下需包含 `mai/pic` 等资源子目录
- 开启 `onlineCoverFallback`（默认开启）后，本地缺少曲绘封面时会自动回退到水鱼或落雪官方在线曲绘 URL

## 配置说明

### 多源与鉴权

- `defaultSource`: 全局默认数据源（`diving_fish` 或 `lxns`）
- `fallbackSource`: 默认源失效时兜底源（`diving_fish` / `lxns` / `none`）
- `dfClientId` / `dfClientSecret` / `dfOAuthScope`: 水鱼 OAuth 2.0 配置（推荐，用于替代已下线的旧版 Developer-Token 接口）
- `dfToken`: 水鱼旧版 Developer-Token（仅兼容保留）
- `lxnsToken`: 落雪开发者 Token（Developer API，用于按 QQ / 好友码查询）
- `lxnsClientId` / `lxnsClientSecret` / `lxnsRedirectUri`: 落雪 OAuth 2.0 配置（可选）
- `wechatToken`: Wechat 相关凭证（可选）

### 渲染与行为

- `botName`: 海报底部显示名称
- `customWatermark`: 自定义水印
- `staticAssetPath`: 本地资源根目录 URL
- `onlineCoverFallback`: 本地缺少曲绘时是否回退到在线官方曲绘
- `maimaiProberProxy`: 水鱼查分器代理基地址（留空使用官方地址）
- `guessTimeout`: 猜歌超时秒数
- `guessCooldown`: 猜歌冷却秒数

### QQ 增强

- `enableQQNativeMarkdown`: 启用 QQ 原生 Markdown 卡片
- `enableQQInlineCmd`: 启用内联按钮命令

## 常用命令

### 基础与绑定

- `maimaidx`: 显示帮助
- `maimaidx.update`: 刷新曲库缓存（权限 3）
- `绑定水鱼 [用户名|token:<导入Token>]`（`maimai.dfbind`）: 发起水鱼 OAuth 2.0 设备码授权，或直接绑定用户名 / 导入 Token
- `绑定落雪 [code:<授权码>|好友码|个人Token]`（`maimai.lxbind`）: 获取落雪 OAuth 2.0 授权链接，或绑定授权码 / 好友码 / 个人 Token
- `maimai.bind <source> [credentials]`: 通用数据源绑定（`diving_fish` / `lxns` / `wechat`）
- `解绑`（`maimai.unbind`）: 解除当前绑定

### 成绩相关

- `b50 [QQ号|@提及|水鱼用户名]`: 查询 Best 50
- `minfo <关键词>`: 查询个人单曲成绩
- `ginfo <关键词>`: 查询全服统计
- `分数线 <难度+ID> <达成率>`: 计算容错
- `计算分数 <表达式>`: 定数与达成率换算 Rating

### 查歌相关

- `查歌 <关键词>` / `id <歌曲ID>` / `随歌` / `来个 <条件>`
- `定数查歌 <定数或范围>`
- `bpm查歌 <BPM或范围>`
- `曲师查歌 <名称>` / `谱师查歌 <名称>`
- `别名查歌 <别名>` / `查看别名 <关键词>`

### 进度与玩法

- `定数表 <等级>` / `完成表 <等级>`
- `牌子进度 <牌子名>`
- `等级进度 <等级> <目标评级>`
- `今日mai` / `查看排名 [页码]` / `我的排名`
- `猜歌` / `猜歌提示` / `不猜了` / `猜曲绘`
- `猜歌开关 开启|关闭`（权限 2）
- `别名推送 开启|关闭`（权限 2）

## 开发与测试

```bash
npm install
npm run typecheck
npm test
```

## 致谢

- 原项目思路与生态来源：`astrbot_plugin_maimaidx`
- JS 数据与接口支持：`maimai.js` (v2.0)
