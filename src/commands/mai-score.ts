import { Context, h } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, PlayerBests, ScoreExtend, SongType, current_version, all_versions } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher, formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput, buildClickableList } from '../utils/qq'
import { computeScoreFromDsAndAchv, diffs, getFcRank } from '../data/constants'
import { findSongByKeyword, getPrimaryDifficulties } from '../utils/song-lookup'

export type B50Variant =
  | 'ap50'
  | 'app50'
  | 'fc50'
  | 'dx50'
  | 'achv50'
  | 'fit50'
  | 'all50'
  | 'cun50'
  | 'suo50'
  | 'remaster50'
  | 'master50'
  | 'expert50'

export function parseB50Target(keyword?: string): { targetQQ?: number; targetUsername?: string } {
  if (!keyword) return {}
  const trimmed = keyword.trim()
  if (!trimmed) return {}

  const elements = h.parse(trimmed)
  const atEl = elements.find(el => el.type === 'at' && el.attrs?.id)
  if (atEl && /^\d+$/.test(String(atEl.attrs.id))) {
    return { targetQQ: Number(atEl.attrs.id) }
  }

  if (/^\d+$/.test(trimmed)) {
    return { targetQQ: Number(trimmed) }
  }

  return { targetUsername: trimmed }
}

/**
 * 从全量成绩中构建分表与趣味 B50（AP50 / AP+50 / FC50 / DX50 / 达成率50 / 拟合50 / 全曲50 / 寸止50 / 锁血50 / 单难度50）
 */
