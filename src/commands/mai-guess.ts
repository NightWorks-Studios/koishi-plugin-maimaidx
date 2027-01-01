import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { getVersionName } from '../data/constants'
import { getPrimaryDifficulties } from '../utils/song-lookup'

interface GuessSession {
  song: Song
  startTime: number
  hints: number
  coverRevealed: boolean
}

const guessSessions = new Map<string, GuessSession>()
const guessEnabled = new Map<string, boolean>()
const guessLastEnd = new Map<string, number>()

export function applyGuessCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer) {
  // 猜歌开关
  ctx.command('maimai.guessSwitch <action:string>', '开启或关闭本群猜歌功能（管理员）', { authority: 2 })
    .alias('猜歌开关')
    .usage('群管理员命令（权限等级2）。控制本群是否允许使用猜歌/猜曲绘功能。')
    .example('猜歌开关 开启')
    .example('猜歌开关 关闭')
    .action(async ({ session }, action) => {
      if (!session || !session.guildId) return '此命令仅在群聊中可用'
      const key = `${session.platform}:${session.guildId}`

      if (action === '开启' || action === 'on') {
        guessEnabled.set(key, true)
        await ctx.database.upsert('maimaidx_guess_switch', [{ groupId: key, enabled: true }])
        return '本群猜歌功能已开启'
      } else if (action === '关闭' || action === 'off') {
        guessEnabled.set(key, false)
        await ctx.database.upsert('maimaidx_guess_switch', [{ groupId: key, enabled: false }])
        return '本群猜歌功能已关闭'
      }
      return '请输入：猜歌开关 开启/关闭'
    })

  // 猜歌
  ctx.command('maimai.guess', '开始猜歌游戏（根据信息猜曲名）')
    .alias('猜歌')
    .usage('随机抽取一首歌曲，给出类型/等级/BPM等初始信息。\n直接发送歌曲名称或别名作答，发送「提示」获取更多线索（曲师→分类→版本→曲绘），发送「不猜了」放弃。')
    .example('猜歌')
    .action(async ({ session }) => {
      if (!session || !session.guildId) return '此命令仅在群聊中可用'
      const key = `${session.platform}:${session.guildId}`

      if (!guessEnabled.has(key)) {
        const dbResult = await ctx.database.get('maimaidx_guess_switch', key)
        guessEnabled.set(key, dbResult?.[0]?.enabled ?? true)
      }
      if (!guessEnabled.get(key)) return '本群猜歌功能已关闭，请管理员使用「猜歌开关 开启」开启'
      if (guessSessions.has(key)) return '当前已有猜歌进行中，请先回答或使用「不猜了」放弃'
      const lastEnd = guessLastEnd.get(key) || 0
      const remainCd = Math.ceil((lastEnd + config.guessCooldown * 1000 - Date.now()) / 1000)
      if (config.guessCooldown > 0 && remainCd > 0) return `猜歌冷却中，请等待 ${remainCd} 秒后再试。`

      try {
        const songs = await client.songs()
        const allSongs = await songs.get_all()
        if (!allSongs || allSongs.length === 0) return '歌曲数据未加载'

        const song = allSongs[Math.floor(Math.random() * allSongs.length)]
        guessSessions.set(key, { song, startTime: Date.now(), hints: 0, coverRevealed: false })

        const { label: type, list: difficulties } = getPrimaryDifficulties(song)
        const levels = difficulties.map(d => d.level).join('/')

        const hint = [
          '猜歌开始！请根据以下信息猜出歌曲名称：',
          `类型：${type}`,
          `等级：${levels}`,
          `BPM：${song.bpm}`,
          '',
          `发送歌曲名称或别名作答，发送「提示」获取更多线索，发送「不猜了」放弃`
        ].join('\n')

        return await sendMaimaiOutput(ctx, session, config, hint, [
          { text: '提示', command: '/猜歌提示' },
          { text: '不猜了', command: '/不猜了' }
        ])
      } catch (e: unknown) {
        return `猜歌启动失败：${formatMaimaiError(e)}`
      }
    })

  // 猜歌提示
  ctx.command('maimai.guessHint', '获取当前猜歌的额外提示')
    .alias('猜歌提示', '提示')
    .usage('在猜歌进行中使用，依次揭示：曲师→分类→版本→曲绘。每次调用揭示下一级提示。')
    .action(async ({ session }) => {
      if (!session || !session.guildId) return
      const key = `${session.platform}:${session.guildId}`
      const gs = guessSessions.get(key)
      if (!gs) return '当前没有进行中的猜歌'

      gs.hints++
      const song = gs.song

      if (gs.hints === 1) {
        return await sendMaimaiOutput(ctx, session, config, `提示1 - 曲师：${song.artist}`, [
          { text: '再提示', command: '/猜歌提示' },
          { text: '不猜了', command: '/不猜了' }
        ])
      } else if (gs.hints === 2) {
        return await sendMaimaiOutput(ctx, session, config, `提示2 - 分类：${song.genre}`, [
          { text: '再提示', command: '/猜歌提示' },
          { text: '不猜了', command: '/不猜了' }
        ])
      } else if (gs.hints === 3) {
        const versionLabel = getVersionName(song.version) || String(song.version)
        return await sendMaimaiOutput(ctx, session, config, `提示3 - 版本：${versionLabel}`, [
          { text: '最终提示', command: '/猜歌提示' },
          { text: '不猜了', command: '/不猜了' }
        ])
      } else {
        gs.coverRevealed = true
        const coverDataUri = renderer.getCoverUrl(song.id)
        let coverBuffer: Buffer | undefined
        if (coverDataUri.startsWith('data:image/')) {
          const b64 = coverDataUri.split('base64,')[1]
          coverBuffer = Buffer.from(b64, 'base64')
        }
        return await sendMaimaiOutput(ctx, session, config, '最终提示 - 曲绘已揭示，再猜不出来就放弃吧！', [
          { text: '不猜了', command: '/不猜了' }
        ], coverBuffer)
      }
    })

  // 放弃猜歌
  ctx.command('maimai.guessGiveup', '放弃当前猜歌并揭晓答案')
    .alias('不猜了', '猜歌放弃')
    .usage('放弃当前进行中的猜歌游戏，公布正确答案。')
    .action(async ({ session }) => {
      if (!session || !session.guildId) return
      const key = `${session.platform}:${session.guildId}`
      const gs = guessSessions.get(key)
      if (!gs) return '当前没有进行中的猜歌'

      const song = gs.song
      guessSessions.delete(key); guessLastEnd.set(key, Date.now())
      const imageNode = await renderer.renderSongInfo(song)
      return await sendMaimaiOutput(ctx, session, config, imageNode, [
        [
          { text: '📝 单曲成绩', command: `/minfo ${song.id}` },
          { text: '🏷️ 查别名', command: `/查看别名 ${song.id}` }
        ],
        [
          { text: '🎵 再来猜歌', command: '/猜歌' },
          { text: '🖼️ 猜曲绘', command: '/猜曲绘' }
        ]
      ])
    })

  // 猜曲绘
  ctx.command('maimai.guessCover', '开始猜曲绘游戏（根据裁剪封面猜曲名）')
    .alias('猜曲绘')
    .usage('随机抽取一首歌曲，显示其封面的随机裁剪区域。直接发送歌曲名称或别名作答，发送「提示」获取线索，发送「不猜了」放弃。')
    .example('猜曲绘')
    .action(async ({ session }) => {
      if (!session || !session.guildId) return '此命令仅在群聊中可用'
      const key = `${session.platform}:${session.guildId}`

      if (!guessEnabled.has(key)) {
        const dbResult = await ctx.database.get('maimaidx_guess_switch', key)
        guessEnabled.set(key, dbResult?.[0]?.enabled ?? true)
      }
      if (!guessEnabled.get(key)) return '本群猜歌功能已关闭'
      if (guessSessions.has(key)) return '当前已有猜歌进行中'
      const lastEnd = guessLastEnd.get(key) || 0
      const remainCd = Math.ceil((lastEnd + config.guessCooldown * 1000 - Date.now()) / 1000)
      if (config.guessCooldown > 0 && remainCd > 0) return `猜歌冷却中，请等待 ${remainCd} 秒后再试。`

      try {
        const songs = await client.songs()
        const allSongs = await songs.get_all()
        if (!allSongs || allSongs.length === 0) return '歌曲数据未加载'

        const song = allSongs[Math.floor(Math.random() * allSongs.length)]
        guessSessions.set(key, { song, startTime: Date.now(), hints: 0, coverRevealed: true })

        const croppedImage = await renderer.renderCroppedCover(song.id)

        return await sendMaimaiOutput(ctx, session, config, croppedImage, [
          { text: '提示', command: '/猜歌提示' },
          { text: '不猜了', command: '/不猜了' }
        ])
      } catch (e: unknown) {
        return `猜曲绘启动失败：${formatMaimaiError(e)}`
      }
    })

  // 监听群消息，判断猜歌答案（支持曲名与别名作答）
  ctx.middleware(async (session, next) => {
    if (!session.guildId) return next()
    const key = `${session.platform}:${session.guildId}`
    const gs = guessSessions.get(key)
    if (!gs) return next()

    if (Date.now() - gs.startTime > config.guessTimeout * 1000) {
      const song = gs.song
      guessSessions.delete(key); guessLastEnd.set(key, Date.now())
      const imageNode = await renderer.renderSongInfo(song)
      await sendMaimaiOutput(ctx, session, config, imageNode, [
        [
          { text: '📝 单曲成绩', command: `/minfo ${song.id}` },
          { text: '🏷️ 查别名', command: `/查看别名 ${song.id}` }
        ],
        [
          { text: '🎵 再来猜歌', command: '/猜歌' },
          { text: '🖼️ 猜曲绘', command: '/猜曲绘' }
        ]
      ])
      return next()
    }

    const content = session.content?.trim()
    if (!content) return next()

    const lower = content.toLowerCase()
    const isTitleMatch = lower === gs.song.title.toLowerCase()
    const isAliasMatch = Array.isArray(gs.song.aliases) && gs.song.aliases.some(a => a.toLowerCase() === lower)

    if (isTitleMatch || isAliasMatch) {
      const song = gs.song
      const elapsed = ((Date.now() - gs.startTime) / 1000).toFixed(1)
      guessSessions.delete(key); guessLastEnd.set(key, Date.now())
      await session.send(`恭喜回答正确！用时 ${elapsed} 秒，使用了 ${gs.hints} 次提示`)
      const imageNode = await renderer.renderSongInfo(song)
      await sendMaimaiOutput(ctx, session, config, imageNode, [
        [
          { text: '📝 单曲成绩', command: `/minfo ${song.id}` },
          { text: '🏷️ 查别名', command: `/查看别名 ${song.id}` }
        ],
        [
          { text: '🎵 再来猜歌', command: '/猜歌' },
          { text: '🖼️ 猜曲绘', command: '/猜曲绘' }
        ]
      ])
      return
    }

    return next()
  })
}
