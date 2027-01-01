import { Context, Session, h } from 'koishi'
import { Config } from '../config'

export interface MdCommand {
  text: string
  command: string
}

export type MdCommandRows = MdCommand[] | MdCommand[][]

export interface DualTextOutput {
  /** 标准平台（非 QQ 原生 Markdown）回退纯文本 */
  text: string
  /** QQ 原生 Markdown 文本（支持 mqqapi://aio/inlinecmd 等） */
  markdown: string
}

export type MaimaiOutput = h | string | DualTextOutput

export interface ClickableListItem {
  /** 链接可点击部分的文字，例如 `#264 Oshama Scramble!` */
  label: string
  /** 可选追加在链接后的非链接说明，例如 `[DX]` 或 `[SD Master] 14.0` */
  suffix?: string
  /** 点击后发送的完整命令，例如 `/id 264` */
  command: string
  reply?: boolean
  enter?: boolean
}

/**
 * 转义 Markdown 链接显示文本中的特殊字符，避免如 `[宴]Oshama (Remix)` 破坏 `[text](url)` 结构
 */
export function escapeMdLinkText(text: string): string {
  return text.replace(/([\\\[\]()*_~`>])/g, '\\$1')
}

/**
 * 对 QQ inlinecmd 参数执行 RFC 3986 编码（包含 `!'()*`）
 */
export function encodeQQInlineCmd(command: string): string {
  return encodeURIComponent(command).replace(/[!'()*]/g, c =>
    '%' + c.charCodeAt(0).toString(16).toUpperCase()
  )
}

/**
 * 生成 QQ 原生 Markdown 可点击命令链接
 */
export function qqInlineLink(label: string, command: string, reply = false, enter = true): string {
  const url = `mqqapi://aio/inlinecmd?command=${encodeQQInlineCmd(command)}&reply=${reply}&enter=${enter}`
  return `[${escapeMdLinkText(label)}](${url})`
}

/**
 * 将文本转换为 QQ 原生 Markdown 紧凑换行格式：
 * - 单换行 `\n` 转为 CommonMark 硬换行 `  \n`，避免 `\r` 被 QQ NT 渲染为双倍段间距
 * - 显式空行 `\n\n` 保持段落分隔
 */
export function formatQQMarkdownLines(content: string): string {
  return content
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n\n')
    .map(block => block.split('\n').join('  \n'))
    .join('\n\n')
}

/**
 * 构建双模态可点击列表：
 * - QQ 原生 Markdown 模式：每项渲染为可点击 `mqqapi://aio/inlinecmd` 链接，并用 `• ` 前缀避免 `834. 曲名` 被劫持为 `1. 2. 3.` 有序列表
 * - 标准平台回退模式：输出干净纯文本，不含 Markdown/URL 噪音
 */
export function buildClickableList(
  header: string,
  items: ClickableListItem[],
  footerText?: string,
  footerMd?: string
): DualTextOutput {
  const textLines = [header]
  const mdLines = [header]

  for (const item of items) {
    const suffix = item.suffix ? ` ${item.suffix}` : ''
    textLines.push(`• ${item.label}${suffix}`)
    mdLines.push(`• ${qqInlineLink(item.label, item.command, item.reply ?? false, item.enter ?? true)}${suffix}`)
  }

  if (footerText) {
    textLines.push('', footerText)
  }
  if (footerMd !== undefined) {
    if (footerMd) mdLines.push('', footerMd)
  } else if (footerText) {
    mdLines.push('', footerText)
  }

  return {
    text: textLines.join('\n'),
    markdown: mdLines.join('\n'),
  }
}

export function normalizeButtonRows(mdCommands: MdCommandRows): MdCommand[][] {
  if (!mdCommands || mdCommands.length === 0) return []
  const is2D = Array.isArray(mdCommands[0])
  const rawRows: MdCommand[][] = is2D
    ? (mdCommands as MdCommand[][])
    : [mdCommands as MdCommand[]]
  return rawRows
    .map(row => row.filter(Boolean))
    .filter(row => row.length > 0)
    .slice(0, 5)
}

function isDualTextOutput(output: MaimaiOutput): output is DualTextOutput {
  return typeof output === 'object' && output !== null && 'text' in output && 'markdown' in output
}

/**
 * 统一的 maimai 消息输出函数
 * 支持三种 output 类型：
 * - h element (图片元素，如 h.image(buf))
 * - string (纯文本消息)
 * - DualTextOutput ({ text, markdown } 双模态文本消息，QQ 原生 Markdown 使用 markdown，回退使用 text)
 *
 * mdCommands 支持一维数组（单行）或二维数组（多行键盘按钮）
 * 额外参数 coverBuffer: 可选的附加图片 buffer（用于文本消息附带封面图）
 */
export async function sendMaimaiOutput(
  ctx: Context,
  session: Session,
  config: Config,
  imageNode: MaimaiOutput,
  mdCommands: MdCommandRows,
  coverBuffer?: Buffer
) {
  const tempService = (ctx as any).server?.temp || (ctx as any)['server.temp']
  const isQQMd = session.platform === 'qq' && config.enableQQNativeMarkdown && tempService

  // === QQ 原生 Markdown 模式 ===
  if (isQQMd) {
    try {
      let mdContent = ''
      let imgW = 800
      let imgH = 1000

      if (typeof imageNode === 'string' || isDualTextOutput(imageNode)) {
        const rawMd = typeof imageNode === 'string' ? imageNode : imageNode.markdown
        mdContent = formatQQMarkdownLines(rawMd)

        // 如果有附加封面图，上传并追加到 Markdown
        if (coverBuffer) {
          const entry = await tempService.create(coverBuffer)
          // 尝试解析图片尺寸（PNG）
          if (coverBuffer[0] === 0x89 && coverBuffer[1] === 0x50) {
            imgW = coverBuffer.readUInt32BE(16)
            imgH = coverBuffer.readUInt32BE(20)
          }
          mdContent += `\n\n![cover #${imgW}px #${imgH}px](${entry.url})`
        }
      } else {
        // h element (图片) → 提取 buffer 上传
        let buffer: Buffer | null = null
        const elements = [imageNode]

        for (const el of elements) {
          if (el.type === 'img' || el.type === 'image') {
            const src = el.attrs?.src || el.attrs?.url
            if (Buffer.isBuffer(src)) {
              buffer = src
            } else if (src instanceof ArrayBuffer || src instanceof Uint8Array) {
              buffer = Buffer.from(src as any)
            } else if (typeof src === 'string' && src.startsWith('data:image/')) {
              const b64 = src.split('base64,')[1]
              buffer = Buffer.from(b64, 'base64')
            }
            break
          }
        }

        if (buffer) {
          // 解析 JPEG 尺寸
          if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xd8) {
            let offset = 2
            while (offset < buffer.length) {
              if (buffer[offset] !== 0xff) break
              while (buffer[offset] === 0xff) offset++
              const marker = buffer[offset]
              offset++
              if (marker === 0xda || marker === 0xd9) break
              const length = buffer.readUInt16BE(offset)
              if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
                imgH = buffer.readUInt16BE(offset + 3)
                imgW = buffer.readUInt16BE(offset + 5)
                break
              }
              offset += length
            }
          }
          const entry = await tempService.create(buffer)
          mdContent = `![image #${imgW}px #${imgH}px](${entry.url})`
        }
      }

      const buttonRows = normalizeButtonRows(mdCommands)

      // 发送 Markdown + Keyboard
      if (mdContent && config.enableQQInlineCmd && buttonRows.length > 0) {
        let btnSeq = 0
        const rows = buttonRows.map(row => ({
          buttons: row.slice(0, 5).map(cmd => ({
            id: String(++btnSeq),
            render_data: {
              label: cmd.text,
              visited_label: cmd.text,
              style: 1
            },
            action: {
              type: 2,
              permission: { type: 2 },
              data: cmd.command,
              reply: false,
              enter: !cmd.command.endsWith(' ')
            }
          }))
        }))

        const sAny = session as any
        sAny['seq'] = sAny['seq'] || 0
        const payload: any = {
          msg_type: 2 as const,
          msg_id: session.messageId,
          msg_seq: ++sAny['seq'],
          content: 'MaimaiDX',
          markdown: { content: mdContent },
          keyboard: {
            content: { rows }
          }
        }

        try {
          if (session.isDirect) {
            // @ts-ignore
            await session.qq?.sendPrivateMessage(session.channelId, payload)
          } else {
            // @ts-ignore
            await session.qq?.sendMessage(session.channelId, payload)
          }
          return
        } catch (e: any) {
          ctx.logger('maimaidx').warn('QQ Markdown send failed, falling back:', e.response?.data || e.message || e)
        }
      } else if (mdContent) {
        // 有 Markdown 内容但没有按钮，仍然尝试 Markdown 发送
        const sAny = session as any
        sAny['seq'] = sAny['seq'] || 0
        const payload: any = {
          msg_type: 2 as const,
          msg_id: session.messageId,
          msg_seq: ++sAny['seq'],
          content: 'MaimaiDX',
          markdown: { content: mdContent }
        }
        try {
          if (session.isDirect) {
            // @ts-ignore
            await session.qq?.sendPrivateMessage(session.channelId, payload)
          } else {
            // @ts-ignore
            await session.qq?.sendMessage(session.channelId, payload)
          }
          return
        } catch (e: any) {
          ctx.logger('maimaidx').warn('QQ Markdown (no buttons) send failed, falling back:', e.response?.data || e.message || e)
        }
      }
    } catch (e) {
      ctx.logger('maimaidx').warn('QQ Markdown pipeline error, falling back to standard send:', e)
    }
  }

  // === 回退：标准 Koishi 发送 ===
  if (typeof imageNode === 'string' || isDualTextOutput(imageNode)) {
    const plainText = typeof imageNode === 'string' ? imageNode : imageNode.text
    if (coverBuffer && tempService) {
      try {
        const entry = await tempService.create(coverBuffer)
        await session.send(plainText)
        return await session.send(h.image(entry.url))
      } catch {}
    }
    return await session.send(plainText)
  } else {
    return await session.send(imageNode)
  }
}
