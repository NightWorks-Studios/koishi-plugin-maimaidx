import { DivingFishRankingEntry } from 'maimai.js'
import { Renderer } from '../renderer'
import { buildNativeThemeChrome } from './native-theme'
import { escapeHtml } from '../utils/html'

export interface RankingRenderData {
  entries: DivingFishRankingEntry[]
  page: number
  totalPages: number
  startRank?: number
  totalPlayers: number
  highlightUsername?: string
}

/**
 * 渲染全服 Rating 排行榜图片（双列紧凑卡片，支持前三名奖牌与玩家高亮）
 */
export function renderRankingHtml(data: RankingRenderData, renderer: Renderer): string {
  const { entries, page, totalPages, startRank, totalPlayers, highlightUsername } = data
  const native = buildNativeThemeChrome(renderer, 1080)
  const highlightLower = highlightUsername?.trim().toLowerCase()

  const rowsHtml = entries.length > 0
    ? entries.map((entry, idx) => {
        const rank = (Number.isFinite(startRank) ? startRank! : (Math.max(1, page) - 1) * entries.length + 1) + idx
        const isTop1 = rank === 1
        const isTop2 = rank === 2
        const isTop3 = rank === 3
        const isMe = highlightLower && String(entry.username || '').trim().toLowerCase() === highlightLower
        const rankClass = isTop1 ? 'gold' : isTop2 ? 'silver' : isTop3 ? 'bronze' : ''

        return `
          <div class="item ${isMe ? 'me' : ''}">
            <div class="rank ${rankClass}">#${rank}</div>
            <div class="name">${escapeHtml(entry.username)}</div>
            <div class="ra">${entry.ra ?? 0}</div>
          </div>
        `
      }).join('')
    : '<div style="grid-column:1 / -1;text-align:center;padding:36px 0;color:#6c75a8;font-size:16px;font-weight:700;">暂无排行榜数据</div>'

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1080px;
    padding: 30px 34px 24px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(160deg, #6572f5 0%, #9abaff 40%, #d8f6ec 82%, #ffffff 100%);
    color: #24294a;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 26px;
    border-radius: 18px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 8px 24px rgba(60, 74, 150, 0.14);
    margin-bottom: 18px;
  }
  .title { font-size: 30px; font-weight: 800; color: #3641a6; }
  .sub { margin-top: 5px; font-size: 15px; color: #5b6590; }
  .page-pill {
    padding: 8px 18px;
    border-radius: 999px;
    background: #4e5bc0;
    color: #fff;
    font-size: 16px;
    font-weight: 800;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px 18px;
    background: rgba(255, 255, 255, 0.88);
    border-radius: 18px;
    padding: 18px 22px;
    box-shadow: 0 6px 20px rgba(60, 74, 150, 0.10);
  }
  .item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 14px;
    border-radius: 12px;
    background: #f5f7ff;
    border: 1px solid rgba(110, 125, 210, 0.16);
  }
  .item.me {
    background: #fff8e1;
    border-color: #ffb300;
  }
  .rank {
    min-width: 58px;
    text-align: center;
    padding: 3px 8px;
    border-radius: 8px;
    background: #e4e8fb;
    color: #3f4bb0;
    font-size: 14px;
    font-weight: 800;
  }
  .rank.gold { background: linear-gradient(135deg, #ffd54f, #ffb300); color: #5d3b00; }
  .rank.silver { background: linear-gradient(135deg, #e0e7ef, #b0bec5); color: #263238; }
  .rank.bronze { background: linear-gradient(135deg, #ffab91, #d87a4a); color: #4e220d; }
  .name {
    flex: 1;
    min-width: 0;
    font-size: 15px;
    font-weight: 700;
    color: #262e63;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ra {
    font-size: 17px;
    font-weight: 900;
    color: #525fc2;
  }
  .footer {
    margin-top: 16px;
    text-align: center;
    font-size: 14px;
    font-weight: 600;
    color: #5561b8;
  }
${native.fontCss}
</style>
</head>
<body class="${native.bgStyle}">
  ${native.backdropHtml}
  ${native.charaHtml}
  <div class="native-content">
  <div class="${native.enabled ? 'native-sky-header' : 'header'}" style="${native.enabled ? 'padding-right:158px;' : ''}">
    <div style="display:flex;align-items:center;gap:16px;">
      ${native.logoHtml}
    <div>
      <div class="title ${native.enabled ? 'native-title-stroke' : ''}">maimai DX 全服 Rating 排行榜</div>
      <div class="${native.enabled ? 'native-sub-pill' : 'sub'}">数据源：DivingFish · 全服共 ${totalPlayers.toLocaleString()} 名玩家</div>
    </div>
    </div>
    <div class="page-pill">第 ${page} / ${totalPages} 页</div>
  </div>
  <div class="grid">${rowsHtml}</div>
  ${native.footerHtml}
  </div>
</body>
</html>`
}
