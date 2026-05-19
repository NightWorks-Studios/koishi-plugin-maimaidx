import { Context, Session, h } from 'koishi'
import { Config } from '../config'

export interface MdCommand {
  text: string
  command: string
}

/**
 * 统一的 maimai 消息输出函数
 * 支持三种 imageNode 类型：
 * - h element (图片元素，如 h.image(buf))
 * - string (纯文本消息)
 * - 都会尝试走 QQ Markdown + 按钮
 * 
 * 额外参数 coverBuffer: 可选的附加图片 buffer（用于文本消息附带封面图）
 */
export async function sendMaimaiOutput(
  ctx: Context,
  session: Session,
  config: Config,
  imageNode: h | string,
  mdCommands: MdCommand[],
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

      if (typeof imageNode === 'string') {
        // 纯文本内容 → 转为 Markdown 文本
        mdContent = imageNode.replace(/\n/g, '\r')

        // 如果有附加封面图，上传并追加到 Markdown
        if (coverBuffer) {
          const entry = await tempService.create(coverBuffer)
          // 尝试解析图片尺寸（PNG）
          if (coverBuffer[0] === 0x89 && coverBuffer[1] === 0x50) {
            imgW = coverBuffer.readUInt32BE(16)
            imgH = coverBuffer.readUInt32BE(20)
          }
          mdContent += `\r![cover #${imgW}px #${imgH}px](${entry.url})`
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

      // 发送 Markdown + Keyboard
      if (mdContent && config.enableQQInlineCmd && mdCommands.length > 0) {
        const buttons = mdCommands.map((cmd, index) => ({
          id: String(index + 1),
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

        let sAny = session as any
        sAny['seq'] = sAny['seq'] || 0
        const payload: any = {
          msg_type: 2 as const,
          msg_id: session.messageId,
          msg_seq: ++sAny['seq'],
          content: 'MaimaiDX',
          markdown: { content: mdContent },
          keyboard: {
            content: {
              rows: [{ buttons }]
            }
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
        let sAny = session as any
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
  if (typeof imageNode === 'string') {
    // 纯文本
    if (coverBuffer && tempService) {
      try {
        const entry = await tempService.create(coverBuffer)
        await session.send(imageNode)
        return await session.send(h.image(entry.url))
      } catch {}
    }
    return await session.send(imageNode)
  } else {
    return await session.send(imageNode)
  }
}
