import { Renderer } from '../renderer'

/**
 * 将纯文本渲染为图片 HTML（用于长文本列表输出）
 */
export function renderTextToImageHtml(text: string, renderer: Renderer): string {
  // 将文本按行分割，计算高度
  const lines = text.split('\n')
  const lineHeight = 28
  const padding = 40
  const height = lines.length * lineHeight + padding * 2 + 20

  const escapedLines = lines.map(l =>
    l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  ).join('<br/>')

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @font-face {
            font-family: 'SourceHanSans';
            src: url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}');
          }
          body {
            margin: 0;
            padding: ${padding}px;
            width: 800px;
            min-height: ${height}px;
            background: #f5f5f5;
            font-family: 'SourceHanSans', sans-serif;
            font-size: 20px;
            line-height: ${lineHeight}px;
            color: #333;
          }
        </style>
      </head>
      <body>${escapedLines}</body>
    </html>
  `
}
