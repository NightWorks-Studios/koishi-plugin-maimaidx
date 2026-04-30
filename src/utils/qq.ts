import { Context, Session, h } from 'koishi'
import { Config } from '../config'

export interface MdCommand {
  text: string
  command: string
}

export async function sendMaimaiOutput(ctx: Context, session: Session, config: Config, imageNode: h | string, mdCommands: MdCommand[]) {
  let tempUrl = ''
  let imgW = 800
  let imgH = 1000

  const tempService = (ctx as any).server?.temp || (ctx as any)['server.temp']

  // If using native qq md and has temp service, we parse the buffer and upload it
  if (session.platform === 'qq' && config.enableQQNativeMarkdown && tempService) {
    try {
      let buffer: Buffer | null = null;
      let elements = typeof imageNode === 'string' ? h.parse(imageNode) : [imageNode]
      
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
        // Parser JPEG header to find exact dimensions
        if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xd8) {
          let offset = 2;
          while (offset < buffer.length) {
            if (buffer[offset] !== 0xff) break;
            while (buffer[offset] === 0xff) offset++;
            const marker = buffer[offset];
            offset++;
            if (marker === 0xda || marker === 0xd9) break;
            const length = buffer.readUInt16BE(offset);
            if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
              imgH = buffer.readUInt16BE(offset + 3);
              imgW = buffer.readUInt16BE(offset + 5);
              break;
            }
            offset += length;
          }
        }
        // Actually generate the temp URL
        const entry = await tempService.create(buffer)
        tempUrl = entry.url
      }
    } catch (e) {
      ctx.logger('maimaidx').warn('Failed to upload config logic Temp File for QQ native markdown:', e)
    }
  }

  // If we couldn't make temp URL, fall back to standard koishi send
  if (!tempUrl) {
    return await session.send(imageNode)
  }

  // We have tempURL, so let's format QQ Markdown payload
  if (session.platform === 'qq' && config.enableQQNativeMarkdown && config.enableQQInlineCmd && mdCommands.length > 0) {
    const finalMd = `![image #${imgW}px #${imgH}px](${tempUrl})`
    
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
      content: 'MaimaiDX 查询结果',
      markdown: { content: finalMd },
      keyboard: {
        content: {
          rows: [ { buttons } ]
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
      ctx.logger('maimaidx').warn('Failed to send QQ Markdown interact buttons:', e.response?.data || e.message || e)
    }
  }

  // Fallback in case sending md failed
  return await session.send(imageNode)
}