export async function buildVariantBests(
  client: MaimaiClient,
  allScores: ScoreExtend[],
  variant: B50Variant
): Promise<PlayerBests> {
  const songsClient = await client.songs()
  const allSongs = await songsClient.get_all()
  const versionMap = new Map<number, number>()
  const fitDsMap = new Map<string, number>()

  for (const s of allSongs) {
    versionMap.set(s.id, s.version)
    const stdDiffs = s.difficulties?.standard || []
    for (let i = 0; i < stdDiffs.length; i++) {
      const fit = stdDiffs[i]?.curve?.fit_level_value
      if (typeof fit === 'number' && Number.isFinite(fit) && fit > 0) {
        fitDsMap.set(`${s.id}:${SongType.STANDARD}:${i}`, fit)
      }
    }
    const dxDiffs = s.difficulties?.dx || []
    for (let i = 0; i < dxDiffs.length; i++) {
      const fit = dxDiffs[i]?.curve?.fit_level_value
      if (typeof fit === 'number' && Number.isFinite(fit) && fit > 0) {
        fitDsMap.set(`${s.id}:${SongType.DX}:${i}`, fit)
      }
    }
  }

  let filtered = allScores.filter(s => s.type !== SongType.UTAGE)

  if (variant === 'ap50') {
    filtered = filtered.filter(s => getFcRank(s.fc) >= 2)
  } else if (variant === 'app50') {
    filtered = filtered.filter(s => getFcRank(s.fc) >= 3)
  } else if (variant === 'fc50') {
    filtered = filtered.filter(s => getFcRank(s.fc) >= 0)
  } else if (variant === 'cun50') {
    filtered = filtered.filter(s => {
      const a = Number(s.achievements) || 0
      return a >= 99.5 && a < 100.5
    })
  } else if (variant === 'suo50') {
    filtered = filtered.filter(s => {
      const a = Number(s.achievements) || 0
      return a >= 97.0 && a < 100.0
    })
  } else if (variant === 'remaster50') {
    filtered = filtered.filter(s => s.level_index === 4)
  } else if (variant === 'master50') {
    filtered = filtered.filter(s => s.level_index === 3)
  } else if (variant === 'expert50') {
    filtered = filtered.filter(s => s.level_index === 2)
  } else if (variant === 'fit50') {
    filtered = filtered.map(s => {
      const fitDs = fitDsMap.get(`${s.id}:${s.type}:${s.level_index}`) ?? Number(s.level_value ?? 0)
      const achv = Number(s.achievements) || 0
      const fitRa = computeScoreFromDsAndAchv(fitDs, achv, s.fc as any)
      return {
        ...s,
        level_value: Number(fitDs.toFixed(2)),
        dx_rating: fitRa,
      } as ScoreExtend
    })
  }

  const comparator = (a: ScoreExtend, b: ScoreExtend) => {
    if (variant === 'dx50') {
      const pctA = a.level_dx_score ? (a.dx_score || 0) / a.level_dx_score : 0
      const pctB = b.level_dx_score ? (b.dx_score || 0) / b.level_dx_score : 0
      return pctB - pctA || (b.dx_rating || 0) - (a.dx_rating || 0)
    }
    if (variant === 'achv50') {
      return (b.achievements || 0) - (a.achievements || 0) || (b.dx_rating || 0) - (a.dx_rating || 0)
    }
    if (variant === 'cun50') {
      const gap = (x: ScoreExtend) => {
        const a = Number(x.achievements) || 0
        return a < 100.0 ? 100.0 - a : 100.5 - a
      }
      return (b.dx_rating || 0) - (a.dx_rating || 0) || gap(a) - gap(b)
    }
    if (variant === 'suo50') {
      return (Number(b.level_value) || 0) - (Number(a.level_value) || 0) || (b.dx_rating || 0) - (a.dx_rating || 0) || (b.achievements || 0) - (a.achievements || 0)
    }
    return (b.dx_rating || 0) - (a.dx_rating || 0) || (b.achievements || 0) - (a.achievements || 0)
  }

  if (variant === 'all50') {
    const sorted = [...filtered].sort(comparator)
    const scores_b35 = sorted.slice(0, 35)
    const scores_b15 = sorted.slice(35, 50)
    const rating_b35 = scores_b35.reduce((acc, s) => acc + (s.dx_rating || 0), 0)
    const rating_b15 = scores_b15.reduce((acc, s) => acc + (s.dx_rating || 0), 0)
    return {
      rating: rating_b35 + rating_b15,
      rating_b35,
      rating_b15,
      scores_b35,
      scores_b15,
    } as PlayerBests
  }

  const b35Pool: ScoreExtend[] = []
  const b15Pool: ScoreExtend[] = []
  const curIdx = all_versions.indexOf(current_version)
  const newVersionCutoff = curIdx > 0 ? all_versions[curIdx - 1] : current_version

  for (const s of filtered) {
    const chartVer = (s as any).version
    const ver = typeof chartVer === 'number' && chartVer > 0 ? chartVer : (versionMap.get(s.id) ?? 0)
    if (ver >= newVersionCutoff) b15Pool.push(s)
    else b35Pool.push(s)
  }

  b35Pool.sort(comparator)
  b15Pool.sort(comparator)

  const scores_b35 = b35Pool.slice(0, 35)
  const scores_b15 = b15Pool.slice(0, 15)
  const rating_b35 = scores_b35.reduce((acc, s) => acc + (s.dx_rating || 0), 0)
  const rating_b15 = scores_b15.reduce((acc, s) => acc + (s.dx_rating || 0), 0)

  return {
    rating: rating_b35 + rating_b15,
    rating_b35,
    rating_b15,
    scores_b35,
    scores_b15,
  } as PlayerBests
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
        const imageNode = await renderer.renderB50(player, bests, 'BEST 50')
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          [
            { text: '📊 底力分析', command: '/底力分析' },
            { text: '📈 热力图/趋势', command: '/热力图' },
            { text: '🏆 我的排名', command: '/我的排名' }
          ],
          [
            { text: '✨ AP50', command: '/ap50' },
            { text: '🔥 FC50', command: '/fc50' },
            { text: '📐 拟合50', command: '/fit50' },
            { text: '😅 寸止50', command: '/cun50' }
          ]
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 分表与趣味 B50 系列
  const variants: Array<{ cmd: string; aliases: string[]; variant: B50Variant; title: string; desc: string }> = [
    { cmd: 'maimai.ap50', aliases: ['ap50', 'AP50'], variant: 'ap50', title: 'AP 50', desc: '查询仅含 AP/AP+ 成绩的 Best 50' },
    { cmd: 'maimai.app50', aliases: ['app50', 'ap+50', 'AP+50'], variant: 'app50', title: 'AP+ 50', desc: '查询仅含 AP+ 理论值成绩的 Best 50' },
    { cmd: 'maimai.fc50', aliases: ['fc50', 'FC50'], variant: 'fc50', title: 'FC 50', desc: '查询仅含 FC 及以上成绩的 Best 50' },
    { cmd: 'maimai.dx50', aliases: ['dx50', 'DX50', 'dx分50'], variant: 'dx50', title: 'DX SCORE 50', desc: '按 DX 分数达成占比排序的 Top 50' },
    { cmd: 'maimai.achv50', aliases: ['achv50', '达成率50', '锁分50'], variant: 'achv50', title: 'ACHIEVEMENT 50', desc: '按单曲达成率降序排序的 Top 50' },
    { cmd: 'maimai.fit50', aliases: ['fit50', 'f50', '拟合b50', '拟合50'], variant: 'fit50', title: 'FIT BEST 50', desc: '按全服拟合定数重新计算单曲 Rating 的 Best 50' },
    { cmd: 'maimai.all50', aliases: ['all50', 'ab50', '全曲b50', '全曲50'], variant: 'all50', title: 'ALL BEST 50', desc: '不区分新旧版本、按全局单曲 Rating 取前 50 的 Best 50' },
    { cmd: 'maimai.cun50', aliases: ['cun50', 'c50', '寸b50', '寸50', '寸止50'], variant: 'cun50', title: '寸止 BEST 50', desc: '专收 99.5%~100.5%（寸鸟/寸鸟加）遗憾成绩的 Best 50' },
    { cmd: 'maimai.suo50', aliases: ['suo50', 's50', '锁血b50', '锁血50'], variant: 'suo50', title: '锁血 BEST 50', desc: '筛选 97%~100% 高定数硬扛成绩的 Best 50' },
    { cmd: 'maimai.remaster50', aliases: ['remaster50', '白谱b50', '白b50', '白50'], variant: 'remaster50', title: 'Re:MASTER 50', desc: '仅含 Re:MASTER（白谱）成绩的 Best 50' },
    { cmd: 'maimai.master50', aliases: ['master50', '紫谱b50', '紫b50', '紫50'], variant: 'master50', title: 'MASTER 50', desc: '仅含 MASTER（紫谱）成绩的 Best 50' },
    { cmd: 'maimai.expert50', aliases: ['expert50', '红谱b50', '红b50', '红50'], variant: 'expert50', title: 'EXPERT 50', desc: '仅含 EXPERT（红谱）成绩的 Best 50' },
  ]

  for (const v of variants) {
    ctx.command(`${v.cmd} [keyword:text]`, v.desc)
      .alias(...v.aliases)
      .action(async ({ session }, keyword) => {
        if (!session) return
        try {
          const { targetQQ, targetUsername } = parseB50Target(keyword)
          const [{ player }, scoresObj] = await Promise.all([
            fetcher.getBests(session, targetQQ, targetUsername),
            fetcher.getScores(session, targetQQ, targetUsername),
          ])
          const allScores = (scoresObj as any).scores || []
          const variantBests = await buildVariantBests(client, allScores, v.variant)
          if (variantBests.scores_b35.length === 0 && variantBests.scores_b15.length === 0) {
            return `您暂无符合 ${v.title} 条件的成绩记录。`
          }
          const imageNode = await renderer.renderB50(player, variantBests, v.title)
          return await sendMaimaiOutput(ctx, session, config, imageNode, [
            { text: '🎯 标准 B50', command: '/b50' },
            { text: '📊 底力分析', command: '/底力分析' },
            { text: '🏆 我的排名', command: '/我的排名' }
          ])
        } catch (e: unknown) {
          return `查询 ${v.title} 失败：${formatMaimaiError(e)}`
        }
      })
  }

  // 底力分析
  ctx.command('maimai.analysis [keyword:text]', '分析个人 B50 定数分布、评级构成与推分地板线')
    .alias('底力分析', 'b50分析', '分析')
    .usage('根据玩家的 Best 50 数据生成定数分布柱状图、评级占比与推分地板线建议。')
    .example('底力分析')
    .example('底力分析 12345678')
    .action(async ({ session }, keyword) => {
      if (!session) return
      try {
        const { targetQQ, targetUsername } = parseB50Target(keyword)
        const { player, bests } = await fetcher.getBests(session, targetQQ, targetUsername)
        const imageNode = await renderer.renderAnalysis(player, bests)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '🎯 标准 B50', command: '/b50' },
          { text: '📈 热力图/趋势', command: '/热力图' },
          { text: '📐 拟合50', command: '/fit50' },
          { text: '🏆 我的排名', command: '/我的排名' }
        ])
      } catch (e: unknown) {
        return `生成底力分析失败：${formatMaimaiError(e)}`
      }
    })


  // 落雪游玩热力图与 Rating 趋势图
  ctx.command('maimai.activity [keyword:text]', '查询落雪查分器游玩热力图与 Rating 成长趋势')
    .alias('热力图', '趋势图', '成长曲线', '出勤记录', 'activity')
    .usage('基于落雪查分器（LXNS）生成近 26 周游玩热力图、Rating 成长曲线与近期游玩记录。不带参数查询自己，支持带 QQ 号或 @提及。')
    .example('热力图')
    .example('趋势图 12345678')
    .action(async ({ session }, keyword) => {
      if (!session) return
      try {
        const { targetQQ, targetUsername } = parseB50Target(keyword)
        if (targetUsername) {
          return '热力图与趋势图由落雪查分器（LXNS）提供，不支持按水鱼用户名查询，请直接输入「热力图」或指定 QQ 号 / @提及。'
        }
        const activityData = await fetcher.getLxnsActivity(session, targetQQ)
        const imageNode = await renderer.renderActivity(activityData)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '🎯 标准 B50', command: '/b50' },
          { text: '📊 底力分析', command: '/底力分析' },
          { text: '📐 拟合 B50', command: '/fit50' }
        ])
      } catch (e: unknown) {
        return `生成热力图/趋势图失败：${formatMaimaiError(e)}`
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
            const output = buildClickableList(
              '找到多首匹配曲目，点击即可查询单曲成绩：',
              lookup.candidates.slice(0, 10).map(s => ({
                label: `#${s.id} ${s.title}`,
                command: `/minfo ${s.id}`,
              }))
            )
            return await sendMaimaiOutput(ctx, session, config, output, [
              { text: '📝 单曲成绩', command: '/minfo ' },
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
          [
            { text: '🌐 谱面统计', command: `/ginfo ${song.id}` },
            { text: '📋 曲目详情', command: `/id ${song.id}` },
            { text: '🏷️ 查别名', command: `/查看别名 ${song.id}` }
          ],
          [
            { text: '📈 分数线', command: `/分数线 紫${song.id} 100` },
            { text: '🎯 查B50', command: '/b50' }
          ]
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
            const diffPrefix = '绿黄红紫白'[levelIndex] || '紫'
            const output = buildClickableList(
              '找到多首匹配曲目，点击即可查询谱面统计：',
              lookup.candidates.slice(0, 10).map(s => ({
                label: `#${s.id} ${s.title}`,
                command: `/ginfo ${diffPrefix}${s.id}`,
              }))
            )
            return await sendMaimaiOutput(ctx, session, config, output, [
              { text: '🌐 谱面统计', command: '/ginfo ' },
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

        const diffChar = '绿黄红紫白'[levelIndex] || '紫'
        return await sendMaimaiOutput(ctx, session, config, info, [
          { text: '📝 单曲成绩', command: `/minfo ${song.id}` },
          { text: '📋 曲目详情', command: `/id ${song.id}` },
          { text: '📈 分数线', command: `/分数线 ${diffChar}${song.id} 100` },
          { text: '🏷️ 查别名', command: `/查看别名 ${song.id}` }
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
          { text: '📝 单曲成绩', command: `/minfo ${chartId}` },
          { text: '🌐 谱面统计', command: `/ginfo ${levelLabels[levelIndex]}${chartId}` },
          { text: '📋 曲目详情', command: `/id ${chartId}` }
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
