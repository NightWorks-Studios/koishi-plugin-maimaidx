import { Context, h } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, DivingFishPlayer, PlayerIdentifier } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { computeRa, computeScoreFromDsAndAchv, diffs } from '../data/constants'

export function applyScoreCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // b50
  ctx.command('maimai.b50 [keyword:text]', '查询 b50 (best 50) 成绩')
    .usage('b50\nb50 <qq号>')
    .example('b50 12345678')
    .alias('b50', 'best50')
    .action(async ({ session }, keyword) => {
      if (!session) return
      try {
        let targetQQ: number | undefined
        if (keyword) {
          targetQQ = Number(keyword.trim())
          if (isNaN(targetQQ)) return '在查询其他人时，必须使用QQ号进行查询！'
        }
        const { player, bests } = await fetcher.getBests(session, targetQQ)
        const imageNode = await renderer.renderB50(player as DivingFishPlayer, bests)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '查询 B50', command: '/b50' },
          { text: '随机抽歌', command: '/随歌' },
          { text: '查歌', command: '/查歌 ' }
        ])
      } catch (e: any) {
        return `查询失败: ${e.message || e}`
      }
    })

  // minfo - 单曲成绩查询
  ctx.command('maimai.minfo <keyword:text>', '查询单曲个人成绩')
    .alias('minfo', 'info')
    .usage('minfo <曲目ID或曲名>')
    .example('minfo 834')
    .action(async ({ session }, keyword) => {
      if (!session) return
      if (!keyword) return '请输入曲目ID或曲名'
      try {
        const songs = await client.songs()
        let song: any = null

        // 尝试按 ID 查找
        if (/^\d+$/.test(keyword.trim())) {
          song = await songs.by_id(Number(keyword.trim()))
        }
        // 尝试按标题查找
        if (!song) {
          song = await songs.by_title(keyword.trim())
        }
        // 尝试按别名查找
        if (!song) {
          const aliasList: any[] = await songs.by_alias(keyword.trim()) as any
          if (aliasList && aliasList.length === 1) {
            song = aliasList[0]
          } else if (aliasList && aliasList.length > 1) {
            let msg = '找到相同别名的曲目，请使用以下ID查询：\n'
            for (const s of aliasList.slice(0, 10)) {
              msg += `${s.id}：${s.title}\n`
            }
            return msg.trim()
          }
        }

        if (!song) return '未找到曲目'

        // 获取玩家在该曲的成绩
        const scores = await fetcher.getScores(session)
        const songScores = scores.by_song(song.id)

        const imageNode = await renderer.renderMinfo(song, songScores)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '查询 B50', command: '/b50' },
          { text: 'ginfo', command: `/ginfo ${song.id}` },
          { text: '查歌', command: '/查歌 ' }
        ])
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // ginfo - 单曲全服统计
  ctx.command('maimai.ginfo <keyword:text>', '查询单曲全服统计数据')
    .alias('ginfo')
    .usage('ginfo [绿黄红紫白]<曲目ID或曲名>')
    .example('ginfo 紫834')
    .action(async ({ session }, keyword) => {
      if (!session) return
      if (!keyword) return '请输入曲目ID或曲名'
      try {
        let levelIndex = 3 // 默认 Master
        let searchKey = keyword.trim()

        // 解析难度前缀
        if (searchKey[0] && '绿黄红紫白'.includes(searchKey[0])) {
          levelIndex = '绿黄红紫白'.indexOf(searchKey[0])
          searchKey = searchKey.slice(1).trim()
        }

        if (!searchKey) return '请输入曲目ID或曲名'

        const songs = await client.songs()
        let song: any = null

        if (/^\d+$/.test(searchKey)) {
          song = await songs.by_id(Number(searchKey))
        }
        if (!song) song = await songs.by_title(searchKey)
        if (!song) {
          const aliasList: any[] = await songs.by_alias(searchKey) as any
          if (aliasList && aliasList.length === 1) song = aliasList[0]
          else if (aliasList && aliasList.length > 1) {
            let msg = '找到相同别名的曲目，请使用以下ID查询：\n'
            for (const s of aliasList.slice(0, 10)) msg += `${s.id}：${s.title}\n`
            return msg.trim()
          }
        }

        if (!song) return '未找到曲目'

        const difficulties = song.difficulties.dx.length > 0 ? song.difficulties.dx : song.difficulties.standard
        if (levelIndex >= difficulties.length) return '该乐曲没有这个等级'

        const diff = difficulties[levelIndex]
        if (!diff.curve) return '该等级没有统计信息'

        const stats = diff.curve
        const info = [
          `${song.title} [${diffs[levelIndex]}]`,
          `游玩次数：${stats.sample_size || '-'}`,
          `拟合难度：${stats.fit_level_value?.toFixed(2) || '-'}`,
          `平均达成率：${stats.avg_achievements?.toFixed(2) || '-'}%`,
          `谱面成绩标准差：${stats.stdev?.toFixed(2) || '-'}`
        ].join('\n')

        return info
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // 分数线
  ctx.command('maimai.scoreline <args:text>', '查询分数线')
    .alias('分数线')
    .usage('分数线 紫799 100')
    .action(async ({ session }, args) => {
      if (!session) return
      if (!args) return '格式：分数线 <难度+歌曲ID> <分数线>\n例如：分数线 紫799 100'

      if (args.trim() === '帮助') {
        return [
          '此功能为查找某首歌分数线设计。',
          '命令格式：分数线「难度+歌曲id」「分数线」',
          '例如：分数线 紫799 100',
          '命令将返回分数线允许的TAP GREAT容错，',
          '以及BREAK 50落等价的TAP GREAT数。',
          '',
          '        GREAT / GOOD / MISS',
          'TAP         1 / 2.5  / 5',
          'HOLD        2 / 5    / 10',
          'SLIDE       3 / 7.5  / 15',
          'TOUCH       1 / 2.5  / 5',
          'BREAK       5 / 12.5 / 25 (外加200落)'
        ].join('\n')
      }

      try {
        const result = args.match(/([绿黄红紫白])\s?(\d+)\s+([\d.]+)/)
        if (!result) return '格式错误，输入"分数线 帮助"以查看帮助信息'

        const levelLabels = ['绿', '黄', '红', '紫', '白']
        const levelLabels2 = ['Basic', 'Advanced', 'Expert', 'Master', 'Re:MASTER']
        const levelIndex = levelLabels.indexOf(result[1])
        const chartId = result[2]
        const line = parseFloat(result[3])

        const songs = await client.songs()
        const song = await songs.by_id(Number(chartId))
        if (!song) return '未找到该曲目'

        const difficulties = song.difficulties.dx.length > 0 ? song.difficulties.dx : song.difficulties.standard
        if (levelIndex >= difficulties.length) return '该乐曲没有这个等级'

        const chart = difficulties[levelIndex]
        const tap = chart.tap_num
        const hold = chart.hold_num
        const slide = chart.slide_num
        const touch = chart.touch_num || 0
        const brk = chart.break_num

        const totalScore = tap * 500 + slide * 1500 + hold * 1000 + touch * 500 + brk * 2500
        const breakBonus = 0.01 / brk
        const break50Reduce = totalScore * breakBonus / 4
        const reduce = 101 - line

        if (reduce <= 0 || reduce >= 101) return '分数线输入不合法'

        return [
          `${song.title}「${levelLabels2[levelIndex]}」`,
          `分数线「${line}%」`,
          `允许的最多TAP GREAT数量为`,
          `「${(totalScore * reduce / 10000).toFixed(2)}」(每个-${(10000 / totalScore).toFixed(4)}%)`,
          `BREAK 50落(一共「${brk}」个)`,
          `等价于「${(break50Reduce / 100).toFixed(3)}」个TAP GREAT(-${(break50Reduce / totalScore * 100).toFixed(4)}%)`
        ].join('\n')
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // 计算分数
  ctx.command('maimai.calc <expr:text>', '计算指定定数和达成率的Rating')
    .alias('计算分数')
    .action(async ({ session }, expr) => {
      if (!session || !expr) return
      // 匹配 "13.2的100.5是多少分"
      const match = expr.match(/^([\d.]+)的([\d.]+)是多少分$/)
      if (!match) return '格式：{定数}的{达成率}是多少分\n例如：13.2的100.5是多少分'

      const ds = parseFloat(match[1])
      const achv = parseFloat(match[2])
      const score = computeScoreFromDsAndAchv(ds, achv)
      if (score) return `${ds}的${achv}是${score}分`
      return '输入错误，请检查定数和达成率是否正确。'
    })
}
