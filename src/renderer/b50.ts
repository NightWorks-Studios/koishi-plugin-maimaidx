import { DivingFishPlayer, LXNSPlayer, Player, PlayerBests, ScoreExtend, RateType, SongType } from 'maimai.js'
import { Renderer } from '../renderer'
import { fcl, fsl, normalizeFcKey, normalizeFsKey, bg_color, t_color } from '../data/constants'
import { escapeHtml } from '../utils/html'

export function padRating(rating: number): string {
  const safe = Math.max(0, Math.min(99999, Math.floor(Number(rating) || 0)))
  return safe.toString().padStart(5, '0')
}

export function getRatingIcon(rating: number): string {
  const r = Number(rating) || 0
  let num = '01'
  if (r < 1000) num = '01'
  else if (r < 2000) num = '02'
  else if (r < 4000) num = '03'
  else if (r < 7000) num = '04'
  else if (r < 10000) num = '05'
  else if (r < 12000) num = '06'
  else if (r < 13000) num = '07'
  else if (r < 14000) num = '08'
  else if (r < 14500) num = '09'
  else if (r < 15000) num = '10'
  else num = '11'
  return `UI_CMN_DXRating_${num}.png`
}

function getRatingGradient(rating: number): string {
  if (rating >= 15000) return 'linear-gradient(135deg, #ff7043, #ab47bc, #42a5f5, #26a69a)'
  if (rating >= 14500) return 'linear-gradient(135deg, #ffd54f, #ff8f00)'
  if (rating >= 14000) return 'linear-gradient(135deg, #ffe082, #ffb300)'
  if (rating >= 13000) return 'linear-gradient(135deg, #cfd8dc, #90a4ae)'
  if (rating >= 12000) return 'linear-gradient(135deg, #d7a86e, #a16228)'
  return 'linear-gradient(135deg, #5c6bc0, #3949ab)'
}

function getDxStar(info: ScoreExtend) {
  const maxDx = info.level_dx_score || (info as any).max_dx_score || 0
  if (!info.dx_score || !maxDx) return 0
  const dx = (info.dx_score / maxDx) * 100
  if (dx <= 85) return 0
  if (dx <= 90) return 1
  if (dx <= 93) return 2
  if (dx <= 95) return 3
  if (dx <= 97) return 4
  return 5
}

const getEnumStr = (val: any, enumObj: any) => {
  if (val === undefined || val === null || val === '') return ''
  if (typeof val === 'number') return enumObj[val] || ''
  return String(val)
}

const formatRateName = (val: any) => {
  if (!val) return ''
  const str = String(val)
  return str.toUpperCase().replace(/\+P/g, 'p').replace(/\+/g, 'p').replace(/P$/g, 'p')
}

const formatRateBadge = (val: string) => val.replace(/p$/, '+')

