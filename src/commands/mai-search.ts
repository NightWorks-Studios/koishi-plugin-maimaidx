import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher, formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { SONGS_PER_PAGE, diffs } from '../data/constants'
import { getChartGroups, getPrimaryDifficulties, searchSongsByAlias } from '../utils/song-lookup'

/**
 * 从搜索参数尾部解析可选页码，例如 "14.0-14.5 2" 或 "Jack 2 p2" / "Jack 2 -p 2"
 */
export function parsePagedQuery(input: string): { query: string; page: number; hasExplicitPage: boolean } {
  const trimmed = input.trim()
  const explicit = trimmed.match(/^(.*\S)\s+(?:p|-p\s+)(\d+)$/i)
  if (explicit && Number(explicit[2]) >= 1) {
    return { query: explicit[1].trim(), page: Number(explicit[2]), hasExplicitPage: true }
  }
  const m = trimmed.match(/^(.*\S)\s+(\d+)$/)
  if (m && Number(m[2]) >= 1) {
    return { query: m[1].trim(), page: Number(m[2]), hasExplicitPage: false }
  }
  return { query: trimmed, page: 1, hasExplicitPage: false }
}

function slicePage<T>(items: T[], page: number, pageSize = SONGS_PER_PAGE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * pageSize
  return {
    pageItems: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
  }
}

