import { DivingFishPlayer, LXNSPlayer, Player, PlayerBests, ScoreExtend } from 'maimai.js'
import { Renderer } from '../renderer'
import { computeRa, getFcRank } from '../data/constants'
import { buildNativeThemeChrome } from './native-theme'
import { getRatingIcon, padRating } from './b50'
import { escapeHtml } from '../utils/html'

function calcStats(scores: ScoreExtend[]) {
  if (scores.length === 0) return { avg: 0, max: 0, min: 0, avgDs: 0, avgAchv: 0 }
  const ratings = scores.map(s => Number(s.dx_rating) || 0)
  const dsList = scores.map(s => Number(s.level_value) || 0)
  const achvs = scores.map(s => Number(s.achievements) || 0)
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0)
  return {
    avg: Math.round(sum(ratings) / ratings.length),
    max: Math.max(...ratings),
    min: Math.min(...ratings),
    avgDs: Number((sum(dsList) / dsList.length).toFixed(2)),
    avgAchv: Number((sum(achvs) / achvs.length).toFixed(4)),
  }
}

/**
 * 渲染个人 B50 底力分析图
 */
export function renderAnalysisHtml(
  player: DivingFishPlayer | LXNSPlayer | Player,
  bests: PlayerBests,
  renderer: Renderer
): string {
  const displayName = escapeHtml((player as DivingFishPlayer).nickname || player.name || 'Unknown')
  const b35 = bests.scores_b35 || []
  const b15 = bests.scores_b15 || []
  const native = buildNativeThemeChrome(renderer, 1200)
  const safeRating = Math.max(0, Math.min(99999, Math.floor(Number(bests.rating) || 0)))
  const ratingIconName = getRatingIcon(safeRating)
  const nativeRatingPlate = native.enabled && renderer.hasAsset(`mai/pic/${ratingIconName}`)
    ? `<div style="position:relative;width:186px;height:38px;margin-left:auto;">
        <img src="${renderer.getAssetUrl(`mai/pic/${ratingIconName}`)}" style="width:186px;height:38px;" />
        ${padRating(safeRating).split('').map((ch, idx) => `<img src="${renderer.getAssetUrl(`mai/pic/UI_NUM_Drating_${ch}.png`)}" style="position:absolute;left:${(93.81 + idx * 15.07).toFixed(2)}px;top:50%;transform:translate(-50%,-50%);width:15px;height:18px;" />`).join('')}
      </div>`
    : ''
  const all = [...b35, ...b15]

  const s35 = calcStats(b35)
  const s15 = calcStats(b15)
  const sAll = calcStats(all)

  // 定数分布（按 level 分组）
  const levelBuckets = new Map<string, number>()
  for (const s of all) {
    const lv = s.level || Number(s.level_value ?? 0).toFixed(1)
    levelBuckets.set(lv, (levelBuckets.get(lv) || 0) + 1)
  }
  const sortedBuckets = [...levelBuckets.entries()].sort((a, b) => {
    const parse = (x: string) => parseFloat(x.replace('+', '.5')) || 0
    return parse(a[0]) - parse(b[0])
  })
  const maxBucket = Math.max(1, ...sortedBuckets.map(([, c]) => c))

  // 评级分布
  const rateCounts = { sssp: 0, sss: 0, ssp: 0, ss: 0, sp: 0, s: 0, other: 0 }
  let fcCount = 0
  let apCount = 0
  for (const s of all) {
    const a = Number(s.achievements) || 0
    if (a >= 100.5) rateCounts.sssp++
    else if (a >= 100) rateCounts.sss++
    else if (a >= 99.5) rateCounts.ssp++
    else if (a >= 99) rateCounts.ss++
    else if (a >= 98) rateCounts.sp++
    else if (a >= 97) rateCounts.s++
    else rateCounts.other++

    const fcRank = getFcRank(s.fc)
    if (fcRank >= 0) fcCount++
    if (fcRank >= 2) apCount++
  }

  // 推分地板建议：找到达到 (地板 + 1) 所需的 SSS+ 定数与 SSS 定数
  const recommendTarget = (floorRa: number) => {
    const targetRa = floorRa + 1
    const findMinDs = (achv: number) => {
      for (let ds = 10.0; ds <= 15.0; ds = Number((ds + 0.1).toFixed(1))) {
        if (computeRa(ds, achv) >= targetRa) return ds.toFixed(1)
      }
      return '15.0+'
    }
    return {
      targetRa,
      dsSSSp: findMinDs(100.5),
      dsSSS: findMinDs(100.0),
      dsSSp: findMinDs(99.5),
    }
  }
  const rec35 = b35.length > 0 ? recommendTarget(s35.min) : null
  const rec15 = b15.length > 0 ? recommendTarget(s15.min) : null

  const barsHtml = sortedBuckets.length > 0
    ? sortedBuckets.map(([lv, cnt]) => {
        const pct = Math.round((cnt / maxBucket) * 100)
        return `
          <div class="bar-col">
            <div class="bar-val">${cnt}</div>
            <div class="bar-track"><div class="bar-fill" style="height:${Math.max(pct, 8)}%;"></div></div>
            <div class="bar-lbl">${escapeHtml(lv)}</div>
          </div>
        `
      }).join('')
    : '<div style="width:100%;text-align:center;color:#7b84ad;align-self:center;font-weight:700;">暂无谱面数据</div>'

  const rateItems: Array<[string, number, string]> = [
    ['SSS+', rateCounts.sssp, '#ff7043'],
    ['SSS', rateCounts.sss, '#ffa726'],
    ['SS+', rateCounts.ssp, '#ffca28'],
    ['SS', rateCounts.ss, '#66bb6a'],
    ['S+', rateCounts.sp, '#42a5f5'],
    ['S 及以下', rateCounts.s + rateCounts.other, '#90a4ae'],
  ]
  const totalN = Math.max(1, all.length)
  const rateBarsHtml = rateItems.map(([label, cnt, col]) => {
    const pct = ((cnt / totalN) * 100).toFixed(1)
    return `
      <div class="rate-row">
        <div class="rate-label">${label}</div>
        <div class="rate-track"><div class="rate-fill" style="width:${pct}%;background:${col};"></div></div>
        <div class="rate-num">${cnt} 首 (${pct}%)</div>
      </div>
    `
  }).join('')

  // 最高单曲 & 地板单曲预览
  const sortedAll = [...all].sort((a, b) => (b.dx_rating || 0) - (a.dx_rating || 0))
  const top3 = sortedAll.slice(0, 3)

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    padding: 32px 36px 26px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(155deg, #6370f7 0%, #9cbcff 38%, #d4f5ea 82%, #ffffff 100%);
    color: #24294a;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 22px 28px;
    border-radius: 20px;
    background: rgba(255,255,255,0.92);
    box-shadow: 0 10px 28px rgba(64, 78, 165, 0.14);
    margin-bottom: 20px;
  }
  .title { font-size: 32px; font-weight: 800; color: #3641a6; }
  .sub { margin-top: 6px; font-size: 16px; color: #5b6590; }
  .rating-pill {
    padding: 12px 24px;
    border-radius: 16px;
    background: linear-gradient(135deg, #ff8a65, #ab47bc, #42a5f5);
    color: #fff;
    text-align: right;
  }
  .rating-num { font-size: 34px; font-weight: 900; line-height: 1; }
  .rating-sub { margin-top: 4px; font-size: 13px; opacity: 0.95; }
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-bottom: 20px;
  }
  .kpi {
    background: rgba(255,255,255,0.90);
    border-radius: 16px;
    padding: 16px 20px;
    box-shadow: 0 6px 18px rgba(60, 74, 150, 0.08);
  }
  .kpi-label { font-size: 14px; color: #67729e; font-weight: 700; }
  .kpi-val { margin-top: 6px; font-size: 28px; font-weight: 800; color: #2f3a8f; }
  .kpi-desc { margin-top: 4px; font-size: 13px; color: #707ba6; }
  .grid {
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    gap: 20px;
    margin-bottom: 20px;
  }
  .panel {
    background: rgba(255,255,255,0.92);
    border-radius: 18px;
    padding: 20px 24px;
    box-shadow: 0 6px 20px rgba(60, 74, 150, 0.08);
  }
  .panel-title {
    font-size: 19px;
    font-weight: 800;
    color: #3641a6;
    margin-bottom: 16px;
  }
  .bars {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    height: 190px;
    padding-top: 12px;
  }
  .bar-col {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    height: 100%;
  }
  .bar-val { font-size: 13px; font-weight: 800; color: #4753b5; margin-bottom: 4px; }
  .bar-track {
    flex: 1;
    width: 100%;
    max-width: 44px;
    display: flex;
    align-items: flex-end;
    background: #eef1fc;
    border-radius: 8px;
    overflow: hidden;
  }
  .bar-fill {
    width: 100%;
    background: linear-gradient(180deg, #5c6bc0, #26a69a);
    border-radius: 8px 8px 0 0;
  }
  .bar-lbl { margin-top: 6px; font-size: 13px; font-weight: 700; color: #4e5986; }
  .rate-row {
    display: grid;
    grid-template-columns: 70px 1fr 115px;
    align-items: center;
    gap: 10px;
    margin-bottom: 11px;
  }
  .rate-label { font-size: 14px; font-weight: 800; color: #3641a6; }
  .rate-track { height: 14px; background: #eef1fc; border-radius: 999px; overflow: hidden; }
  .rate-fill { height: 100%; border-radius: 999px; }
  .rate-num { font-size: 13px; font-weight: 700; color: #545f8c; text-align: right; }
  .bottom-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }
  .rec-box {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .rec-card {
    padding: 14px 16px;
    border-radius: 14px;
    background: #f5f7ff;
    border: 1px solid rgba(92, 107, 192, 0.22);
  }
  .rec-head { font-size: 15px; font-weight: 800; color: #3a46ad; margin-bottom: 6px; }
  .rec-line { font-size: 13px; color: #4d5885; line-height: 1.65; }
  .top-list { display: flex; flex-direction: column; gap: 10px; }
  .top-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    border-radius: 12px;
    background: #f5f7ff;
  }
  .top-cover { width: 46px; height: 46px; border-radius: 8px; object-fit: cover; }
  .top-meta { flex: 1; min-width: 0; }
  .top-title { font-size: 15px; font-weight: 800; color: #2a337a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .top-sub { font-size: 13px; color: #636e9a; margin-top: 2px; }
  .top-ra { font-size: 20px; font-weight: 900; color: #5c6bc0; }
  .footer {
    margin-top: 18px;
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
      <div class="title ${native.enabled ? 'native-title-stroke' : ''}">${displayName} · B50 底力分析</div>
      <div class="${native.enabled ? 'native-sub-pill' : 'sub'}">统计样本：B35 (${b35.length} 首) + B15 (${b15.length} 首) · 平均达成率 ${sAll.avgAchv.toFixed(4)}%</div>
    </div>
    </div>
    ${nativeRatingPlate ? `<div style="text-align:right;">${nativeRatingPlate}<div class="native-sub-pill" style="margin-top:6px;">B35 ${bests.rating_b35 || 0} + B15 ${bests.rating_b15 || 0}</div></div>` : `<div class="rating-pill"><div class="rating-num">${safeRating}</div><div class="rating-sub">B35 ${bests.rating_b35 || 0} + B15 ${bests.rating_b15 || 0}</div></div>`}
  </div>

  <div class="kpi-row">
    <div class="kpi">
      <div class="kpi-label">B35 均分 / 区间</div>
      <div class="kpi-val">${s35.avg}</div>
      <div class="kpi-desc">最高 ${s35.max} · 地板 ${s35.min} · 均定数 ${s35.avgDs}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">B15 均分 / 区间</div>
      <div class="kpi-val">${s15.avg}</div>
      <div class="kpi-desc">最高 ${s15.max} · 地板 ${s15.min} · 均定数 ${s15.avgDs}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">FC / AP 达成</div>
      <div class="kpi-val">${fcCount} / ${apCount}</div>
      <div class="kpi-desc">FC率 ${((fcCount / totalN) * 100).toFixed(0)}% · AP率 ${((apCount / totalN) * 100).toFixed(0)}%</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">B50 平均定数</div>
      <div class="kpi-val">${sAll.avgDs}</div>
      <div class="kpi-desc">最高单曲 ${sAll.max} · 最低单曲 ${sAll.min}</div>
    </div>
  </div>

  <div class="grid">
    <div class="panel">
      <div class="panel-title">B50 等级分布</div>
      <div class="bars">${barsHtml}</div>
    </div>
    <div class="panel">
      <div class="panel-title">B50 评级构成</div>
      ${rateBarsHtml}
    </div>
  </div>

  <div class="bottom-grid">
    <div class="panel">
      <div class="panel-title">推分地板线建议（突破当前地板 +1）</div>
      <div class="rec-box">
        <div class="rec-card">
          ${rec35 ? `
          <div class="rec-head">旧曲 B35（目标 ≥ ${rec35.targetRa}）</div>
          <div class="rec-line">• 鸟加 (100.5%)：定数 ≥ <b>${rec35.dsSSSp}</b></div>
          <div class="rec-line">• 鸟 (100.0%)：定数 ≥ <b>${rec35.dsSSS}</b></div>
          <div class="rec-line">• SS+ (99.5%)：定数 ≥ <b>${rec35.dsSSp}</b></div>
          ` : `
          <div class="rec-head">旧曲 B35</div>
          <div class="rec-line">暂无旧曲成绩记录</div>
          `}
        </div>
        <div class="rec-card">
          ${rec15 ? `
          <div class="rec-head">新曲 B15（目标 ≥ ${rec15.targetRa}）</div>
          <div class="rec-line">• 鸟加 (100.5%)：定数 ≥ <b>${rec15.dsSSSp}</b></div>
          <div class="rec-line">• 鸟 (100.0%)：定数 ≥ <b>${rec15.dsSSS}</b></div>
          <div class="rec-line">• SS+ (99.5%)：定数 ≥ <b>${rec15.dsSSp}</b></div>
          ` : `
          <div class="rec-head">新曲 B15</div>
          <div class="rec-line">暂无新曲成绩记录</div>
          `}
        </div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-title">B50 最高单曲 TOP 3</div>
      <div class="top-list">
        ${top3.length > 0 ? top3.map((s, idx) => `
          <div class="top-item">
            <img src="${renderer.getCoverUrl(s.id)}" class="top-cover" />
            <div class="top-meta">
              <div class="top-title">#${idx + 1} ${escapeHtml(s.title)}</div>
              <div class="top-sub">ID ${escapeHtml(s.id)} · 定数 ${Number(s.level_value ?? 0)} · ${Number(s.achievements ?? 0).toFixed(4)}%</div>
            </div>
            <div class="top-ra">${s.dx_rating || 0}</div>
          </div>
        `).join('') : '<div style="text-align:center;color:#7b84ad;padding:24px 0;font-weight:700;">暂无单曲记录</div>'}
      </div>
    </div>
  </div>

  ${native.footerHtml}
  </div>
</body>
</html>`
}
