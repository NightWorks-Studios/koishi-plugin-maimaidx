import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient } from 'maimai.js'
import { Renderer } from '../renderer'
import { sendMaimaiOutput } from '../utils/qq'

export function applyAliasCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer) {
  // 查看别名
  ctx.command('maimai.alias <keyword:text>', '查看歌曲的所有别名')
    .alias('查看别名', '歌曲别名')
    .usage('查看别名 <曲目ID或曲名>')
    .action(async ({ session }, keyword) => {
      if (!session || !keyword) return '请输入曲目ID或曲名'
      try {
        const songsClient = await client.songs()
        let song: any = null

        if (/^\d+$/.test(keyword.trim())) {
          song = await songsClient.by_id(Number(keyword.trim()))
        }
        if (!song) song = await songsClient.by_title(keyword.trim())
        if (!song) {
          const aliasList: any[] = await songsClient.by_alias(keyword.trim()) as any
          if (aliasList && aliasList.length === 1) song = aliasList[0]
          else if (aliasList && aliasList.length > 1) {
            let msg = '找到多首匹配歌曲，请使用ID查询：\n'
            for (const s of aliasList.slice(0, 10)) msg += `${s.id}. ${s.title}\n`
            return msg.trim()
          }
        }

        if (!song) return '未找到曲目'

        // 获取别名列表
        const aliases = song.aliases || []
        if (aliases.length === 0) return `${song.title} (ID: ${song.id}) 暂无别名记录。`

        let msg = `${song.title} (ID: ${song.id}) 的别名：\n`
        msg += aliases.join('、')

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '查歌', command: `/查歌 ${song.title}` },
          { text: 'minfo', command: `/minfo ${song.id}` }
        ])
      } catch (e: any) {
        return `查询别名失败: ${e.message}`
      }
    })

  // 别名推送开关
  ctx.command('maimai.aliasPush <action:string>', '开启/关闭本群别名推送', { authority: 2 })
    .alias('别名推送')
    .action(async ({ session }, action) => {
      if (!session || !session.guildId) return '此命令仅在群聊中可用'
      const key = `${session.platform}:${session.guildId}`

      if (action === '开启' || action === 'on') {
        await ctx.database.upsert('maimaidx_alias_switch', [{ groupId: key, enabled: true }])
        return '本群别名推送已开启'
      } else if (action === '关闭' || action === 'off') {
        await ctx.database.upsert('maimaidx_alias_switch', [{ groupId: key, enabled: false }])
        return '本群别名推送已关闭'
      }
      return '请输入：别名推送 开启/关闭'
    })
}
