import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, SongType } from 'maimai.js'
import { Renderer } from '../renderer'
import { sendMaimaiOutput } from '../utils/qq'

export function applySearchCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer) {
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
        
        // 获取到歌曲对象后，通过绘图引擎生成返回
        const song = result[0]
        const imageNode = await renderer.renderSongInfo(song)
        return await sendMaimaiOutput(ctx, session, config, imageNode, [
          { text: '查询 B50', command: '/b50' },
          { text: '随机抽歌', command: '/随歌' },
          { text: '查曲', command: '/查歌 ' }
        ])
      } catch (e: any) {
        return `查询出错：${e.message}`
      }
    })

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
          { text: '查询 B50', command: '/b50' },
          { text: '随机抽歌', command: '/随歌' },
          { text: '查曲', command: '/查歌 ' }
        ])
      } catch (e: any) {
        return `查询出错：${e.message}`
      }
    })

  ctx.command('maimai.random', '随机一首曲目并查询详情')
    .example('随歌')
    .alias('随歌', '随机一首歌')
    .action(async ({ session }) => {
      if (!session) return
      try {
        const songsClient = await client.songs()
        const list = await songsClient.get_all()
        if (!list || list.length === 0) return '歌曲列表为空，请稍微重试（可能后台还未从服务器下载完成）。'
        
        const randomIndex = Math.floor(Math.random() * list.length)
        const randomSong = list[randomIndex]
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
}
