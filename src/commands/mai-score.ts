import { Context, h } from 'koishi'
import { Config } from '../config'
import { MaimaiClient, DivingFishProvider, PlayerIdentifier, DivingFishPlayer } from 'maimai.js'
import { Renderer } from '../renderer'
import { Fetcher } from '../fetcher'
import { sendMaimaiOutput } from '../utils/qq'

export function applyScoreCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer, fetcher: Fetcher) {
  // b50
  ctx.command('maimai.b50 [keyword:text]', '查询 b50 (best 50) 成绩')
    .usage('b50\nb50 <qq号>')
    .example('b50 12345678')
    .example('b50')
    .alias('b50', 'best50')
    .action(async ({ session }, keyword) => {
      if (!session) return
      try {
        let targetQQ: number | undefined;

        // 解析查询对象
        if (keyword) {
          targetQQ = Number(keyword.trim())
          if (isNaN(targetQQ)) {
             // 我们现在主要要求提供QQ号在全局源查询其他人。用户名查询受限于水鱼。
             // 暂不支持用户名的回退逻辑跨接口。
             return '在查询其他人时，必须使用QQ号进行查询！'
          }
        } 

        const { player, bests } = await fetcher.getBests(session, targetQQ)

        // 委托 renderer 进行 HTML -> 截图渲染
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


}
