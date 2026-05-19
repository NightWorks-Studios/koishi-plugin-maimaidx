import { Context, h } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, UNSET } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher } from '../fetcher'
import { qqhash } from '../utils/hash'
import { wm_list, diffs } from '../data/constants'
import { sendMaimaiOutput } from '../utils/qq'

export function applyBaseCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 帮助指令
  ctx.command('maimaidx', 'maimai DX 查分/查歌/猜歌等功能合集')
    .example('maimaidx —— 查看帮助图片')
    .alias('帮助maimaidx', '帮助maimaiDX')
    .usage('显示 maimai DX 插件的功能帮助图。子命令包括：b50、查歌、猜歌、定数表等。')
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
  ctx.command('maimaidx.update', '手动刷新 maimai 歌曲/定数数据缓存', { authority: 3 })
    .alias('更新maimai数据')
    .usage('管理员命令（权限等级3）。强制从数据源重新拉取歌曲列表和定数数据。')
    .action(async ({ session }) => {
      try {
        if (session) await session.send('正在更新 maimai 数据...')
        await client.songs()
        return 'maimai数据更新完成'
      } catch (e: any) {
        return `数据更新失败: ${e.message}`
      }
    })

  // 绑定
  ctx.command('maimai.bind <source:string> [credentials:text]', '绑定查分数据源')
    .usage('绑定你的查分数据源和凭证。支持的数据源：\n• diving_fish —— 水鱼查分器（输入用户名）\n• lxns —— 落雪查分器（输入API Token）\n• wechat —— 微信公众号（输入Cookie）\n绑定后即可使用 b50、minfo 等需要成绩数据的命令。')
    .example('maimai.bind diving_fish player123')
    .example('maimai.bind lxns eyJhbGciOi...')
    .action(async ({ session }, source, credentials) => {
      if (!session || !session.userId) return '无法获取会话用户信息，只能在正常聊天环境绑定。'
      const allowedSources = ['diving_fish', 'lxns', 'wechat']
      if (!allowedSources.includes(source)) {
        return '数据源不合法，仅支持绑定如下数据源之一: diving_fish, lxns, wechat。'
      }
      const bindId = `${session.platform}:${session.userId}`
      await ctx.database.upsert('maimaidx_bind', [
        { id: bindId, source: source as any, credentials: credentials || '' }
      ])
      return `[Maimaidx Binds]\n已成功绑定数据源偏好首选为: ${source}。` + (credentials ? '\n成功保存了您的隐私认证凭证。' : '')
    })

  // ========== 新增命令 ==========

  // 今日运势
  ctx.command('maimai.today', '查看今日 maimai 运势与推荐曲目')
    .alias('今日mai', '今日舞萌', '今日运势')
    .usage('根据你的QQ号生成每日固定的运势（宜/忌）和推荐歌曲。同一天内结果不变。')
    .example('今日mai')
    .action(async ({ session }) => {
      if (!session) return
      try {
        const songs = await client.songs()
        const allSongs = await songs.get_all()
        if (!allSongs || allSongs.length === 0) return '歌曲数据未加载，请稍后再试。'

        const uid = Number(session.userId) || 0
        const seed = qqhash(uid)
        let hv = seed
        const rp = seed % 100

        const wmValues: number[] = []
        for (let i = 0; i < 11; i++) {
          wmValues.push(hv & 3)
          hv >>= 2
        }

        let msg = `今日人品值：${rp}\n`
        for (let i = 0; i < 11; i++) {
          if (wmValues[i] === 3) msg += `宜 ${wm_list[i]}\n`
          else if (wmValues[i] === 0) msg += `忌 ${wm_list[i]}\n`
        }

        const music = allSongs[seed % allSongs.length]
        const ds = (music.difficulties.dx.length > 0 ? music.difficulties.dx : music.difficulties.standard)
          .map(d => d.level_value).join('/')

        msg += `${config.botName} 提醒您：打机时不要大力拍打或滑动哦\n今日推荐歌曲：\nID.${music.id} - ${music.title}\n${ds}`

        // 获取封面 buffer 用于附带发送
        const coverDataUri = renderer.getCoverUrl(music.id)
        let coverBuffer: Buffer | undefined
        if (coverDataUri.startsWith('data:image/')) {
          const b64 = coverDataUri.split('base64,')[1]
          coverBuffer = Buffer.from(b64, 'base64')
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '查询 B50', command: '/b50' },
          { text: '随机抽歌', command: '/随歌' },
          { text: '查歌', command: '/查歌 ' }
        ], coverBuffer)
      } catch (e: any) {
        return `获取今日运势失败: ${e.message}`
      }
    })

  // 随机歌曲（带条件）
  ctx.command('maimai.randomsong <condition:text>', '按条件随机抽取一首歌曲')
    .alias('来个', '随个', '给个')
    .usage('按类型(dx/sd)、难度颜色(绿黄红紫白)、等级筛选后随机抽取一首。\n格式：来个 [dx|sd] [绿黄红紫白] <等级>')
    .example('来个 14+ —— 随机一首14+')
    .example('来个 dx紫14+ —— 随机一首DX版本紫谱14+')
    .example('来个 红13 —— 随机一首红谱13级')
    .action(async ({ session }, condition) => {
      if (!session || !condition) return
      try {
        // 解析条件：来个[dx|sd][绿黄红紫白][等级]
        const match = condition.match(/^(dx|sd|标准)?\s*([绿黄红紫白])?\s*([0-9]+\+?)$/)
        if (!match) return '格式错误，示例：来个dx红14+、来个紫13'

        const songs = await client.songs()
        let allSongs = await songs.get_all()
        if (!allSongs || allSongs.length === 0) return '歌曲数据未加载。'

        const typeFilter = match[1]
        const diffChar = match[2]
        const level = match[3]

        // 按类型过滤
        if (typeFilter === 'dx') {
          allSongs = allSongs.filter(s => s.difficulties.dx.length > 0)
        } else if (typeFilter === 'sd' || typeFilter === '标准') {
          allSongs = allSongs.filter(s => s.difficulties.standard.length > 0 && s.difficulties.dx.length === 0)
        }

        // 按等级和难度过滤
        const diffIndex = diffChar ? '绿黄红紫白'.indexOf(diffChar) : -1
        const filtered: any[] = []

        for (const song of allSongs) {
          const diffs = song.difficulties.dx.length > 0 ? song.difficulties.dx : song.difficulties.standard
          for (let i = 0; i < diffs.length; i++) {
            if (diffIndex >= 0 && i !== diffIndex) continue
            if (diffs[i].level === level) {
              filtered.push(song)
              break
            }
          }
        }

        if (filtered.length === 0) return '没有这样的乐曲哦。'

        const randomSong = filtered[Math.floor(Math.random() * filtered.length)]
        const imageNode = await renderer.renderSongInfo(randomSong)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '再来一首', command: `/来个 ${condition}` },
          { text: '查询 B50', command: '/b50' },
          { text: '查歌', command: '/查歌 ' }
        ])
      } catch (e: any) {
        return `随机歌曲失败: ${e.message}`
      }
    })

  // 查看排名/排行
  ctx.command('maimai.ranking [page:number]', '查看全服 Rating 排行榜')
    .alias('查看排名', '查看排行')
    .usage('查看水鱼查分器全服Rating排行榜，每页50人。可指定页码翻页。')
    .example('查看排名 —— 查看第1页')
    .example('查看排名 3 —— 查看第3页')
    .action(async ({ session }, page) => {
      if (!session) return
      try {
        const rankData = await fetcher.getRatingRanking()
        if (!rankData || rankData.length === 0) return '获取排行榜数据失败。'

        const pageNum = Math.max(1, page || 1)
        const pageSize = 50
        const start = (pageNum - 1) * pageSize
        const end = Math.min(start + pageSize, rankData.length)
        const totalPages = Math.ceil(rankData.length / pageSize)

        if (start >= rankData.length) return `没有第 ${pageNum} 页的数据。`

        let msg = `maimai DX Rating 排行榜 (第 ${pageNum}/${totalPages} 页)\n${'='.repeat(40)}\n`
        for (let i = start; i < end; i++) {
          const r = rankData[i]
          msg += `${i + 1}. ${r.username} - ${r.ra}\n`
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          ...(pageNum > 1 ? [{ text: '上一页', command: `/查看排名 ${pageNum - 1}` }] : []),
          ...(pageNum < totalPages ? [{ text: '下一页', command: `/查看排名 ${pageNum + 1}` }] : []),
          { text: '我的排名', command: '/我的排名' }
        ])
      } catch (e: any) {
        return `获取排行榜失败: ${e.message}`
      }
    })

  // 我的排名
  ctx.command('maimai.myranking', '查看自己在全服 Rating 排行中的位置')
    .alias('我的排名')
    .usage('查询你在水鱼查分器全服Rating排行榜中的排名和分数。需要先绑定数据源。')
    .example('我的排名')
    .action(async ({ session }) => {
      if (!session) return
      try {
        const { player } = await fetcher.getBests(session)
        const bound = await fetcher.getBoundPlayer(session)
        const rankData = await fetcher.getRatingRanking()

        const candidates = new Set<string>()
        // 原插件按“查分器用户名”匹配排行榜，优先使用绑定时填写的用户名
        if (bound?.source === 'diving_fish' && bound.credentials) {
          candidates.add(bound.credentials.trim().toLowerCase())
        }
        for (const key of ['username', 'nickname', 'name'] as const) {
          const v = (player as any)?.[key]
          if (typeof v === 'string' && v.trim()) candidates.add(v.trim().toLowerCase())
        }

        for (let i = 0; i < rankData.length; i++) {
          const rankName = String(rankData[i].username || '').trim().toLowerCase()
          if (candidates.has(rankName)) {
            return `您的 Rating 为「${rankData[i].ra}」，排名第「${i + 1}」名`
          }
        }
        return `未在排行榜中找到您的数据。\n已尝试匹配：${[...candidates].join(' / ') || '（无可用名称）'}\n请确认水鱼用户名是否与绑定一致。`
      } catch (e: any) {
        return `查询排名失败: ${e.message}`
      }
    })
}
