import { Context, h } from 'koishi'
import { Config } from '../config'
import { MaimaiClient } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher, formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { computeScoreFromDsAndAchv, diffs } from '../data/constants'
import { findSongByKeyword, getPrimaryDifficulties } from '../utils/song-lookup'

function parseB50Target(keyword?: string): { targetQQ?: number; targetUsername?: string } {
  if (!keyword) return {}
  const trimmed = keyword.trim()
  if (!trimmed) return {}

  // 支持 @mention (<at id="123456"/>)
  const elements = h.parse(trimmed)
  const atEl = elements.find(el => el.type === 'at' && el.attrs?.id)
  if (atEl && /^\d+$/.test(String(atEl.attrs.id))) {
    return { targetQQ: Number(atEl.attrs.id) }
  }

  // 纯数字按 QQ 号处理
  if (/^\d+$/.test(trimmed)) {
    return { targetQQ: Number(trimmed) }
  }

  // 其余字符串按水鱼用户名查询
  return { targetUsername: trimmed }
}

export function applyScoreCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // b50
  ctx.command('maimai.b50 [keyword:text]', '查询 Best 50 成绩图')
    .usage('查询自己或他人的 Best 50 成绩。不带参数查询自己，带 QQ 号、@提及或水鱼用户名查询他人。')
    .example('b50')
    .example('b50 12345678 —— 查询QQ号为12345678的玩家')
    .example('b50 player123 —— 按水鱼用户名查询玩家')
    .alias('b50', 'best50')
    .action(async ({ session }, keyword) => {
      if (!session) return
      try {
        const { targetQQ, targetUsername } = parseB50Target(keyword)
        const { player, bests } = await fetcher.getBests(session, targetQQ, targetUsername)
        const imageNode = await renderer.renderB50(player, bests)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '🎲 随机抽歌', command: '/随歌' },
          { text: '🔍 查歌', command: '/查歌 ' },
          { text: '📊 今日运势', command: '/今日mai' },
          { text: '🏆 我的排名', command: '/我的排名' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // minfo - 单曲成绩查询
  ctx.command('maimai.minfo <keyword:text>', '查询单曲个人成绩详情')
    .alias('minfo', 'info')
    .usage('查询指定曲目的个人各难度成绩。支持曲目ID、曲名或别名。')
    .example('minfo 834 —— 按ID查询')
    .example('minfo Oshama Scramble! —— 按曲名查询')
    .example('minfo 猫猫舞 —— 按别名查询')
    .action(async ({ session }, keyword) => {
      if (!session) return
      if (!keyword) return '请输入曲目ID或曲名'
      try {
        const songs = await client.songs()
        const lookup = await findSongByKeyword(songs, keyword)
        if (!lookup.exact) {
          if (lookup.candidates.length > 1) {
            let msg = '找到相同别名的曲目，请使用以下ID查询：\n'
            for (const s of lookup.candidates.slice(0, 10)) msg += `${s.id}：${s.title}\n`
            return await sendMaimaiOutput(ctx, session, config, msg.trim(), [
              { text: '🔍 ID查歌', command: '/id ' }
            ])
          }
          return '未找到曲目'
        }

        const song = lookup.exact
        const scores = await fetcher.getScores(session)
        const songScores = scores.by_song(song.id)

        const imageNode = await renderer.renderMinfo(song, songScores)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '🌐 全服统计', command: `/ginfo ${song.id}` },
          { text: '📋 查歌详情', command: `/id ${song.id}` },
          { text: '📈 分数线', command: `/分数线 紫${song.id} 100` },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // ginfo - 单曲全服统计
  ctx.command('maimai.ginfo <keyword:text>', '查询单曲全服统计（拟合难度/平均达成率等）')
    .alias('ginfo')
    .usage('查询指定曲目某难度的全服统计数据。难度用颜色前缀指定（绿黄红紫白），默认紫（Master）。')
    .example('ginfo 紫834 —— 查询ID834的Master统计')
    .example('ginfo 白834 —— 查询ID834的Re:MASTER统计')
    .example('ginfo Oshama Scramble! —— 默认查Master')
    .action(async ({ session }, keyword) => {
      if (!session) return
      if (!keyword) return '请输入曲目ID或曲名'
      try {
        let levelIndex = 3
        let searchKey = keyword.trim()

        if (searchKey[0] && '绿黄红紫白'.includes(searchKey[0])) {
          levelIndex = '绿黄红紫白'.indexOf(searchKey[0])
          searchKey = searchKey.slice(1).trim()
        }

        if (!searchKey) return '请输入曲目ID或曲名'

        const songs = await client.songs()
        const lookup = await findSongByKeyword(songs, searchKey)
        if (!lookup.exact) {
          if (lookup.candidates.length > 1) {
            let msg = '找到相同别名的曲目，请使用以下ID查询：\n'
            for (const s of lookup.candidates.slice(0, 10)) msg += `${s.id}：${s.title}\n`
            return await sendMaimaiOutput(ctx, session, config, msg.trim(), [
              { text: '🔍 ID查歌', command: '/id ' }
            ])
          }
          return '未找到曲目'
        }

        const song = lookup.exact
        const { list: difficulties } = getPrimaryDifficulties(song)
        if (levelIndex >= difficulties.length) return '该乐曲没有这个等级'

        const diff = difficulties[levelIndex]
        if (!diff.curve) return '该等级没有统计信息'

        const stats = diff.curve
        const info = [
          `📊 ${song.title} [${diffs[levelIndex]}]`,
          ``,
          `▸ 游玩次数：${stats.sample_size ?? '-'}`,
          `▸ 拟合难度：${stats.fit_level_value !== undefined ? stats.fit_level_value.toFixed(2) : '-'}`,
          `▸ 平均达成率：${stats.avg_achievements !== undefined ? stats.avg_achievements.toFixed(2) : '-'}%`,
          `▸ 标准差：${stats.stdev_achievements !== undefined ? stats.stdev_achievements.toFixed(2) : '-'}`
        ].join('\n')

        return await sendMaimaiOutput(ctx, session, config, info, [
          { text: '📝 我的成绩', command: `/minfo ${song.id}` },
          { text: '📋 查歌详情', command: `/id ${song.id}` },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 分数线
  ctx.command('maimai.scoreline <args:text>', '查询达成指定达成率所允许的容错数')
    .alias('分数线')
    .usage('根据谱面物量计算达到目标达成率时允许的TAP GREAT数和BREAK 50落影响。\n格式：分数线 <难度颜色><歌曲ID> <目标达成率>\n难度颜色：绿(Basic)/黄(Advanced)/红(Expert)/紫(Master)/白(Re:MASTER)\n输入「分数线 帮助」查看详细容错对照表。')
    .example('分数线 紫799 100 —— 查ID799紫谱100%分数线')
    .example('分数线 白834 99.5 —— 查ID834白谱99.5%分数线')
    .example('分数线 帮助 —— 查看容错对照表')
    .action(async ({ session }, args) => {
      if (!session) return
      if (!args) return '格式：分数线 <难度+歌曲ID> <分数线>\n例如：分数线 紫799 100'

      if (args.trim() === '帮助') {
        const helpText = [
          '📐 分数线查询帮助',
          '',
          '命令格式：分数线「难度+歌曲id」「分数线」',
          '例如：分数线 紫799 100',
          '',
          '返回分数线允许的TAP GREAT容错，',
          '以及BREAK 50落等价的TAP GREAT数。',
          '',
          '┌────────┬───────┬──────┬──────┐',
          '│  类型  │ GREAT │ GOOD │ MISS │',
          '├────────┼───────┼──────┼──────┤',
          '│  TAP   │   1   │ 2.5  │  5   │',
          '│  HOLD  │   2   │  5   │  10  │',
          '│  SLIDE │   3   │ 7.5  │  15  │',
          '│  TOUCH │   1   │ 2.5  │  5   │',
          '│  BREAK │   5   │ 12.5 │  25  │',
          '└────────┴───────┴──────┴──────┘',
          '(BREAK 额外扣除200落)'
        ].join('\n')
        return await sendMaimaiOutput(ctx, session, config, helpText, [
          { text: '📐 分数线 紫', command: '/分数线 紫' },
          { text: '🎯 B50', command: '/b50' }
        ])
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

        const { list: difficulties } = getPrimaryDifficulties(song)
        if (levelIndex >= difficulties.length) return '该乐曲没有这个等级'

        const chart = difficulties[levelIndex]
        const tap = chart.tap_num
        const hold = chart.hold_num
        const slide = chart.slide_num
        const touch = chart.touch_num || 0
        const brk = chart.break_num

        const totalScore = tap * 500 + slide * 1500 + hold * 1000 + touch * 500 + brk * 2500
        if (totalScore <= 0) return '该谱面物量数据不完整，无法计算分数线。'

        const reduce = 101 - line
        if (reduce <= 0 || reduce >= 101) return '分数线输入不合法'

        const breakLines: string[] = []
        if (brk > 0) {
          const breakBonus = 0.01 / brk
          const break50Reduce = (totalScore * breakBonus) / 4
          breakLines.push(
            `▸ BREAK 50落(共${brk}个)`,
            `  等价 ${(break50Reduce / 100).toFixed(3)} 个TAP GREAT`,
            `  扣除 -${((break50Reduce / totalScore) * 100).toFixed(4)}%`
          )
        } else {
          breakLines.push('▸ 本谱面无 BREAK 音符')
        }

        const msg = [
          `📐 ${song.title}「${levelLabels2[levelIndex]}」`,
          ``,
          `▸ 分数线：${line}%`,
          `▸ 允许TAP GREAT：${((totalScore * reduce) / 10000).toFixed(2)} 个`,
          `▸ 每个扣除：-${(10000 / totalScore).toFixed(4)}%`,
          ...breakLines
        ].join('\n')

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '📝 我的成绩', command: `/minfo ${chartId}` },
          { text: '🌐 全服统计', command: `/ginfo ${levelLabels[levelIndex]}${chartId}` },
          { text: '📋 查歌', command: `/id ${chartId}` }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 计算分数
  ctx.command('maimai.calc <expr:text>', '根据定数和达成率计算单曲Rating')
    .alias('计算分数')
    .usage('输入格式固定为「{定数}的{达成率}是多少分」，返回对应的单曲Rating值。')
    .example('计算分数 13.2的100.5是多少分')
    .example('计算分数 14.8的99是多少分')
    .action(async ({ session }, expr) => {
      if (!session || !expr) return
      const match = expr.trim().match(/^([\d.]+)的([\d.]+)是多少分$/)
      if (!match) return '格式：{定数}的{达成率}是多少分\n例如：13.2的100.5是多少分'

      const ds = parseFloat(match[1])
      const achv = parseFloat(match[2])
      const score = computeScoreFromDsAndAchv(ds, achv)
      if (score) {
        return await sendMaimaiOutput(ctx, session, config, `🧮 ${ds} 的 ${achv}% = ${score} 分`, [
          { text: '🎯 B50', command: '/b50' },
          { text: '📐 分数线', command: '/分数线 ' }
        ])
      }
      return '输入错误，请检查定数和达成率是否正确。'
    })
}
