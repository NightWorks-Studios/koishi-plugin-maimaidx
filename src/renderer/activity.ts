import { RatingTrend, Score } from 'maimai.js'
import { Renderer } from '../renderer'
import { LxnsActivityData } from '../fetcher'
import { diffs, diffColors } from '../data/constants'
import { buildNativeThemeChrome } from './native-theme'
import { getRatingIcon, padRating } from './b50'
import { escapeHtml } from '../utils/html'

function formatDateKey(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseDateKey(key: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key.trim())
  if (!m) return null
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return Number.isNaN(dt.getTime()) ? null : dt
}

function computeStreaks(heatmap: Record<string, number>, anchorDate: Date): { longest: number; current: number } {
  const activeDates = Object.entries(heatmap)
    .filter(([, count]) => Number(count) > 0)
    .map(([k]) => parseDateKey(k))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime())

  if (activeDates.length === 0) return { longest: 0, current: 0 }

  let longest = 1
  let run = 1
  const DAY_MS = 86400_000
  for (let i = 1; i < activeDates.length; i++) {
    const diffDays = Math.round((activeDates[i].getTime() - activeDates[i - 1].getTime()) / DAY_MS)
    if (diffDays === 1) {
      run++
      if (run > longest) longest = run
    } else if (diffDays > 1) {
      run = 1
    }
  }

  const activeSet = new Set(activeDates.map(formatDateKey))
  let current = 0
  const cursor = new Date(anchorDate.getTime())
  // 若今天尚未出勤，从昨天开始倒推当前连续出勤
  if (!activeSet.has(formatDateKey(cursor))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }
  while (activeSet.has(formatDateKey(cursor))) {
    current++
    cursor.setUTCDate(cursor.getUTCDate() - 1)
  }

  return { longest, current }
}

function getHeatColor(count: number, maxCount: number): string {
  if (count <= 0) return '#e9edf7'
  if (maxCount <= 1) return '#5c6bc0'
  const ratio = count / maxCount
  if (ratio <= 0.25) return '#b9c4f8'
  if (ratio <= 0.5) return '#7f92eb'
  if (ratio <= 0.75) return '#5265d6'
  return '#2d3ba8'
}

function buildHeatmapSvg(heatmap: Record<string, number>, anchorDate: Date): {
  svg: string
  recent26wPlays: number
  recent26wDays: number
  maxDayPlays: number
} {
  const weeks = 26
  const cellSize = 31
  const gap = 5
  const step = cellSize + gap
  const leftPad = 38
  const topPad = 26

  // 对齐到包含 anchorDate 的当周周六（周日为 0，周六为 6）
  const endDate = new Date(anchorDate.getTime())
  const dayOfWeek = endDate.getUTCDay()
  endDate.setUTCDate(endDate.getUTCDate() + (6 - dayOfWeek))

  const startDate = new Date(endDate.getTime())
  startDate.setUTCDate(startDate.getUTCDate() - (weeks * 7 - 1))

  const cells: Array<{ col: number; row: number; dateKey: string; count: number; month: number }> = []
  let recent26wPlays = 0
  let recent26wDays = 0
  let maxDayPlays = 0

  for (let i = 0; i < weeks * 7; i++) {
    const dt = new Date(startDate.getTime())
    dt.setUTCDate(startDate.getUTCDate() + i)
    const dateKey = formatDateKey(dt)
    const isFuture = dt.getTime() > anchorDate.getTime()
    const count = isFuture ? -1 : Math.max(0, Number(heatmap[dateKey]) || 0)
    if (count > 0) {
      recent26wPlays += count
      recent26wDays++
      if (count > maxDayPlays) maxDayPlays = count
    }
    cells.push({
      col: Math.floor(i / 7),
      row: i % 7,
      dateKey,
      count,
      month: dt.getUTCMonth() + 1,
    })
  }

  const monthLabels: string[] = []
  let lastMonth = -1
  for (let col = 0; col < weeks; col++) {
    const firstCell = cells[col * 7]
    if (firstCell && firstCell.month !== lastMonth) {
      lastMonth = firstCell.month
      const x = leftPad + col * step
      monthLabels.push(`<text x="${x}" y="16" font-size="13" font-weight="700" fill="#636d9b">${firstCell.month}月</text>`)
    }
  }

  const dayLabels = [
    { row: 1, text: '一' },
    { row: 3, text: '三' },
    { row: 5, text: '五' },
  ].map(d => `<text x="14" y="${topPad + d.row * step + 21}" font-size="13" font-weight="700" fill="#636d9b">${d.text}</text>`)

  const rects = cells.map(c => {
    const x = leftPad + c.col * step
    const y = topPad + c.row * step
    const fill = c.count < 0 ? 'rgba(233,237,247,0.38)' : getHeatColor(c.count, maxDayPlays)
    const stroke = c.count < 0 ? 'none' : 'rgba(60, 74, 150, 0.08)'
    return `<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="6" ry="6" fill="${fill}" stroke="${stroke}" stroke-width="1" />`
  })

  const svgWidth = leftPad + weeks * step + 10
  const svgHeight = topPad + 7 * step + 8

  const svg = `
    <svg viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" height="${svgHeight}" xmlns="http://www.w3.org/2000/svg">
      ${monthLabels.join('')}
      ${dayLabels.join('')}
      ${rects.join('')}
    </svg>
  `
  return { svg, recent26wPlays, recent26wDays, maxDayPlays }
}

