import { Renderer } from '../renderer'

/**
 * 将纯文本渲染为图片 HTML
 * 与原插件 text_to_image() 像素级一致：
 * - 字体: ShangguMonoSC-Regular.otf 24px
 * - 背景: 纯白 #ffffff
 * - 文字颜色: 纯黑 #000000
 * - padding: 10px
 * - 行间距(margin): 4px → line-height = font_bbox_height + 4px
 *   PIL getbbox 对 24px 字体返回约 24px 高度，所以 line-height ≈ 28px
 */
export function renderTextToImageHtml(text: string, renderer: Renderer): string {
  const lines = text.split('\n')
  const fontSize = 24
  const padding = 10
  const lineMargin = 4
  // PIL 中 b = getbbox 的 bottom ≈ fontSize，每行高度 = b + margin = 28
  const lineHeight = fontSize + lineMargin
  const height = lineHeight * lines.length + padding * 2

  const escapedLines = lines.map(l =>
    l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;')
  ).join('<br/>')

  // 计算最大宽度：原插件用 font.getbbox 逐行测量
  // 等宽字体中，半角字符宽度约 fontSize*0.6，全角约 fontSize*1.2
  // 但 HTML 渲染会自动适配，我们设置 white-space:nowrap + width:auto
  // 为了匹配原插件的 wa = max_width + padding*2，使用 inline-block + padding

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @font-face {
            font-family: 'ShangguMono';
            src: url('${renderer.getAssetUrl('ShangguMonoSC-Regular.otf')}');
          }
          body {
            margin: 0;
            padding: ${padding}px;
            background: #ffffff;
            display: inline-block;
            white-space: nowrap;
          }
          .text {
            font-family: 'ShangguMono', monospace;
            font-size: ${fontSize}px;
            line-height: ${lineHeight}px;
            color: #000000;
            white-space: pre;
          }
        </style>
      </head>
      <body><div class="text">${escapedLines}</div></body>
    </html>
  `
}
