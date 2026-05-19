# koishi-plugin-maimaidx

基于 Koishi 的 maimai DX 查分/查歌插件，支持 B50、单曲成绩、全服统计、定数表、完成表、牌子进度、等级进度、猜歌等功能。

## 功能概览

- 多数据源查分：DivingFish、LXNS、Wechat（按绑定/配置自动选择）
- 常用成绩查询：`b50`、`minfo`、`ginfo`、`分数线`、`计算分数`
- 曲库检索：`查歌`、`id`、`随歌`、`定数查歌`、`bpm查歌`、`曲师查歌`、`谱师查歌`、`别名查歌`
- 进度类功能：`定数表`、`完成表`、`牌子进度`、`等级进度`
- 娱乐与群功能：`猜歌`、`猜曲绘`、`猜歌开关`、`别名推送`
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
- 目录下需包含如 `mai/pic` 等资源子目录

如果资源不完整，图片渲染类命令（如 B50、曲目信息图、定数表）可能失败或显示异常。

## 配置说明

### 多源与鉴权

- `defaultSource`: 全局默认数据源（`diving_fish` 或 `lxns`）
- `fallbackSource`: 默认源失效时兜底源（`diving_fish` / `lxns` / `none`）
- `dfToken`: DivingFish Token
- `lxnsToken`: LXNS Token
- `wechatToken`: Wechat 相关凭证（可选）

### 渲染与行为

- `botName`: 海报底部显示名称
- `customWatermark`: 自定义水印
- `staticAssetPath`: 本地资源根目录 URL
- `guessTimeout`: 猜歌超时秒数
- `guessCooldown`: 猜歌冷却秒数

### QQ 增强

- `enableQQNativeMarkdown`: 启用 QQ 原生 Markdown 卡片
- `enableQQInlineCmd`: 启用内联按钮命令

## 常用命令

### 基础

- `maimaidx`: 显示帮助
- `maimaidx.update`: 刷新曲库缓存（权限 3）
- `maimai.bind <source> [credentials]`: 绑定数据源与凭证

### 成绩相关

- `b50 [QQ号]`: 查询 Best 50
- `minfo <关键词>`: 查询个人单曲成绩
- `ginfo <关键词>`: 查询全服统计
- `分数线 <难度+ID> <达成率>`: 计算容错
- `计算分数 <表达式>`: 定数与达成率换算 Rating

### 查歌相关

- `查歌 <关键词>` / `id <歌曲ID>` / `随歌`
- `定数查歌 <定数或范围>`
- `bpm查歌 <BPM或范围>`
- `曲师查歌 <名称>` / `谱师查歌 <名称>`
- `别名查歌 <别名>` / `查看别名 <关键词>`

### 进度与玩法

- `定数表 <等级>` / `完成表 <等级>`
- `牌子进度 <牌子名>`
- `等级进度 <等级> <目标评级>`
- `猜歌` / `猜歌提示` / `不猜了` / `猜曲绘`
- `猜歌开关 开启|关闭`（权限 2）
- `别名推送 开启|关闭`（权限 2）

## 数据源建议

- 建议至少配置并绑定一个可用数据源（DivingFish 或 LXNS）
- 群内多人使用时，推荐每位用户分别执行 `maimai.bind`

## 致谢

- 原项目思路与生态来源：`astrbot_plugin_maimaidx`
- JS 数据与接口支持：`maimai.js`
