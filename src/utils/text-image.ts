import { Renderer } from '../renderer'
import { escapeHtml } from './html'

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
  const lineHeight = fontSize + lineMargin

  const escapedLines = lines
    .map(l => escapeHtml(l).replace(/ /g, '&nbsp;'))
    .join('<br/>')

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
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
</html>`
}
