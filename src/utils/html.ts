/**
 * HTML 实体转义，防止曲名、谱师、玩家昵称、自定义水印等动态字段注入 HTML/XSS。
 */
export function escapeHtml(value: unknown): string {
  if (value === undefined || value === null) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
