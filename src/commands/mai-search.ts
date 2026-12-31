import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher, formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { SONGS_PER_PAGE, diffs } from '../data/constants'
import { getChartGroups, getPrimaryDifficulties, searchSongsByAlias } from '../utils/song-lookup'

export function applySearchCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 查歌（关键词搜索）
  ctx.command('maimai.search <keyword:text>', '通过关键词搜索歌曲')
    .example('查歌 Oshama —— 按曲名关键词搜索')
    .example('查歌 猫猫 —— 支持别名/部分匹配')
    .alias('查歌', 'search')
    .usage('输入歌曲名称、别名或关键词进行模糊搜索。单一结果直接显示详情，多结果显示列表。')
    .action(async ({ session }, keyword) => {
      if (!session) return
      if (!keyword) return '请输入需要查询的歌曲名称或别名。'
      try {
        const songsClient = await client.songs()
        const result = await songsClient.by_keywords(keyword)
        if (!result || result.length === 0) return '没有找到相关的歌曲！'

        if (result.length === 1) {
          const imageNode = await renderer.renderSongInfo(result[0])
          return await sendMaimaiOutput(ctx, session, config, imageNode, [
            { text: '查询 B50', command: '/b50' },
            { text: '随机抽歌', command: '/随歌' },
            { text: '查曲', command: '/查歌 ' }
          ])
        }

        const total = result.length
        const showList = result.slice(0, SONGS_PER_PAGE)
        let msg = `为您找到 ${total} 首相关歌曲：\n`
        for (const s of showList) {
          const { label } = getPrimaryDifficulties(s)
          msg += `${s.id}. ${s.title} [${label}]\n`
        }
        if (total > SONGS_PER_PAGE) msg += `\n...共 ${total} 首，仅显示前 ${SONGS_PER_PAGE} 首。请缩小搜索范围或使用ID查歌。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: 'ID查歌', command: '/id ' },
          { text: '查询 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询出错：${formatMaimaiError(e)}`
      }
    })

  // ID 查歌
  ctx.command('maimai.id <id:number>', '通过歌曲 ID 查看详情')
    .example('id 834 —— 查看ID为834的歌曲详情')
    .example('id 11451 —— 支持DX谱ID')
    .alias('id')
    .usage('输入歌曲的数字ID，查看该曲目的完整信息（定数、BPM、曲师、谱师等）。')
    .action(async ({ session }, id) => {
      if (!session) return
      if (!id) return '请输入合法的歌曲 ID。'
      try {
        const songsClient = await client.songs()
        const song = await songsClient.by_id(id)
        if (!song) return `没有找到 ID 为 ${id} 的歌曲。`
        const imageNode = await renderer.renderSongInfo(song)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: 'minfo', command: `/minfo ${id}` },
          { text: 'ginfo', command: `/ginfo ${id}` },
          { text: '随机抽歌', command: '/随歌' }
        ])
      } catch (e: unknown) {
        return `查询出错：${formatMaimaiError(e)}`
      }
    })

  // 随机一首
  ctx.command('maimai.random', '从全曲库随机抽取一首并显示详情')
    .example('随歌')
    .alias('随歌', '随机一首歌')
    .usage('从全部歌曲中随机抽取一首，显示完整曲目信息。如需按条件随机请使用「来个」命令。')
    .action(async ({ session }) => {
      if (!session) return
      try {
        const songsClient = await client.songs()
        const list = await songsClient.get_all()
        if (!list || list.length === 0) return '歌曲列表为空，请稍后重试。'
        const randomSong = list[Math.floor(Math.random() * list.length)]
        const imageNode = await renderer.renderSongInfo(randomSong)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '再来一首', command: '/随歌' },
          { text: '查询 B50', command: '/b50' },
          { text: '查曲', command: '/查歌 ' }
        ])
      } catch (e: unknown) {
        return `随机抽歌失败：${formatMaimaiError(e)}`
      }
    })

  // 定数查歌（遍历 SD 与 DX 全部谱面）
  ctx.command('maimai.dsSearch <range:text>', '按定数或定数范围查找歌曲')
    .alias('定数查歌')
    .usage('输入单个定数或定数范围（用-连接），列出所有符合条件的谱面。')
    .example('定数查歌 14 —— 查所有定数为14.0的谱面')
    .example('定数查歌 13.9-14.1 —— 查定数13.9~14.1的谱面')
    .action(async ({ session }, range) => {
      if (!session || !range) return '请输入定数范围，例如：定数查歌 13.9-14.0 或 定数查歌 14'
      try {
        let ds1: number, ds2: number
        if (range.includes('-')) {
          const parts = range.split('-')
          ds1 = parseFloat(parts[0])
          ds2 = parseFloat(parts[1])
        } else {
          ds1 = ds2 = parseFloat(range)
        }
        if (isNaN(ds1) || isNaN(ds2)) return '定数格式错误'
        if (ds1 > ds2) [ds1, ds2] = [ds2, ds1]

        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const results: { id: number; title: string; ds: number; diff: string; type: string }[] = []

        for (const song of allSongs) {
          for (const group of getChartGroups(song)) {
            for (let i = 0; i < group.list.length; i++) {
              const d = group.list[i]
              if (d.level_value >= ds1 && d.level_value <= ds2) {
                results.push({ id: song.id, title: song.title, ds: d.level_value, diff: diffs[i] || String(i), type: group.label })
              }
            }
          }
        }

        if (results.length === 0) return '没有找到该定数范围内的乐曲。'

        results.sort((a, b) => a.ds - b.ds || a.id - b.id)
        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `定数 ${ds1}${ds1 !== ds2 ? `~${ds2}` : ''} 的乐曲 (共${results.length}首)：\n`
        for (const r of show) {
          msg += `${r.id}. ${r.title} [${r.type} ${r.diff}] ${r.ds}\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 首，仅显示前 ${SONGS_PER_PAGE} 首。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '🔍 ID查歌', command: '/id ' },
          { text: '🎯 B50', command: '/b50' },
          { text: '🎲 随机抽歌', command: '/随歌' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // BPM 查歌
  ctx.command('maimai.bpmSearch <range:text>', '按 BPM 或 BPM 范围查找歌曲')
    .alias('bpm查歌', 'BPM查歌')
    .usage('输入单个BPM或BPM范围（用-连接），列出所有符合条件的歌曲。')
    .example('bpm查歌 222 —— 查BPM为222的歌曲')
    .example('bpm查歌 200-250 —— 查BPM在200~250之间的歌曲')
    .action(async ({ session }, range) => {
      if (!session || !range) return '请输入BPM范围，例如：bpm查歌 200-250'
      try {
        let bpm1: number, bpm2: number
        if (range.includes('-')) {
          const parts = range.split('-')
          bpm1 = parseInt(parts[0])
          bpm2 = parseInt(parts[1])
        } else {
          bpm1 = bpm2 = parseInt(range)
        }
        if (isNaN(bpm1) || isNaN(bpm2)) return 'BPM格式错误'
        if (bpm1 > bpm2) [bpm1, bpm2] = [bpm2, bpm1]

        const songsClient = await client.songs()
        const results = await songsClient.by_bpm(bpm1, bpm2)
        if (!results || results.length === 0) return '没有找到该BPM范围内的乐曲。'

        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `BPM ${bpm1}~${bpm2} 的乐曲 (共${results.length}首)：\n`
        for (const s of show) {
          msg += `${s.id}. ${s.title} (BPM ${s.bpm})\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 首，仅显示前 ${SONGS_PER_PAGE} 首。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '🔍 ID查歌', command: '/id ' },
          { text: '🎵 定数查歌', command: '/定数查歌 ' },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 曲师查歌（修复部分匹配：maimai.js by_artist 为精确匹配，改为不区分大小写部分匹配）
  ctx.command('maimai.artistSearch <name:text>', '按曲师（作曲者）名称查找歌曲')
    .alias('曲师查歌')
    .usage('输入曲师名称（支持部分匹配），列出该曲师的所有歌曲。')
    .example('曲师查歌 Camellia')
    .example('曲师查歌 t+pazolite')
    .action(async ({ session }, name) => {
      if (!session || !name) return '请输入曲师名称'
      try {
        const songsClient = await client.songs()
        const lower = name.trim().toLowerCase()
        const allSongs = await songsClient.get_all()
        const results = allSongs.filter(s => s.artist && s.artist.toLowerCase().includes(lower))
        if (results.length === 0) return '没有找到该曲师的乐曲。'

        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `曲师「${name}」的乐曲 (共${results.length}首)：\n`
        for (const s of show) {
          msg += `${s.id}. ${s.title} - ${s.artist}\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 首，仅显示前 ${SONGS_PER_PAGE} 首。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '🔍 ID查歌', command: '/id ' },
          { text: '🎵 BPM查歌', command: '/bpm查歌 ' },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 谱师查歌（遍历 SD 与 DX 全部谱面）
  ctx.command('maimai.charterSearch <name:text>', '按谱师（谱面设计者）名称查找谱面')
    .alias('谱师查歌')
    .usage('输入谱师名称（支持部分匹配），列出该谱师设计的所有谱面。')
    .example('谱师查歌 はっぴー')
    .example('谱师查歌 Jack')
    .action(async ({ session }, name) => {
      if (!session || !name) return '请输入谱师名称'
      try {
        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const lower = name.trim().toLowerCase()
        const results: { id: number; title: string; diff: string; type: string; charter: string }[] = []

        for (const song of allSongs) {
          for (const group of getChartGroups(song)) {
            for (let i = 0; i < group.list.length; i++) {
              const d = group.list[i]
              if (d.note_designer && d.note_designer.toLowerCase().includes(lower)) {
                results.push({ id: song.id, title: song.title, diff: diffs[i] || String(i), type: group.label, charter: d.note_designer })
              }
            }
          }
        }

        if (results.length === 0) return '没有找到该谱师的谱面。'

        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `谱师「${name}」的谱面 (共${results.length}个)：\n`
        for (const r of show) {
          msg += `${r.id}. ${r.title} [${r.type} ${r.diff}] - ${r.charter}\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 个，仅显示前 ${SONGS_PER_PAGE} 个。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '🔍 ID查歌', command: '/id ' },
          { text: '🎵 曲师查歌', command: '/曲师查歌 ' },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 别名查歌（修复 maimai.js 2.0 by_alias 返回 Song | undefined）
  ctx.command('maimai.aliasSearch <alias:text>', '通过歌曲别名反查歌曲')
    .alias('别名查歌')
    .usage('输入一个别名，查找使用该别名的歌曲。单一结果直接显示详情，多结果显示列表。')
    .example('别名查歌 猫猫舞')
    .example('别名查歌 大蛇')
    .action(async ({ session }, alias) => {
      if (!session || !alias) return '请输入别名'
      try {
        const songsClient = await client.songs()
        const results = await searchSongsByAlias(songsClient, alias)
        if (results.length === 0) return '没有找到使用该别名的歌曲。'

        if (results.length === 1) {
          const imageNode = await renderer.renderSongInfo(results[0])
          return await sendMaimaiOutput(ctx, session, config, imageNode, [
            { text: 'minfo', command: `/minfo ${results[0].id}` },
            { text: '查询 B50', command: '/b50' }
          ])
        }

        let msg = `别名「${alias}」匹配到 ${results.length} 首歌曲：\n`
        for (const s of results.slice(0, 10)) {
          msg += `${s.id}. ${s.title}\n`
        }
        if (results.length > 10) msg += `\n...共 ${results.length} 首`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '🔍 ID查歌', command: '/id ' },
          { text: '📝 查看别名', command: '/查看别名 ' },
          { text: '🎯 B50', command: '/b50' }
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })
}