export function applySearchCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 查歌（关键词搜索，支持分页）
  ctx.command('maimai.search <keyword:text>', '通过关键词搜索歌曲（支持尾部页码分页）')
    .example('查歌 Oshama —— 按曲名关键词搜索')
    .example('查歌 猫猫 2 —— 查看第 2 页结果')
    .alias('查歌', 'search')
    .usage('输入歌曲名称、别名或关键词进行模糊搜索。单一结果直接显示详情，多结果显示分页列表。')
    .action(async ({ session }, keyword) => {
      if (!session) return
      if (!keyword) return '请输入需要查询的歌曲名称或别名。'
      try {
        const rawTrimmed = keyword.trim()
        const parsed = parsePagedQuery(rawTrimmed)
        const songsClient = await client.songs()
        let query = parsed.query
        let page = parsed.page
        let result = !parsed.hasExplicitPage && parsed.page > 1
          ? await songsClient.by_keywords(rawTrimmed)
          : []
        if (result && result.length > 0) {
          query = rawTrimmed
          page = 1
        } else {
          result = await songsClient.by_keywords(query)
        }
        if (!result || result.length === 0) return '没有找到相关的歌曲！'

        if (result.length === 1) {
          const imageNode = await renderer.renderSongInfo(result[0])
          return await sendMaimaiOutput(ctx, session, config, imageNode, [
            { text: '查询 B50', command: '/b50' },
            { text: '随机抽歌', command: '/随歌' },
            { text: '查曲', command: '/查歌 ' }
          ])
        }

        const { pageItems, page: curPage, totalPages } = slicePage(result, page)
        let msg = `为您找到 ${result.length} 首相关歌曲（第 ${curPage}/${totalPages} 页）：\n`
        for (const s of pageItems) {
          const { label } = getPrimaryDifficulties(s)
          msg += `${s.id}. ${s.title} [${label}]\n`
        }
        if (totalPages > 1) msg += `\n发送「查歌 ${query} <页码>」翻页，或使用「id <曲目ID>」查看详情。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          ...(curPage > 1 ? [{ text: '上一页', command: `/查歌 ${query} ${curPage - 1}` }] : []),
          ...(curPage < totalPages ? [{ text: '下一页', command: `/查歌 ${query} ${curPage + 1}` }] : []),
          { text: 'ID查歌', command: '/id ' },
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

  // 定数查歌（遍历 SD 与 DX 全部谱面，支持分页）
  ctx.command('maimai.dsSearch <range:text>', '按定数或定数范围查找歌曲（支持分页）')
    .alias('定数查歌')
    .usage('输入单个定数或定数范围（用-连接），可选尾部页码，列出所有符合条件的谱面。')
    .example('定数查歌 14 —— 查所有定数为14.0的谱面')
    .example('定数查歌 13.9-14.1 2 —— 查定数13.9~14.1第2页')
    .action(async ({ session }, rawRange) => {
      if (!session || !rawRange) return '请输入定数范围，例如：定数查歌 13.9-14.0 或 定数查歌 14'
      try {
        const { query: range, page } = parsePagedQuery(rawRange)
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
        const { pageItems, page: curPage, totalPages } = slicePage(results, page)
        let msg = `定数 ${ds1}${ds1 !== ds2 ? `~${ds2}` : ''} 的乐曲 (共${results.length}首，第 ${curPage}/${totalPages} 页)：\n`
        for (const r of pageItems) {
          msg += `${r.id}. ${r.title} [${r.type} ${r.diff}] ${r.ds}\n`
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          ...(curPage > 1 ? [{ text: '上一页', command: `/定数查歌 ${range} ${curPage - 1}` }] : []),
          ...(curPage < totalPages ? [{ text: '下一页', command: `/定数查歌 ${range} ${curPage + 1}` }] : []),
          { text: '🔍 ID查歌', command: '/id ' },
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // BPM 查歌（支持分页）
  ctx.command('maimai.bpmSearch <range:text>', '按 BPM 或 BPM 范围查找歌曲（支持分页）')
    .alias('bpm查歌', 'BPM查歌')
    .usage('输入单个BPM或BPM范围（用-连接），可选尾部页码。')
    .example('bpm查歌 222')
    .example('bpm查歌 200-250 2')
    .action(async ({ session }, rawRange) => {
      if (!session || !rawRange) return '请输入BPM范围，例如：bpm查歌 200-250'
      try {
        const { query: range, page } = parsePagedQuery(rawRange)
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

        const { pageItems, page: curPage, totalPages } = slicePage(results, page)
        let msg = `BPM ${bpm1}~${bpm2} 的乐曲 (共${results.length}首，第 ${curPage}/${totalPages} 页)：\n`
        for (const s of pageItems) {
          msg += `${s.id}. ${s.title} (BPM ${s.bpm})\n`
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          ...(curPage > 1 ? [{ text: '上一页', command: `/bpm查歌 ${range} ${curPage - 1}` }] : []),
          ...(curPage < totalPages ? [{ text: '下一页', command: `/bpm查歌 ${range} ${curPage + 1}` }] : []),
          { text: '🔍 ID查歌', command: '/id ' },
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 曲师查歌（支持部分匹配与分页）
  ctx.command('maimai.artistSearch <name:text>', '按曲师（作曲者）名称查找歌曲（支持分页）')
    .alias('曲师查歌')
    .usage('输入曲师名称（支持部分匹配）与可选页码，列出该曲师的所有歌曲。')
    .example('曲师查歌 Camellia')
    .example('曲师查歌 t+pazolite 2')
    .action(async ({ session }, rawName) => {
      if (!session || !rawName) return '请输入曲师名称'
      try {
        const rawTrimmed = rawName.trim()
        const parsed = parsePagedQuery(rawTrimmed)
        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        let name = parsed.query
        let page = parsed.page
        let results = !parsed.hasExplicitPage && parsed.page > 1
          ? allSongs.filter(s => s.artist && s.artist.toLowerCase().includes(rawTrimmed.toLowerCase()))
          : []
        if (results.length > 0) {
          name = rawTrimmed
          page = 1
        } else {
          const lower = name.toLowerCase()
          results = allSongs.filter(s => s.artist && s.artist.toLowerCase().includes(lower))
        }
        if (results.length === 0) return '没有找到该曲师的乐曲。'

        const { pageItems, page: curPage, totalPages } = slicePage(results, page)
        let msg = `曲师「${name}」的乐曲 (共${results.length}首，第 ${curPage}/${totalPages} 页)：\n`
        for (const s of pageItems) {
          msg += `${s.id}. ${s.title} - ${s.artist}\n`
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          ...(curPage > 1 ? [{ text: '上一页', command: `/曲师查歌 ${name} ${curPage - 1}` }] : []),
          ...(curPage < totalPages ? [{ text: '下一页', command: `/曲师查歌 ${name} ${curPage + 1}` }] : []),
          { text: '🔍 ID查歌', command: '/id ' },
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 谱师查歌（遍历 SD 与 DX 全部谱面，支持分页）
  ctx.command('maimai.charterSearch <name:text>', '按谱师（谱面设计者）名称查找谱面（支持分页）')
    .alias('谱师查歌')
    .usage('输入谱师名称（支持部分匹配）与可选页码，列出该谱师设计的所有谱面。')
    .example('谱师查歌 はっぴー')
    .example('谱师查歌 Jack 2')
    .action(async ({ session }, rawName) => {
      if (!session || !rawName) return '请输入谱师名称'
      try {
        const rawTrimmed = rawName.trim()
        const parsed = parsePagedQuery(rawTrimmed)
        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const collectCharts = (needle: string) => {
          const lower = needle.toLowerCase()
          const matched: { id: number; title: string; diff: string; type: string; charter: string }[] = []
          for (const song of allSongs) {
            for (const group of getChartGroups(song)) {
              for (let i = 0; i < group.list.length; i++) {
                const d = group.list[i]
                if (d.note_designer && d.note_designer.toLowerCase().includes(lower)) {
                  matched.push({ id: song.id, title: song.title, diff: diffs[i] || String(i), type: group.label, charter: d.note_designer })
                }
              }
            }
          }
          return matched
        }
        let name = parsed.query
        let page = parsed.page
        let results = !parsed.hasExplicitPage && parsed.page > 1 ? collectCharts(rawTrimmed) : []
        if (results.length > 0) {
          name = rawTrimmed
          page = 1
        } else {
          results = collectCharts(name)
        }

        if (results.length === 0) return '没有找到该谱师的谱面。'

        const { pageItems, page: curPage, totalPages } = slicePage(results, page)
        let msg = `谱师「${name}」的谱面 (共${results.length}个，第 ${curPage}/${totalPages} 页)：\n`
        for (const r of pageItems) {
          msg += `${r.id}. ${r.title} [${r.type} ${r.diff}] - ${r.charter}\n`
        }

        return await sendMaimaiOutput(ctx, session, config, msg, [
          ...(curPage > 1 ? [{ text: '上一页', command: `/谱师查歌 ${name} ${curPage - 1}` }] : []),
          ...(curPage < totalPages ? [{ text: '下一页', command: `/谱师查歌 ${name} ${curPage + 1}` }] : []),
          { text: '🔍 ID查歌', command: '/id ' },
        ])
      } catch (e: unknown) {
        return `查询失败：${formatMaimaiError(e)}`
      }
    })

  // 别名查歌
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
