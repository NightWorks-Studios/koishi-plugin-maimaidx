import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'
import { SONGS_PER_PAGE, diffs } from '../data/constants'

export function applySearchCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // 查歌（关键词搜索）
  ctx.command('maimai.search <keyword:text>', '查歌/search')
    .example('查歌 17s')
    .alias('查歌', 'search')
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

        // 多结果列表
        const total = result.length
        const showList = result.slice(0, SONGS_PER_PAGE)
        let msg = `为您找到 ${total} 首相关歌曲：\n`
        for (const s of showList) {
          const type = s.difficulties.dx.length > 0 ? 'DX' : 'SD'
          msg += `${s.id}. ${s.title} [${type}]\n`
        }
        if (total > SONGS_PER_PAGE) msg += `\n...共 ${total} 首，仅显示前 ${SONGS_PER_PAGE} 首。请缩小搜索范围或使用ID查歌。`

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: 'ID查歌', command: '/id ' },
          { text: '查询 B50', command: '/b50' }
        ])
      } catch (e: any) {
        return `查询出错：${e.message}`
      }
    })

  // ID 查歌
  ctx.command('maimai.id <id:number>', '通过 ID 查歌')
    .example('id 1145')
    .alias('id')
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
      } catch (e: any) {
        return `查询出错：${e.message}`
      }
    })

  // 随机一首
  ctx.command('maimai.random', '随机一首曲目并查询详情')
    .example('随歌')
    .alias('随歌', '随机一首歌')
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
      } catch (e: any) {
        return `随机抽歌失败：${e.message}`
      }
    })

  // 定数查歌
  ctx.command('maimai.dsSearch <range:text>', '按定数范围查歌')
    .alias('定数查歌')
    .usage('定数查歌 13.9-14.0')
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
        const results: { id: number, title: string, ds: number, diff: string }[] = []

        for (const song of allSongs) {
          const difficulties = song.difficulties.dx.length > 0 ? song.difficulties.dx : song.difficulties.standard
          for (let i = 0; i < difficulties.length; i++) {
            const d = difficulties[i]
            if (d.level_value >= ds1 && d.level_value <= ds2) {
              results.push({ id: song.id, title: song.title, ds: d.level_value, diff: diffs[i] })
            }
          }
        }

        if (results.length === 0) return '没有找到该定数范围内的乐曲。'

        results.sort((a, b) => a.ds - b.ds || a.id - b.id)
        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `定数 ${ds1}${ds1 !== ds2 ? `~${ds2}` : ''} 的乐曲 (共${results.length}首)：\n`
        for (const r of show) {
          msg += `${r.id}. ${r.title} [${r.diff}] ${r.ds}\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 首，仅显示前 ${SONGS_PER_PAGE} 首。`

        return msg
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // BPM 查歌
  ctx.command('maimai.bpmSearch <range:text>', '按 BPM 范围查歌')
    .alias('bpm查歌', 'BPM查歌')
    .usage('bpm查歌 200-250')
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

        return msg
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // 曲师查歌
  ctx.command('maimai.artistSearch <name:text>', '按曲师查歌')
    .alias('曲师查歌')
    .usage('曲师查歌 Camellia')
    .action(async ({ session }, name) => {
      if (!session || !name) return '请输入曲师名称'
      try {
        const songsClient = await client.songs()
        const results = await songsClient.by_artist(name.trim())
        if (!results || results.length === 0) return '没有找到该曲师的乐曲。'

        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `曲师「${name}」的乐曲 (共${results.length}首)：\n`
        for (const s of show) {
          msg += `${s.id}. ${s.title}\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 首，仅显示前 ${SONGS_PER_PAGE} 首。`

        return msg
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // 谱师查歌
  ctx.command('maimai.charterSearch <name:text>', '按谱师查歌')
    .alias('谱师查歌')
    .usage('谱师查歌 はっぴー')
    .action(async ({ session }, name) => {
      if (!session || !name) return '请输入谱师名称'
      try {
        const songsClient = await client.songs()
        const allSongs = await songsClient.get_all()
        const results: { id: number, title: string, diff: string, charter: string }[] = []

        for (const song of allSongs) {
          const difficulties = song.difficulties.dx.length > 0 ? song.difficulties.dx : song.difficulties.standard
          for (let i = 0; i < difficulties.length; i++) {
            const d = difficulties[i]
            if (d.note_designer && d.note_designer.toLowerCase().includes(name.toLowerCase())) {
              results.push({ id: song.id, title: song.title, diff: diffs[i], charter: d.note_designer })
            }
          }
        }

        if (results.length === 0) return '没有找到该谱师的谱面。'

        const show = results.slice(0, SONGS_PER_PAGE)
        let msg = `谱师「${name}」的谱面 (共${results.length}个)：\n`
        for (const r of show) {
          msg += `${r.id}. ${r.title} [${r.diff}] - ${r.charter}\n`
        }
        if (results.length > SONGS_PER_PAGE) msg += `\n...共 ${results.length} 个，仅显示前 ${SONGS_PER_PAGE} 个。`

        return msg
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })

  // 别名查歌
  ctx.command('maimai.aliasSearch <alias:text>', '通过别名查歌')
    .alias('别名查歌')
    .usage('别名查歌 <别名>')
    .action(async ({ session }, alias) => {
      if (!session || !alias) return '请输入别名'
      try {
        const songsClient = await client.songs()
        const results: any[] = await songsClient.by_alias(alias.trim()) as any
        if (!results || results.length === 0) return '没有找到使用该别名的歌曲。'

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

        return msg
      } catch (e: any) {
        return `查询失败: ${e.message}`
      }
    })
}