export function renderB50Html(
  player: DivingFishPlayer | LXNSPlayer | Player,
  bests: PlayerBests,
  renderer: Renderer,
  variantTitle = 'BEST 50'
): string {
  const playerRating = typeof player.rating === 'number' ? player.rating : bests.rating
  const displayName = escapeHtml((player as DivingFishPlayer).nickname || player.name || 'Unknown')
  const safeVariantTitle = escapeHtml(variantTitle)
  const safeWatermark = escapeHtml(renderer.config.customWatermark || 'Designed for maimai DX')
  const safeBotName = escapeHtml(renderer.config.botName || 'koishi-plugin-maimaidx')

  const rawCourseRank =
    typeof (player as DivingFishPlayer).additional_rating === 'number'
      ? (player as DivingFishPlayer).additional_rating
      : typeof (player as LXNSPlayer).course_rank === 'number'
        ? (player as LXNSPlayer).course_rank
        : 0

  const matchLevelSuffix = rawCourseRank <= 10
    ? Math.max(0, rawCourseRank).toString().padStart(2, '0')
    : (rawCourseRank + 1).toString().padStart(2, '0')

  const rawClassRank = typeof (player as LXNSPlayer).class_rank === 'number'
    ? Math.max(0, (player as LXNSPlayer).class_rank)
    : 0

  const useNativeAssets = renderer.hasAsset('mai/pic/b50_bg.png')

  // === 模式 1：本地拥有完整 mai/pic 资源包，像素级原版渲染 ===
  if (useNativeAssets) {
    const bgUrl = renderer.getAssetUrl('mai/pic/b50_bg.png')
    const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
    const ratingPic = renderer.getAssetUrl('mai/pic/' + getRatingIcon(playerRating))
    const matchLevel = renderer.getAssetUrl('mai/pic/UI_DNM_DaniPlate_' + matchLevelSuffix + '.png')
    const classLevel = renderer.getAssetUrl(`mai/pic/UI_FBR_Class_${rawClassRank.toString().padStart(2, '0')}.png`)
    const shougou = renderer.getAssetUrl('mai/pic/UI_CMN_Shougou_Rainbow.png')

    const diffMap = ['basic', 'advanced', 'expert', 'master', 'remaster']
    const idColors = ['#81d955', '#f5bd15', '#ff818d', '#9f51dc', '#8a00e2']
    const textColors = ['#fff', '#fff', '#fff', '#fff', '#8a00e2']

    const renderCard = (info: ScoreExtend, x: number, y: number) => {
      const typeLabel = info.type === SongType.STANDARD ? 'SD' : 'DX'
      const diffIdx = Math.min(Math.max(info.level_index ?? 0, 0), 4)
      const diff = diffMap[diffIdx]
      const coverUrl = renderer.getCoverUrl(info.id)
      const versionUrl = renderer.getAssetUrl(`mai/pic/${typeLabel}.png`)

      const rawRate = getEnumStr(info.rate, RateType)
      const rateName = formatRateName(rawRate)
      const rateHtml = rateName
        ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rateName}.png`)}" style="position:absolute;left:92px;top:78px;width:63px;height:28px;"/>`
        : ''

      const fcKey = normalizeFcKey(info.fc)
      const fcIcon = fcKey ? fcl[fcKey] : ''
      const fcHtml = fcIcon
        ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcIcon}.png`)}" style="position:absolute;left:154px;top:77px;width:34px;height:34px;"/>`
        : ''

      const fsKey = normalizeFsKey(info.fs)
      const fsIcon = fsKey ? fsl[fsKey] : ''
      const fsHtml = fsIcon
        ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fsIcon}.png`)}" style="position:absolute;left:185px;top:77px;width:34px;height:34px;"/>`
        : ''

      const dxStarNum = getDxStar(info)
      const dxStarHtml = dxStarNum > 0
        ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_GAM_Gauge_DXScoreIcon_0${dxStarNum}.png`)}" style="position:absolute;left:217px;top:80px;width:47px;height:26px;"/>`
        : ''

      const ratingStr = info.dx_rating?.toString() || '0'
      const achv = Number(info.achievements ?? 0).toFixed(4) + '%'
      const dsVal = Number(info.level_value ?? 0)

      return `
        <div style="position: absolute; left: ${x}px; top: ${y}px; width: 260px; height: 100px;">
          <img src="${renderer.getAssetUrl(`mai/pic/b50_score_${diff}.png`)}" style="position:absolute;left:0;top:0;"/>
          <img src="${coverUrl}" style="position:absolute;left:12px;top:12px;width:75px;height:75px;" />
          <img src="${versionUrl}" style="position:absolute;left:51px;top:91px;width:37px;height:14px;"/>
          ${rateHtml}
          ${fcHtml}
          ${fsHtml}
          ${dxStarHtml}
          <div style="position:absolute; left:26px; top:98px; color:${idColors[diffIdx]}; font-size:13px; transform:translate(-50%, -50%); font-family: Torus; line-height: 1;">${escapeHtml(info.id)}</div>
          <div style="position:absolute; left:93px; top:14px; color:${textColors[diffIdx]}; font-size:14px; font-family: SourceHanSans; transform:translateY(-50%); white-space:nowrap; width:155px; overflow:hidden; text-overflow:ellipsis; line-height: 1;">${escapeHtml(info.title)}</div>
          <div style="position:absolute; left:93px; top:38px; color:${textColors[diffIdx]}; font-size:30px; font-family: Torus; transform:translateY(-48%); line-height: 1; letter-spacing: -0.5px;">${achv}</div>
          <div style="position:absolute; left:219px; top:65px; color:${textColors[diffIdx]}; font-size:15px; transform:translate(-50%, -50%); font-family: Torus; line-height: 1;">${info.dx_score || 0}/${info.level_dx_score || (info as any).max_dx_score || 0}</div>
          <div style="position:absolute; left:93px; top:65px; color:${textColors[diffIdx]}; font-size:15px; transform:translateY(-50%); font-family: Torus; line-height: 1;">${dsVal} -> ${ratingStr}</div>
        </div>
      `
    }

    let sdHtml = ''
    bests.scores_b35.forEach((info, index) => {
      sdHtml += renderCard(info, 16 + (index % 5) * 276, 235 + Math.floor(index / 5) * 114)
    })
    let dxHtml = ''
    bests.scores_b15.forEach((info, index) => {
      dxHtml += renderCard(info, 16 + (index % 5) * 276, 1085 + Math.floor(index / 5) * 114)
    })

    const variantBadge = variantTitle !== 'BEST 50'
      ? `<div style="position:absolute; left:1130px; top:105px; padding:8px 18px; border-radius:999px; background:#5c6bc0; color:#fff; font-size:20px; font-weight:800; font-family:SourceHanSans;">${safeVariantTitle}</div>`
      : ''

    return `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" />
    <style>
      @font-face { font-family: 'SourceHanSans'; src: url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}'); }
      @font-face { font-family: 'Torus'; src: url('${renderer.getAssetUrl('Torus SemiBold.otf')}'); }
      body { margin: 0; padding: 0; width: 1400px; height: 1650px; background: url('${bgUrl}'); background-size: cover; position: relative; }
    </style>
  </head>
  <body>
    <img src="${logoUrl}" style="position:absolute; left:14px; top:60px; width:249px; height:120px;" />
    <img src="${renderer.getAssetUrl('mai/pic/UI_Plate_300501.png')}" style="position:absolute; left:300px; top:60px; width:800px; height:130px;" />
    <img src="${renderer.getAssetUrl('mai/pic/UI_Icon_309503.png')}" style="position:absolute; left:305px; top:65px; width:120px; height:120px;" />
    <img src="${ratingPic}" style="position:absolute; left:435px; top:72px; width:186px; height:35px;" />
    ${padRating(playerRating).split('').map((char, n) => `<img src="${renderer.getAssetUrl(`mai/pic/UI_NUM_Drating_${char}.png`)}" style="position:absolute; left:${520 + 15 * n}px; top:80px; width:17px; height:20px;" />`).join('\n    ')}
    <img src="${renderer.getAssetUrl('mai/pic/Name.png')}" style="position:absolute; left:435px; top:115px;" />
    <img src="${matchLevel}" style="position:absolute; left:625px; top:120px; width:80px; height:32px;" />
    <img src="${classLevel}" style="position:absolute; left:620px; top:60px; width:90px; height:54px;" />
    <img src="${shougou}" style="position:absolute; left:435px; top:160px; width:270px; height:27px;" />
    ${variantBadge}
    <div style="position:absolute; left:445px; top:135px; max-width:175px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#000; font-size:25px; font-family: SourceHanSans; transform:translateY(-50%); line-height: 1;">${displayName}</div>
    <div style="position:absolute; left:570px; top:172px; color:#000; font-size:16px; font-family: Torus; transform:translate(-50%, -50%); text-shadow: 0 0 3px #fff, 0 0 3px #fff; line-height: 1;">B35: ${bests.rating_b35} + B15: ${bests.rating_b15} = ${bests.rating}</div>
    <div style="position:absolute; left:700px; top:1570px; color:#7c81ff; font-size:25px; font-family: SourceHanSans; transform:translate(-50%, -50%); text-shadow: 0 0 4px #fff, 0 0 4px #fff; line-height: 1;">${safeWatermark} Generated by ${safeBotName}</div>
    ${sdHtml}
    ${dxHtml}
  </body>
</html>`
  }

  // === 模式 2：无本地 mai/pic 时的现代 CSS 自适应渲染 ===
  const renderModernCard = (info: ScoreExtend, rankNum: number) => {
    const typeLabel = info.type === SongType.STANDARD ? 'SD' : 'DX'
    const diffIdx = Math.min(Math.max(info.level_index ?? 0, 0), 4)
    const cardBg = bg_color[diffIdx] || bg_color[3]
    const cardText = t_color[diffIdx] || '#fff'
    const coverUrl = renderer.getCoverUrl(info.id)
    const rateName = formatRateName(getEnumStr(info.rate, RateType))
    const fcKey = normalizeFcKey(info.fc)
    const fsKey = normalizeFsKey(info.fs)
    const dxStars = getDxStar(info)

    const fcLabel = fcKey ? fcl[fcKey] : ''
    const fsLabel = fsKey ? fsl[fsKey] : ''

    return `
      <div class="card" style="background:${cardBg}; color:${cardText};">
        <div class="cover-box">
          <img src="${coverUrl}" class="cover" />
          <span class="type-pill ${typeLabel.toLowerCase()}">${typeLabel}</span>
          <span class="song-id">${escapeHtml(info.id)}</span>
        </div>
        <div class="meta">
          <div class="song-title">${escapeHtml(info.title)}</div>
          <div class="achv">${Number(info.achievements ?? 0).toFixed(4)}%</div>
          <div class="sub-row">
            <span>${Number(info.level_value ?? 0).toFixed(1)} → <b>${info.dx_rating || 0}</b></span>
            <span>#${rankNum}</span>
          </div>
          <div class="badges">
            ${rateName ? `<span class="badge rate" data-asset="${renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rateName}.png`)}">${escapeHtml(formatRateBadge(rateName))}</span>` : ''}
            ${fcLabel ? `<span class="badge fc" data-asset="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcLabel}.png`)}">${escapeHtml(fcLabel.replace('p', '+'))}</span>` : ''}
            ${fsLabel ? `<span class="badge fs" data-asset="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fsLabel}.png`)}">${escapeHtml(fsLabel.replace('p', '+'))}</span>` : ''}
            ${dxStars > 0 ? `<span class="badge star">★${dxStars}</span>` : ''}
          </div>
        </div>
      </div>
    `
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1400px;
    padding: 28px 24px 24px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(170deg, #6875f7 0%, #9abaff 35%, #d6f5ec 78%, #ffffff 100%);
    color: #24294a;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 28px;
    border-radius: 20px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 10px 28px rgba(62, 76, 160, 0.16);
    margin-bottom: 18px;
  }
  .brand { font-size: 30px; font-weight: 900; color: #3d48b0; }
  .variant-pill {
    display: inline-block;
    margin-left: 10px;
    padding: 4px 14px;
    border-radius: 999px;
    background: #5c6bc0;
    color: #fff;
    font-size: 16px;
    vertical-align: middle;
  }
  .player-row {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-top: 8px;
    font-size: 20px;
    font-weight: 800;
    color: #262e63;
  }
  .rank-tag {
    padding: 3px 10px;
    border-radius: 8px;
    background: #eef1fc;
    color: #4653b8;
    font-size: 13px;
    font-weight: 700;
  }
  .rating-box {
    padding: 12px 24px;
    border-radius: 16px;
    color: #fff;
    text-align: right;
    min-width: 260px;
  }
  .rating-main { font-size: 34px; font-weight: 900; line-height: 1.05; letter-spacing: 1px; }
  .rating-sub { margin-top: 5px; font-size: 14px; font-weight: 700; opacity: 0.95; }
  .section-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 14px 4px 10px;
    padding: 6px 14px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.78);
    font-size: 16px;
    font-weight: 800;
    color: #3641a6;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
  }
  .card {
    display: flex;
    gap: 10px;
    padding: 9px;
    border-radius: 13px;
    box-shadow: 0 4px 12px rgba(40, 50, 110, 0.16);
    min-height: 102px;
    min-width: 0;
    overflow: hidden;
  }
  .cover-box {
    position: relative;
    width: 78px;
    height: 78px;
    flex-shrink: 0;
    border-radius: 9px;
    overflow: hidden;
    background: rgba(255,255,255,0.25);
  }
  .cover { width: 100%; height: 100%; object-fit: cover; display: block; }
  .type-pill {
    position: absolute;
    top: 3px;
    right: 3px;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 800;
    color: #fff;
  }
  .type-pill.dx { background: #ff7043; }
  .type-pill.sd { background: #42a5f5; }
  .song-id {
    position: absolute;
    left: 3px;
    bottom: 3px;
    padding: 1px 4px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    font-size: 10px;
    font-weight: 700;
  }
  .meta {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .song-title {
    font-size: 13px;
    font-weight: 800;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .achv {
    font-size: 20px;
    font-weight: 900;
    letter-spacing: -0.4px;
    line-height: 1.1;
  }
  .sub-row {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    opacity: 0.92;
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 2px;
  }
  .badge {
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 800;
    background: rgba(0, 0, 0, 0.28);
    color: #fff;
  }
  .badge.rate { background: rgba(255, 213, 79, 0.92); color: #3d2400; }
  .badge.fc { background: rgba(38, 166, 154, 0.95); color: #fff; }
  .badge.fs { background: rgba(66, 165, 245, 0.95); color: #fff; }
  .badge.star { background: rgba(255, 167, 38, 0.95); color: #3e2000; }
  .footer {
    margin-top: 18px;
    text-align: center;
    font-size: 15px;
    font-weight: 700;
    color: #5561b8;
  }
</style>
</head>
<body>
  <div class="header" data-dani="${renderer.getAssetUrl('mai/pic/UI_DNM_DaniPlate_' + matchLevelSuffix + '.png')}" data-class="${renderer.getAssetUrl(`mai/pic/UI_FBR_Class_${rawClassRank.toString().padStart(2, '0')}.png`)}">
    <div>
      <div class="brand">maimai DX <span class="variant-pill">${safeVariantTitle}</span></div>
      <div class="player-row">
        <span>${displayName}</span>
        <span class="rank-tag">段位 #${matchLevelSuffix}</span>
        <span class="rank-tag">阶级 #${rawClassRank.toString().padStart(2, '0')}</span>
      </div>
    </div>
    <div class="rating-box" style="background:${getRatingGradient(playerRating)};">
      <div class="rating-main">DX ${padRating(playerRating)}</div>
      <div class="rating-sub">B35: ${bests.rating_b35} + B15: ${bests.rating_b15} = ${bests.rating}</div>
    </div>
  </div>

  <div class="section-bar"><span>旧版本曲目 B35 (${bests.scores_b35.length})</span><span>Subtotal: ${bests.rating_b35}</span></div>
  <div class="grid">${bests.scores_b35.map((s, i) => renderModernCard(s, i + 1)).join('')}</div>

  <div class="section-bar"><span>当前版本新曲 B15 (${bests.scores_b15.length})</span><span>Subtotal: ${bests.rating_b15}</span></div>
  <div class="grid">${bests.scores_b15.map((s, i) => renderModernCard(s, i + 1)).join('')}</div>

  <div class="footer">${safeWatermark} · Generated by ${safeBotName}</div>
</body>
</html>`
}