function buildTrendSvg(trend: RatingTrend[]): string {
  const sorted = [...trend]
    .filter(t => typeof t.total === 'number' && Number.isFinite(t.total))
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))

  if (sorted.length === 0) {
    return `<div class="empty-box">暂无 Rating 趋势记录（在落雪查分器持续上传成绩后会自动生成成长曲线）</div>`
  }

  if (sorted.length === 1) {
    const only = sorted[0]
    return `<div class="empty-box">当前仅有 1 条快照：<b>${Math.floor(only.total)}</b>（${escapeHtml(String(only.date || '').slice(0, 10) || '近期')}），继续游玩后即可绘制完整趋势曲线</div>`
  }

  const width = 1050
  const height = 240
  const padL = 68
  const padR = 28
  const padT = 24
  const padB = 38
  const plotW = width - padL - padR
  const plotH = height - padT - padB

  const values = sorted.map(t => Math.floor(t.total))
  const rawMin = Math.min(...values)
  const rawMax = Math.max(...values)
  const span = Math.max(10, rawMax - rawMin)
  const minY = Math.max(0, Math.floor(rawMin - span * 0.12))
  const maxY = Math.ceil(rawMax + span * 0.12)
  const rangeY = Math.max(1, maxY - minY)

  const points = sorted.map((t, idx) => {
    const x = padL + (idx / (sorted.length - 1)) * plotW
    const y = padT + plotH - ((Math.floor(t.total) - minY) / rangeY) * plotH
    return { x, y, val: Math.floor(t.total), date: String(t.date || '').slice(0, 10) }
  })

  const polyPoints = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const areaPath = [
    `M ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)}`,
    ...points.map(p => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
    `L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)}`,
    'Z',
  ].join(' ')

  const gridLines: string[] = []
  for (let i = 0; i <= 3; i++) {
    const ratio = i / 3
    const y = padT + plotH - ratio * plotH
    const labelVal = Math.round(minY + ratio * rangeY)
    gridLines.push(`
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="rgba(92,107,192,0.16)" stroke-dasharray="4 4" />
      <text x="${padL - 10}" y="${(y + 5).toFixed(1)}" text-anchor="end" font-size="13" font-weight="700" fill="#636d9b">${labelVal}</text>
    `)
  }

  const tickCount = Math.min(6, points.length)
  const xTicks: string[] = []
  for (let i = 0; i < tickCount; i++) {
    const idx = tickCount === 1 ? 0 : Math.round((i * (points.length - 1)) / (tickCount - 1))
    const p = points[idx]
    const shortDate = p.date.length >= 10 ? p.date.slice(5, 10) : p.date
    xTicks.push(`<text x="${p.x.toFixed(1)}" y="${height - 10}" text-anchor="middle" font-size="13" font-weight="700" fill="#636d9b">${escapeHtml(shortDate)}</text>`)
  }

  const showDots = points.length <= 28
  const dotsHtml = showDots
    ? points.map(p => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="#ffffff" stroke="#4f5fd6" stroke-width="2.5" />`).join('')
    : ''

  const latest = points[points.length - 1]
  const latestLabelX = Math.min(width - padR - 4, Math.max(padL + 30, latest.x))

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5c6bc0" stop-opacity="0.34" />
          <stop offset="100%" stop-color="#5c6bc0" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      ${gridLines.join('')}
      <path d="${areaPath}" fill="url(#trendFill)" />
      <polyline points="${polyPoints}" fill="none" stroke="#4f5fd6" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" />
      ${dotsHtml}
      <circle cx="${latest.x.toFixed(1)}" cy="${latest.y.toFixed(1)}" r="6" fill="#ff7043" stroke="#ffffff" stroke-width="2.5" />
      <text x="${latestLabelX.toFixed(1)}" y="${Math.max(16, latest.y - 11).toFixed(1)}" text-anchor="end" font-size="13" font-weight="800" fill="#ff7043">${latest.val}</text>
      ${xTicks.join('')}
    </svg>
  `
}

/**
 * 渲染落雪游玩热力图与 Rating 趋势图
 */
export function renderActivityHtml(data: LxnsActivityData, renderer: Renderer): string {
  const player = data.player || {}
  const displayName = escapeHtml(player.nickname || player.name || 'Unknown')
  const heatmap = data.heatmap || {}
  const trend = data.trend || []
  const recentScores = (data.recentScores || []).slice(0, 6)
  const songTitleMap = data.songTitleMap || {}

  const native = buildNativeThemeChrome(renderer, 1200)
  const sortedTrend = [...trend]
    .filter(t => typeof t.total === 'number' && Number.isFinite(t.total))
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))

  const latestTrendRating = sortedTrend.length > 0 ? Math.floor(sortedTrend[sortedTrend.length - 1].total) : 0
  const safeRating = Math.max(0, Math.min(99999, Math.floor(Number(player.rating) || latestTrendRating || 0)))
  const ratingIconName = getRatingIcon(safeRating)
  const nativeRatingPlate = native.enabled && renderer.hasAsset(`mai/pic/${ratingIconName}`)
    ? `<div style="position:relative;width:186px;height:38px;margin-left:auto;">
        <img src="${renderer.getAssetUrl(`mai/pic/${ratingIconName}`)}" style="width:186px;height:38px;" />
        ${padRating(safeRating).split('').map((ch, idx) => `<img src="${renderer.getAssetUrl(`mai/pic/UI_NUM_Drating_${ch}.png`)}" style="position:absolute;left:${(93.81 + idx * 15.07).toFixed(2)}px;top:50%;transform:translate(-50%,-50%);width:15px;height:18px;" />`).join('')}
      </div>`
    : ''

  // 锚定日期：取今天与热力图最大日期中的较大者（兼容测试固定日期或时区）
  const nowUtc8 = new Date(Date.now() + 8 * 3600_000)
  let anchorDate = new Date(Date.UTC(nowUtc8.getUTCFullYear(), nowUtc8.getUTCMonth(), nowUtc8.getUTCDate()))
  for (const key of Object.keys(heatmap)) {
    const dt = parseDateKey(key)
    if (dt && dt.getTime() > anchorDate.getTime()) {
      anchorDate = dt
    }
  }

  const totalPlayDays = Object.values(heatmap).filter(v => Number(v) > 0).length
  const streaks = computeStreaks(heatmap, anchorDate)
  const heatmapResult = buildHeatmapSvg(heatmap, anchorDate)
  const trendSvg = buildTrendSvg(sortedTrend)

  let deltaDisplay = `${safeRating}`
  let deltaDesc = '暂无趋势对比快照'
  if (sortedTrend.length >= 2) {
    const first = Math.floor(sortedTrend[0].total)
    const last = Math.floor(sortedTrend[sortedTrend.length - 1].total)
    const diff = last - first
    deltaDisplay = diff > 0 ? `+${diff}` : `${diff}`
    deltaDesc = `区间 ${first} → ${last} (${sortedTrend.length} 次快照)`
  } else if (sortedTrend.length === 1) {
    deltaDisplay = `${Math.floor(sortedTrend[0].total)}`
    deltaDesc = `记录日期 ${escapeHtml(String(sortedTrend[0].date || '').slice(0, 10) || '-')}`
  }

  const recentSectionHtml = recentScores.length > 0
    ? `
      <div class="panel" style="margin-top: 18px;">
        <div class="panel-title">最近游玩记录（LXNS Recent）</div>
        <div class="recent-grid">
          ${recentScores.map((s: Score) => {
            const diffIdx = Math.max(0, Math.min(4, Number(s.level_index) || 0))
            const diffName = diffs[diffIdx] || 'Master'
            const diffBg = diffColors[diffIdx] || '#9e45e2'
            const title = (s as any).title || songTitleMap[s.id] || `曲目 #${s.id}`
            const achv = Number(s.achievements ?? 0).toFixed(4)
            const ra = Math.floor(Number(s.dx_rating) || 0)
            return `
              <div class="recent-item">
                <img src="${renderer.getCoverUrl(s.id)}" class="recent-cover" />
                <div class="recent-meta">
                  <div class="recent-title">${escapeHtml(title)}</div>
                  <div class="recent-sub">
                    <span class="diff-tag" style="background:${diffBg};">${escapeHtml(diffName)}</span>
                    <span>${achv}%</span>
                  </div>
                </div>
                <div class="recent-ra">${ra}</div>
              </div>
            `
          }).join('')}
        </div>
      </div>
    `
    : ''

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  ${native.fontCss}
  body {
    width: 1200px;
    padding: 32px 36px 26px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    ${native.bgStyle}
    color: #24294a;
    position: relative;
  }
  .wrap { position: relative; z-index: 2; }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 22px 28px;
    border-radius: 20px;
    background: rgba(255,255,255,0.92);
    box-shadow: 0 10px 28px rgba(64, 78, 165, 0.14);
    margin-bottom: 18px;
  }
  .title { font-size: 32px; font-weight: 800; color: #3641a6; }
  .sub { margin-top: 6px; font-size: 16px; color: #5b6590; }
  .rating-pill {
    padding: 12px 24px;
    border-radius: 16px;
    background: linear-gradient(135deg, #5c6bc0, #7e57c2, #42a5f5);
    color: #fff;
    text-align: right;
  }
  .rating-num { font-size: 34px; font-weight: 900; line-height: 1; }
  .rating-sub { margin-top: 4px; font-size: 13px; opacity: 0.95; }
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-bottom: 18px;
  }
  .kpi {
    background: rgba(255,255,255,0.92);
    border-radius: 16px;
    padding: 16px 20px;
    box-shadow: 0 6px 18px rgba(60, 74, 150, 0.08);
  }
  .kpi-label { font-size: 14px; font-weight: 700; color: #636d9b; }
  .kpi-val { margin-top: 6px; font-size: 30px; font-weight: 900; color: #2f3b9e; }
  .kpi-desc { margin-top: 6px; font-size: 13px; color: #69739c; }
  .panel {
    background: rgba(255,255,255,0.93);
    border-radius: 18px;
    padding: 20px 24px;
    box-shadow: 0 8px 22px rgba(60, 74, 150, 0.10);
  }
  .panel-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 14px;
  }
  .panel-title {
    font-size: 19px;
    font-weight: 800;
    color: #313c99;
    margin-bottom: 12px;
  }
  .panel-head .panel-title { margin-bottom: 0; }
  .legend {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 700;
    color: #636d9b;
  }
  .legend-cell {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    display: inline-block;
  }
  .empty-box {
    text-align: center;
    color: #6b74a0;
    padding: 48px 16px;
    font-size: 16px;
    font-weight: 600;
    background: rgba(236, 240, 255, 0.55);
    border-radius: 14px;
  }
  .recent-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }
  .recent-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 12px;
    background: rgba(242, 245, 255, 0.85);
    border: 1px solid rgba(92, 107, 192, 0.12);
  }
  .recent-cover {
    width: 48px;
    height: 48px;
    border-radius: 8px;
    object-fit: cover;
    flex-shrink: 0;
  }
  .recent-meta {
    flex: 1;
    min-width: 0;
  }
  .recent-title {
    font-size: 15px;
    font-weight: 800;
    color: #262e63;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .recent-sub {
    margin-top: 4px;
    font-size: 13px;
    color: #5b6590;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .diff-tag {
    color: #fff;
    font-size: 11px;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 6px;
  }
  .recent-ra {
    font-size: 20px;
    font-weight: 900;
    color: #3945a8;
    padding-left: 8px;
  }
</style>
</head>
<body>
  ${native.backdropHtml}
  ${native.logoHtml}
  ${native.charaHtml}
  <div class="wrap">
    <div class="header">
      <div>
        <div class="title">${displayName} 的游玩热力图与趋势</div>
        <div class="sub">落雪查分器（LXNS）近 26 周出勤记录 &amp; Rating 成长曲线</div>
      </div>
      ${nativeRatingPlate || `
        <div class="rating-pill">
          <div class="rating-num">${safeRating}</div>
          <div class="rating-sub">LXNS Rating</div>
        </div>
      `}
    </div>

    <div class="kpi-row">
      <div class="kpi">
        <div class="kpi-label">累计出勤天数</div>
        <div class="kpi-val">${totalPlayDays} 天</div>
        <div class="kpi-desc">近 26 周活跃 ${heatmapResult.recent26wDays} 天</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">近 26 周游玩</div>
        <div class="kpi-val">${heatmapResult.recent26wPlays} 次</div>
        <div class="kpi-desc">单日最高 ${heatmapResult.maxDayPlays} 次上传</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">最长连续出勤</div>
        <div class="kpi-val">${streaks.longest} 天</div>
        <div class="kpi-desc">当前连续出勤 ${streaks.current} 天</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Rating 变化</div>
        <div class="kpi-val">${deltaDisplay}</div>
        <div class="kpi-desc">${deltaDesc}</div>
      </div>
    </div>

    <div class="panel" style="margin-bottom: 18px;">
      <div class="panel-head">
        <div class="panel-title">近 26 周游玩热力图（182 天）</div>
        <div class="legend">
          <span>少</span>
          <span class="legend-cell" style="background:#e9edf7;"></span>
          <span class="legend-cell" style="background:#b9c4f8;"></span>
          <span class="legend-cell" style="background:#7f92eb;"></span>
          <span class="legend-cell" style="background:#5265d6;"></span>
          <span class="legend-cell" style="background:#2d3ba8;"></span>
          <span>多</span>
        </div>
      </div>
      ${heatmapResult.svg}
    </div>

    <div class="panel">
      <div class="panel-title">Rating 成长趋势曲线</div>
      ${trendSvg}
    </div>

    ${recentSectionHtml}
    ${native.footerHtml}
  </div>
</body>
</html>`
}
