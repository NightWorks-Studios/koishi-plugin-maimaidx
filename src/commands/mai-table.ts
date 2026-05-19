import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { diffs, computeRa } from '../data/constants'

export function applyTableCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 定数表
  ctx.command('maimai.table <level:string>', '查看指定等级的全曲定数表（图片）')
    .alias('定数表')
    .usage('生成指定等级所有谱面的定数一览图，按定数从高到低排列。')
    .example('定数表 14+')
    .example('定数表 13')
    .action(async ({ session }, level) => {
      if (!session || !level) return '请输入等级，例如：定数表 14+'
      try {
        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()

        // 收集该等级的所有谱面
        const entries: { song: Song, diffIndex: number, ds: number, type: string }[] = []
        for (const song of allSongs) {
          for (const [type, dList] of [['SD', song.difficulties.standard], ['DX', song.difficulties.dx]] as const) {
            for (let i = 0; i < dList.length; i++) {
              if (dList[i].level === level) {
                entries.push({ song, diffIndex: i, ds: dList[i].level_value, type })
              }
            }
          }
        }

        if (entries.length === 0) return `没有找到等级为 ${level} 的谱面。`

        entries.sort((a, b) => b.ds - a.ds || a.song.id - b.song.id)

        const imageNode = await renderer.renderTable(entries, level)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '完成表', command: `/完成表 ${level}` },
          { text: '查询 B50', command: '/b50' }
        ])
      } catch (e: any) {
        return `生成定数表失败: ${e.message}`
      }
    })

  // 完成表
  ctx.command('maimai.progress <level:string>', '查看指定等级的个人完成进度表（图片）')
    .alias('完成表')
    .usage('生成指定等级所有谱面的个人完成情况图，标注已达成的成绩。需要先绑定数据源。')
    .example('完成表 14+')
    .example('完成表 13')
    .action(async ({ session }, level) => {
      if (!session || !level) return '请输入等级，例如：完成表 14+'
      try {
        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const scores = await fetcher.getScores(session)

        const entries: { song: Song, diffIndex: number, ds: number, type: string, score?: any }[] = []
        for (const song of allSongs) {
          for (const [type, dList] of [['SD', song.difficulties.standard], ['DX', song.difficulties.dx]] as const) {
            for (let i = 0; i < dList.length; i++) {
              if (dList[i].level === level) {
                // 查找该谱面的成绩
                const songScores: any[] = scores.by_song(song.id, undefined, i) as any
                const score = songScores?.[0]
                entries.push({ song, diffIndex: i, ds: dList[i].level_value, type, score })
              }
            }
          }
        }

        if (entries.length === 0) return `没有找到等级为 ${level} 的谱面。`

        entries.sort((a, b) => b.ds - a.ds || a.song.id - b.song.id)

        const imageNode = await renderer.renderProgressTable(entries, level)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '定数表', command: `/定数表 ${level}` },
          { text: '查询 B50', command: '/b50' }
        ])
      } catch (e: any) {
        return `生成完成表失败: ${e.message}`
      }
    })

  // 牌子进度
  ctx.command('maimai.plate <plate:text>', '查询牌子（称号）完成进度')
    .alias('牌子进度')
    .usage('查询指定牌子的完成情况，显示已完成/总数以及未完成的曲目列表。\n牌子名称示例：极将、舞舞将、神将、霸者等。')
    .example('牌子进度 极将')
    .example('牌子进度 舞舞将')
    .action(async ({ session }, plate) => {
      if (!session || !plate) return '请输入牌子名称，例如：牌子进度 极将'
      try {
        // 解析牌子名称
        const plateStr = plate.trim()
        const plateData = await fetcher.getPlates(session, plateStr)

        if (!plateData) return '查询牌子进度失败，请检查牌子名称是否正确。'

        const remained = await plateData.get_remained()
        const cleared = await plateData.get_cleared()
        const all = await plateData.get_all()

        const clearCount = cleared?.length || 0
        const totalCount = all?.length || 0
        const remainCount = remained?.length || 0

        let msg = `「${plateStr}」牌子进度：${clearCount}/${totalCount}\n`
        if (remainCount > 0) {
          msg += `\n剩余 ${remainCount} 首未完成：\n`
          const showRemained = remained.slice(0, 30)
          for (const item of showRemained) {
            if (item.song) {
              msg += `${item.song.id}. ${item.song.title}\n`
            }
          }
          if (remainCount > 30) msg += `\n...共 ${remainCount} 首未完成`
        } else {
          msg += '\n恭喜！已全部完成！'
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '查询 B50', command: '/b50' },
          { text: '定数表', command: '/定数表 ' }
        ])
      } catch (e: any) {
        return `查询牌子进度失败: ${e.message}`
      }
    })

  // 等级进度
  ctx.command('maimai.levelProgress <args:text>', '查询指定等级+评级目标的完成进度')
    .alias('等级进度')
    .usage('查询某等级下所有谱面达到指定评级的进度。\n格式：等级进度 <等级> <目标评级>\n支持的评级：d/c/b/bb/bbb/a/aa/aaa/s/s+/ss/ss+/sss/sss+/fc/fc+/ap/ap+')
    .example('等级进度 14+ sss —— 查14+全SSS进度')
    .example('等级进度 13 ap —— 查13级全AP进度')
    .example('等级进度 14 fc —— 查14级全FC进度')
    .action(async ({ session }, args) => {
      if (!session || !args) return '请输入等级和目标评级，例如：等级进度 14+ sss'
      try {
        const parts = args.trim().split(/\s+/)
        if (parts.length < 2) return '格式：等级进度 <等级> <目标评级>\n例如：等级进度 14+ sss'

        const level = parts[0]
        const targetRate = parts[1].toLowerCase()

        // 目标达成率映射
        const rateToAchv: Record<string, number> = {
          'd': 50, 'c': 60, 'b': 70, 'bb': 75, 'bbb': 80,
          'a': 90, 'aa': 94, 'aaa': 97, 's': 98, 'sp': 99, 's+': 99,
          'ss': 99.5, 'ssp': 100, 'ss+': 100, 'sss': 100.5, 'sssp': 100.5, 'sss+': 100.5,
          'fc': 0, 'fcp': 0, 'fc+': 0, 'ap': 0, 'app': 0, 'ap+': 0
        }

        const isFcType = ['fc', 'fcp', 'fc+', 'ap', 'app', 'ap+'].includes(targetRate)
        const targetAchv = rateToAchv[targetRate]
        if (targetAchv === undefined && !isFcType) return '不支持的评级目标'

        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const scores = await fetcher.getScores(session)

        const notCleared: { id: number, title: string, diff: string, achv?: number }[] = []
        let total = 0

        for (const song of allSongs) {
          for (const [type, dList] of [['SD', song.difficulties.standard], ['DX', song.difficulties.dx]] as const) {
            for (let i = 0; i < dList.length; i++) {
              if (dList[i].level !== level) continue
              total++

              const songScores: any[] = scores.by_song(song.id, undefined, i) as any
              const score = songScores?.[0]

              let cleared = false
              if (score) {
                if (isFcType) {
                  // FC 类型检查
                  const fcRank = ['fc', 'fcp', 'ap', 'app']
                  const targetIdx = fcRank.indexOf(targetRate.replace('+', 'p'))
                  const scoreIdx = score.fc ? fcRank.indexOf(score.fc) : -1
                  cleared = scoreIdx >= targetIdx && targetIdx >= 0
                } else {
                  cleared = (score.achievements || 0) >= targetAchv
                }
              }

              if (!cleared) {
                notCleared.push({
                  id: song.id,
                  title: song.title,
                  diff: diffs[i],
                  achv: score?.achievements
                })
              }
            }
          }
        }

        const clearedCount = total - notCleared.length
        let msg = `等级 ${level} ${targetRate.toUpperCase()} 进度：${clearedCount}/${total}\n`
        if (notCleared.length > 0) {
          msg += `\n剩余 ${notCleared.length} 首未达成：\n`
          const show = notCleared.slice(0, 30)
          for (const r of show) {
            msg += `${r.id}. ${r.title} [${r.diff}]${r.achv ? ` (${r.achv.toFixed(4)}%)` : ''}\n`
          }
          if (notCleared.length > 30) msg += `\n...共 ${notCleared.length} 首`
        } else {
          msg += '\n恭喜！已全部达成！'
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '📊 定数表', command: `/定数表 ${level}` },
          { text: '📋 完成表', command: `/完成表 ${level}` },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: any) {
        return `查询等级进度失败: ${e.message}`
      }
    })
}
