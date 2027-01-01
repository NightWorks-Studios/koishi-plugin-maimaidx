import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, Song, SongType } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher, formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput, buildClickableList } from '../utils/qq'
import { diffs, getFcRank } from '../data/constants'
import type { PlateTableItem } from '../renderer/plate-table'

/**
 * 将 maimai.js 2.0 MaimaiPlates 返回的 all / cleared 列表转换为牌子完成表渲染条目。
 * 兼容 entry.levels 为 Set<LevelIndex> 或 Array<number>，并按 (song.id, level_index) 精确判断完成状态。
 */
export function buildPlateTableItems(all: any[], cleared: any[]): PlateTableItem[] {
  const clearedMap = new Map<number, Set<number> | 'all'>()
  for (const c of cleared || []) {
    const id = c?.song?.id
    if (typeof id !== 'number') continue
    const cLevels: number[] = Array.from(c.levels || []).filter((n): n is number => typeof n === 'number')
    if (cLevels.length === 0) {
      clearedMap.set(id, 'all')
    } else {
      const existing = clearedMap.get(id)
      if (existing !== 'all') {
        const set = existing instanceof Set ? existing : new Set<number>()
        for (const lv of cLevels) set.add(lv)
        clearedMap.set(id, set)
      }
    }
  }

  const items: PlateTableItem[] = []
  for (const entry of all || []) {
    const song: Song | undefined = entry?.song
    if (!song) continue
    const rawLevels: number[] = Array.from(entry.levels || []).filter((n): n is number => typeof n === 'number')
    const levels = rawLevels.length > 0 ? rawLevels : [3]
    const targetIdx = Math.max(...levels)
    const isDx = song.difficulties.dx.length > 0
    const dList = isDx ? song.difficulties.dx : song.difficulties.standard
    const diff = dList[targetIdx] || dList[dList.length - 1]
    if (!diff) continue
    const bestScore = Array.isArray(entry.scores)
      ? entry.scores.find((s: any) => s.level_index === targetIdx) || entry.scores[0]
      : undefined
    const clearedEntry = clearedMap.get(song.id)
    const isCleared = clearedEntry === 'all' || (clearedEntry instanceof Set && clearedEntry.has(targetIdx))

    items.push({
      song,
      levelIndex: targetIdx,
      level: diff.level,
      ds: diff.level_value,
      type: isDx ? 'DX' : 'SD',
      cleared: isCleared,
      score: bestScore,
    })
  }
  return items
}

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

        const entries: { song: Song; diffIndex: number; ds: number; type: string }[] = []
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
      } catch (e: unknown) {
        return `生成定数表失败：${formatMaimaiError(e)}`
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

        const entries: { song: Song; diffIndex: number; ds: number; type: string; score?: any }[] = []
        for (const song of allSongs) {
          for (const [type, songType, dList] of [
            ['SD', SongType.STANDARD, song.difficulties.standard],
            ['DX', SongType.DX, song.difficulties.dx],
          ] as const) {
            for (let i = 0; i < dList.length; i++) {
              if (dList[i].level === level) {
                const songScores = scores.by_song(song.id, songType, i)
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
      } catch (e: unknown) {
        return `生成完成表失败：${formatMaimaiError(e)}`
      }
    })

  // 牌子进度（文字清单）
  ctx.command('maimai.plate <plate:text>', '查询牌子（称号）完成进度')
    .alias('牌子进度')
    .usage('查询指定牌子的完成情况，显示已完成/总数以及未完成的曲目列表。\n牌子名称示例：极将、舞舞将、神将、霸者等。')
    .example('牌子进度 极将')
    .example('牌子进度 舞舞将')
    .action(async ({ session }, plate) => {
      if (!session || !plate) return '请输入牌子名称，例如：牌子进度 极将'
      try {
        const plateStr = plate.trim()
        const plateData = await fetcher.getPlates(session, plateStr)

        if (!plateData) return '查询牌子进度失败，请检查牌子名称是否正确。'

        const remained = await plateData.get_remained()
        const cleared = await plateData.get_cleared()
        const all = await plateData.get_all()

        const clearCount = cleared?.length || 0
        const totalCount = all?.length || 0
        const remainCount = remained?.length || 0

        const plateButtons = [
          { text: '🖼️ 牌子完成表', command: `/牌子完成表 ${plateStr}` },
          { text: '🎯 查B50', command: '/b50' }
        ]
        if (remainCount > 0) {
          const items = remained
            .slice(0, 30)
            .filter((item: any) => Boolean(item.song))
            .map((item: any) => ({
              label: `#${item.song.id} ${item.song.title}`,
              command: `/minfo ${item.song.id}`,
            }))
          const footer = remainCount > 30 ? `...共 ${remainCount} 首未完成` : undefined
          const output = buildClickableList(
            `「${plateStr}」牌子进度：${clearCount}/${totalCount}\n剩余 ${remainCount} 首未完成：`,
            items,
            footer,
            footer ? `${footer}（点击曲名查看单曲成绩）` : '点击曲名即可查看单曲成绩'
          )
          return await sendMaimaiOutput(ctx, session, config, output, plateButtons)
        }

        return await sendMaimaiOutput(ctx, session, config, `「${plateStr}」牌子进度：${clearCount}/${totalCount}\n\n恭喜！已全部完成！`, plateButtons)
      } catch (e: unknown) {
        return `查询牌子进度失败：${formatMaimaiError(e)}`
      }
    })

  // 牌子完成表（图片）
  ctx.command('maimai.plateTable <plate:text>', '生成指定牌子的视觉完成表（图片）')
    .alias('牌子完成表', '牌子表')
    .usage('生成指定牌子的视觉完成进度表图片，按等级分组展示已完成与未完成曲目。')
    .example('牌子完成表 极将')
    .example('牌子完成表 舞舞将')
    .action(async ({ session }, plate) => {
      if (!session || !plate) return '请输入牌子名称，例如：牌子完成表 极将'
      try {
        const plateStr = plate.trim()
        const plateData = await fetcher.getPlates(session, plateStr)
        if (!plateData) return '查询牌子进度失败，请检查牌子名称是否正确。'

        const [all, cleared] = await Promise.all([
          plateData.get_all(),
          plateData.get_cleared(),
        ])
        const items = buildPlateTableItems(all || [], cleared || [])

        if (items.length === 0) return `未找到「${plateStr}」对应的牌子曲目。`

        const imageNode = await renderer.renderPlateTable({
          plateName: plateStr,
          clearedCount: cleared?.length || 0,
          totalCount: all?.length || items.length,
          items,
        })
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '📝 牌子进度文字', command: `/牌子进度 ${plateStr}` },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `生成牌子完成表失败：${formatMaimaiError(e)}`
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

        const rateToAchv: Record<string, number> = {
          'd': 0, 'c': 50, 'b': 60, 'bb': 70, 'bbb': 75,
          'a': 80, 'aa': 90, 'aaa': 94,
          's': 97, 'sp': 98, 's+': 98,
          'ss': 99, 'ssp': 99.5, 'ss+': 99.5,
          'sss': 100, 'sssp': 100.5, 'sss+': 100.5,
        }

        const targetFcRank = getFcRank(targetRate)
        const isFcType = targetFcRank >= 0
        const targetAchv = rateToAchv[targetRate]
        if (targetAchv === undefined && !isFcType) return '不支持的评级目标'

        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const scores = await fetcher.getScores(session)

        const notCleared: { id: number; title: string; diff: string; type: string; achv?: number }[] = []
        let total = 0

        for (const song of allSongs) {
          for (const [type, songType, dList] of [
            ['SD', SongType.STANDARD, song.difficulties.standard],
            ['DX', SongType.DX, song.difficulties.dx],
          ] as const) {
            for (let i = 0; i < dList.length; i++) {
              if (dList[i].level !== level) continue
              total++

              const songScores = scores.by_song(song.id, songType, i)
              const score = songScores?.[0]

              let cleared = false
              if (score) {
                if (isFcType) {
                  cleared = getFcRank(score.fc) >= targetFcRank
                } else {
                  cleared = (score.achievements || 0) >= targetAchv
                }
              }

              if (!cleared) {
                notCleared.push({
                  id: song.id,
                  title: song.title,
                  diff: diffs[i] || String(i),
                  type,
                  achv: score?.achievements
                })
              }
            }
          }
        }

        const clearedCount = total - notCleared.length
        const lvlButtons = [
          { text: '📊 定数表', command: `/定数表 ${level}` },
          { text: '📋 完成表', command: `/完成表 ${level}` },
          { text: '🎯 查B50', command: '/b50' }
        ]
        if (notCleared.length > 0) {
          const footer = notCleared.length > 30 ? `...共 ${notCleared.length} 首未达成` : undefined
          const output = buildClickableList(
            `等级 ${level} ${targetRate.toUpperCase()} 进度：${clearedCount}/${total}\n剩余 ${notCleared.length} 首未达成：`,
            notCleared.slice(0, 30).map(r => ({
              label: `#${r.id} ${r.title}`,
              suffix: `[${r.type} ${r.diff}]${r.achv ? ` (${r.achv.toFixed(4)}%)` : ''}`,
              command: `/minfo ${r.id}`,
            })),
            footer,
            footer ? `${footer}（点击曲名查看单曲成绩）` : '点击曲名即可查看单曲成绩'
          )
          return await sendMaimaiOutput(ctx, session, config, output, lvlButtons)
        }

        return await sendMaimaiOutput(ctx, session, config, `等级 ${level} ${targetRate.toUpperCase()} 进度：${clearedCount}/${total}\n\n恭喜！已全部达成！`, lvlButtons)
      } catch (e: unknown) {
        return `查询等级进度失败：${formatMaimaiError(e)}`
      }
    })
}
