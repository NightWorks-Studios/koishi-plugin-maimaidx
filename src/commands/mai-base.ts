import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, PlayerIdentifier, UNSET } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher, formatMaimaiError } from '../fetcher'
import { qqhash } from '../utils/hash'
import { wm_list } from '../data/constants'
import { sendMaimaiOutput, qqInlineLink } from '../utils/qq'
import { getPrimaryDifficulties, getChartGroups } from '../utils/song-lookup'

export function applyBaseCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 帮助指令
  ctx.command('maimaidx', 'maimai DX 查分/查歌/猜歌等功能合集')
    .example('maimaidx —— 查看帮助图片')
    .alias('帮助maimaidx', '帮助maimaiDX')
    .usage('显示 maimai DX 插件的功能帮助图。子命令包括：b50、查歌、猜歌、定数表等。')
    .action(async () => {
      return await renderer.renderHelp()
    })

  // 项目地址
  ctx.command('maimaidx.repo', '显示项目地址')
    .alias('项目地址maimaidx', '项目地址maimaiDX')
    .action(() => {
      return '项目地址：https://github.com/NightWorks-Studios/koishi-plugin-maimaidx\n底层 SDK：https://github.com/NightWorks-Studios/maimai.js (v2.1)\n参考实现：https://github.com/ZhiheZier/astrbot_plugin_maimaidx'
    })

  // 更新数据
  ctx.command('maimaidx.update', '手动刷新 maimai 歌曲/定数数据缓存', { authority: 3 })
    .alias('更新maimai数据')
    .usage('管理员命令（权限等级3）。强制从数据源重新拉取歌曲列表和定数数据。')
    .action(async ({ session }) => {
      try {
        if (session) await session.send('正在更新 maimai 数据...')
        const cache = (client as any)._cache
        if (cache && typeof cache.clear_namespace === 'function') {
          await cache.clear_namespace('songs')
          await cache.clear_namespace('tracks')
          await cache.clear_namespace('aliases')
        }
        await client.songs(UNSET, UNSET, fetcher.df)
        return 'maimai 数据更新完成'
      } catch (e: unknown) {
        return `数据更新失败：${formatMaimaiError(e)}`
      }
    })

  // 通用绑定
  ctx.command('maimai.bind <source:string> [credentials:text]', '绑定查分数据源')
    .usage('绑定你的查分数据源和凭证。支持的数据源：\n• diving_fish —— 水鱼查分器（输入用户名；或使用「绑定水鱼」进行 OAuth 2.0 授权）\n• lxns —— 落雪查分器（输入个人 API Token 或 10 位以上好友码；或使用「绑定落雪」进行 OAuth 2.0 授权）\n• wechat —— 微信公众号（输入 Cookie）\n绑定后即可使用 b50、minfo 等需要成绩数据的命令。')
    .example('maimai.bind diving_fish player123')
    .example('maimai.bind lxns 123456789012345')
    .action(async ({ session }, source, credentials) => {
      if (!session || !session.userId) return '无法获取会话用户信息，只能在正常聊天环境绑定。'
      const allowedSources = ['diving_fish', 'lxns', 'wechat']
      if (!allowedSources.includes(source)) {
        return '数据源不合法，仅支持绑定如下数据源之一：diving_fish、lxns、wechat。'
      }
      const bindId = `${session.platform}:${session.userId}`
      const cred = credentials?.trim() || ''
      const authType =
        source === 'wechat'
          ? 'cookie'
          : source === 'lxns' && cred && !/^\d{10,}$/.test(cred)
            ? 'user_token'
            : undefined

      await ctx.database.upsert('maimaidx_bind', [{
        id: bindId,
        source: source as 'diving_fish' | 'lxns' | 'wechat',
        credentials: cred,
        accessToken: '',
        refreshToken: '',
        tokenExpiresAt: 0,
        authType,
        dfSubject: '',
      }])
      return `[Maimaidx Binds]\n已成功绑定首选数据源为：${source}。` + (cred ? '\n已保存您提供的账号/凭证。' : '')
    })

  // 解除绑定
  ctx.command('maimai.unbind', '解除当前查分数据源绑定')
    .alias('解绑', '解除绑定')
    .action(async ({ session }) => {
      if (!session || !session.userId) return '无法获取会话用户信息。'
      const bindId = `${session.platform}:${session.userId}`
      await ctx.database.remove('maimaidx_bind', [bindId])
      return '已解除您的 maimai 查分数据源绑定，将回退使用默认配置。'
    })

  // 水鱼 OAuth 2.0 绑定（支持设备码授权、直接用户名绑定或 import_token）
  ctx.command('maimai.dfbind [arg:text]', '绑定水鱼查分器（支持 OAuth 2.0 设备码授权或用户名）')
    .alias('绑定水鱼', '水鱼授权')
    .usage('不带参数：若管理员已配置水鱼 OAuth 2.0，将发起设备码授权流程；\n带参数：直接绑定水鱼用户名（如需绑定个人导入 Token，请使用「绑定水鱼 token:<导入Token>」）。')
    .example('绑定水鱼 —— 发起水鱼 OAuth 2.0 授权')
    .example('绑定水鱼 player123 —— 绑定水鱼用户名')
    .action(async ({ session }, arg) => {
      if (!session || !session.userId) return '无法获取会话用户信息，只能在正常聊天环境绑定。'
      const bindId = `${session.platform}:${session.userId}`
      const trimmed = arg?.trim()

      // 带参数：用户名或 import_token
      if (trimmed) {
        if (trimmed.toLowerCase().startsWith('token:')) {
          const importToken = trimmed.slice(6).trim()
          if (!importToken) return '请提供有效的水鱼导入 Token。'
          let validatedUser = ''
          try {
            const check = await fetcher.df.validate_token(
              new PlayerIdentifier({ credentials: importToken }),
              client
            )
            validatedUser = check?.username || ''
          } catch (e: unknown) {
            return `水鱼导入 Token 校验失败：${formatMaimaiError(e)}`
          }
          await ctx.database.upsert('maimaidx_bind', [{
            id: bindId,
            source: 'diving_fish',
            credentials: importToken,
            authType: 'import_token',
            accessToken: '',
            refreshToken: '',
            tokenExpiresAt: 0,
            dfSubject: '',
          }])
          return validatedUser
            ? `已成功绑定水鱼导入 Token（对应账号：${validatedUser}）。`
            : '已成功绑定水鱼导入 Token（import_token 模式）。'
        }
        await ctx.database.upsert('maimaidx_bind', [{
          id: bindId,
          source: 'diving_fish',
          credentials: trimmed,
          authType: undefined,
          accessToken: '',
          refreshToken: '',
          tokenExpiresAt: 0,
          dfSubject: '',
        }])
        return `已成功绑定水鱼用户名：${trimmed}。`
      }

      // 不带参数：走水鱼 OAuth 2.0 设备码授权
      if (!config.dfClientId?.trim()) {
        return '管理员尚未配置水鱼 OAuth Client ID，请使用「绑定水鱼 <水鱼用户名>」进行绑定。'
      }

      try {
        const device = await fetcher.startDivingFishDeviceAuth(bindId)
        const authLink = device.verification_uri_complete || device.verification_uri
        await session.send(
          `请在浏览器打开以下链接完成水鱼 OAuth 2.0 授权：\n${authLink}\n授权码：${device.user_code}\n（有效期约 ${Math.floor(device.expires_in / 60)} 分钟，授权完成后将自动保存）`
        )
        const token = await fetcher.pollDivingFishDeviceToken(device.device_code, device.interval, device.expires_in)
        const expiresAt = token.expires_in ? Date.now() + token.expires_in * 1000 : 0
        let resolvedUsername = ''
        try {
          const profile: any = await client.players(
            new PlayerIdentifier({ access_token: token.access_token, auth_type: 'oauth' }),
            fetcher.df
          )
          const candidateName = typeof profile?.name === 'string' && profile.name.trim()
            ? profile.name
            : profile?.username
          if (typeof candidateName === 'string') resolvedUsername = candidateName.trim()
        } catch {
          // OAuth 资料拉取失败不阻塞绑定流程
        }
        await ctx.database.upsert('maimaidx_bind', [{
          id: bindId,
          source: 'diving_fish',
          credentials: resolvedUsername,
          accessToken: token.access_token,
          refreshToken: token.refresh_token || '',
          tokenExpiresAt: expiresAt,
          authType: 'oauth',
          dfSubject: config.dfClientSecret?.trim() ? fetcher.buildDivingFishRefSubject(bindId) : '',
        }])
        return '水鱼 OAuth 2.0 授权绑定成功！现在可以直接使用 b50、minfo、完成表、牌子进度等指令。'
      } catch (e: unknown) {
        return `水鱼 OAuth 2.0 绑定失败：${formatMaimaiError(e)}`
      }
    })

  // 落雪 OAuth 2.0 / 个人 Token / 好友码绑定
  ctx.command('maimai.lxbind [arg:text]', '绑定落雪查分器（支持 OAuth 2.0、个人 Token 或好友码）')
    .alias('绑定落雪', '落雪授权')
    .usage('不带参数：若管理员已配置落雪 OAuth 2.0，返回授权链接；\n带参数：\n• code:<授权码> —— 用 OAuth 回调授权码换取 Token\n• 10位以上纯数字 —— 绑定好友码\n• 其余字符串 —— 绑定落雪个人 API Token (X-User-Token)')
    .example('绑定落雪 —— 获取落雪 OAuth 授权链接')
    .example('绑定落雪 code:abc123 —— 提交授权码完成绑定')
    .example('绑定落雪 123456789012345 —— 绑定好友码')
    .action(async ({ session }, arg) => {
      if (!session || !session.userId) return '无法获取会话用户信息，只能在正常聊天环境绑定。'
      const bindId = `${session.platform}:${session.userId}`
      const trimmed = arg?.trim()

      if (!trimmed) {
        const url = fetcher.getLxnsAuthorizeUrl(bindId)
        if (!url) {
          return '管理员尚未配置落雪 OAuth 2.0 参数，请使用「绑定落雪 <好友码或个人Token>」进行绑定。'
        }
        return `请打开以下链接完成落雪 OAuth 2.0 授权：\n${url}\n授权后复制回调中的 code，发送「绑定落雪 code:<授权码>」完成绑定。`
      }

      if (trimmed.toLowerCase().startsWith('code:')) {
        const code = trimmed.slice(5).trim()
        if (!code) return '请提供有效的 OAuth 授权码。'
        try {
          const token = await fetcher.exchangeLxnsOAuthCode(code)
          const expiresAt = token.expires_in ? Date.now() + token.expires_in * 1000 : 0
          await ctx.database.upsert('maimaidx_bind', [{
            id: bindId,
            source: 'lxns',
            credentials: '',
            accessToken: token.access_token,
            refreshToken: token.refresh_token || '',
            tokenExpiresAt: expiresAt,
            authType: 'oauth',
            dfSubject: '',
          }])
          return '落雪 OAuth 2.0 授权绑定成功！'
        } catch (e: unknown) {
          return `落雪 OAuth 2.0 换取 Token 失败：${formatMaimaiError(e)}`
        }
      }

      const isFriendCode = /^\d{10,}$/.test(trimmed)
      await ctx.database.upsert('maimaidx_bind', [{
        id: bindId,
        source: 'lxns',
        credentials: trimmed,
        accessToken: '',
        refreshToken: '',
        tokenExpiresAt: 0,
        authType: isFriendCode ? undefined : 'user_token',
        dfSubject: '',
      }])
      return isFriendCode
        ? `已成功绑定落雪好友码：${trimmed}。`
        : '已成功绑定落雪个人 API Token。'
    })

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

        const goodList: string[] = []
        const badList: string[] = []
        for (let i = 0; i < 11; i++) {
          if (wmValues[i] === 3) goodList.push(wm_list[i])
          else if (wmValues[i] === 0) badList.push(wm_list[i])
        }

        const music = allSongs[seed % allSongs.length]
        const { list: primaryDiffs } = getPrimaryDifficulties(music)
        const ds = primaryDiffs.map(d => d.level_value).join('/')

        const headLines = [
          `今日人品值：${rp}`,
          ...(goodList.length > 0 ? [`宜：${goodList.join('、')}`] : []),
          ...(badList.length > 0 ? [`忌：${badList.join('、')}`] : []),
          `${config.botName} 提醒您：打机时不要大力拍打或滑动哦`,
          '',
          '今日推荐歌曲：',
        ]
        const textMsg = [...headLines, `ID.${music.id} - ${music.title}`, ds].join('\n')
        const mdMsg = [
          ...headLines,
          qqInlineLink(`ID.${music.id} - ${music.title}`, `/id ${music.id}`),
          ds,
        ].join('\n')

        const coverDataUri = renderer.getCoverUrl(music.id)
        let coverBuffer: Buffer | undefined
        if (coverDataUri.startsWith('data:image/')) {
          const b64 = coverDataUri.split('base64,')[1]
          coverBuffer = Buffer.from(b64, 'base64')
        }

        return await sendMaimaiOutput(ctx, session, config, { text: textMsg, markdown: mdMsg }, [
          { text: '推荐曲详情', command: `/id ${music.id}` },
          { text: '单曲成绩', command: `/minfo ${music.id}` },
          { text: '查B50', command: '/b50' },
          { text: '随机抽歌', command: '/随歌' }
        ], coverBuffer)
      } catch (e: unknown) {
        return `获取今日运势失败：${formatMaimaiError(e)}`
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
        const match = condition.trim().match(/^(dx|sd|标准)?\s*([绿黄红紫白])?\s*([0-9]+\+?)$/i)
        if (!match) return '格式错误，示例：来个dx红14+、来个紫13'

        const songs = await client.songs()
        const allSongs = await songs.get_all()
        if (!allSongs || allSongs.length === 0) return '歌曲数据未加载。'

        const typeFilter = match[1]?.toLowerCase()
        const diffChar = match[2]
        const level = match[3]
        const diffIndex = diffChar ? '绿黄红紫白'.indexOf(diffChar) : -1
        const filtered: typeof allSongs = []

        for (const song of allSongs) {
          const groups = getChartGroups(song).filter(g => {
            if (typeFilter === 'dx') return g.label === 'DX'
            if (typeFilter === 'sd' || typeFilter === '标准') return g.label === 'SD'
            return true
          })
          let matched = false
          for (const g of groups) {
            for (let i = 0; i < g.list.length; i++) {
              if (diffIndex >= 0 && i !== diffIndex) continue
              if (g.list[i].level === level) {
                matched = true
                break
              }
            }
            if (matched) break
          }
          if (matched) filtered.push(song)
        }

        if (filtered.length === 0) return '没有这样的乐曲哦。'

        const randomSong = filtered[Math.floor(Math.random() * filtered.length)]
        const imageNode = await renderer.renderSongInfo(randomSong)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '再来一首', command: `/来个 ${condition}` },
          { text: '单曲成绩', command: `/minfo ${randomSong.id}` },
          { text: '谱面统计', command: `/ginfo ${randomSong.id}` },
          { text: '查别名', command: `/查看别名 ${randomSong.id}` }
        ])
      } catch (e: unknown) {
        return `随机歌曲失败：${formatMaimaiError(e)}`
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

        const bound = await fetcher.getBoundPlayer(session)
        const highlightUsername = bound?.source === 'diving_fish' && bound.authType !== 'import_token' ? bound.credentials : undefined
        const imageNode = await renderer.renderRanking({
          entries: rankData.slice(start, end),
          page: pageNum,
          totalPages,
          startRank: start + 1,
          totalPlayers: rankData.length,
          highlightUsername,
        })

        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          ...(pageNum > 1 ? [{ text: '上一页', command: `/查看排名 ${pageNum - 1}` }] : []),
          ...(pageNum < totalPages ? [{ text: '下一页', command: `/查看排名 ${pageNum + 1}` }] : []),
          { text: '我的排名', command: '/我的排名' },
          { text: '查B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `获取排行榜失败：${formatMaimaiError(e)}`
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
        if (bound?.source === 'diving_fish' && bound.credentials && bound.authType !== 'import_token') {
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
      } catch (e: unknown) {
        return `查询排名失败：${formatMaimaiError(e)}`
      }
    })
}
