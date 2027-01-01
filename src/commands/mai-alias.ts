import { Context } from 'koishi'
import { Config } from '../config'
import { MaimaiClient } from 'maimai.js'
import { Renderer } from '../renderer'
import { formatMaimaiError } from '../fetcher'
import { sendMaimaiOutput, buildClickableList } from '../utils/qq'
import { findSongByKeyword } from '../utils/song-lookup'

export function applyAliasCommands(ctx: Context, config: Config, client: MaimaiClient, renderer: Renderer) {
  // 查看别名
  ctx.command('maimai.alias <keyword:text>', '查看指定歌曲的所有已知别名')
    .alias('查看别名', '歌曲别名')
    .usage('输入曲目ID、曲名或别名，查看该歌曲在社区中的所有已知别名。')
    .example('查看别名 834')
    .example('查看别名 Oshama Scramble!')
    .action(async ({ session }, keyword) => {
      if (!session || !keyword) return '请输入曲目ID或曲名'
      try {
        const songsClient = await client.songs()
        const lookup = await findSongByKeyword(songsClient, keyword)
        if (!lookup.exact) {
          if (lookup.candidates.length > 1) {
            const output = buildClickableList(
              '找到多首匹配歌曲，点击或使用 ID 查询：',
              lookup.candidates.slice(0, 10).map(s => ({
                label: `#${s.id} ${s.title}`,
                command: `/查看别名 ${s.id}`,
              }))
            )
            return await sendMaimaiOutput(ctx, session, config, output, [
              { text: '🔍 ID查歌', command: '/id ' },
              { text: '🔎 查歌', command: '/查歌 ' }
            ])
          }
          return '未找到曲目'
        }

        const song = lookup.exact
        const aliases = song.aliases || []
        if (aliases.length === 0) return `${song.title} (ID: ${song.id}) 暂无别名记录。`

        let msg = `${song.title} (ID: ${song.id}) 的别名：\n`
        msg += aliases.join('、')

        return await sendMaimaiOutput(ctx, session, config, msg, [
          { text: '📋 曲目详情', command: `/id ${song.id}` },
          { text: '📝 单曲成绩', command: `/minfo ${song.id}` },
          { text: '🌐 谱面统计', command: `/ginfo ${song.id}` }
        ])
      } catch (e: unknown) {
        return `查询别名失败：${formatMaimaiError(e)}`
      }
    })

  // 别名推送开关
  ctx.command('maimai.aliasPush <action:string>', '开启或关闭本群新别名推送通知（管理员）', { authority: 2 })
    .alias('别名推送')
    .usage('群管理员命令（权限等级2）。开启后，当社区有新别名被添加时会推送到本群。')
    .example('别名推送 开启')
    .example('别名推送 关闭')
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
