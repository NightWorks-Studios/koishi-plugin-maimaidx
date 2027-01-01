import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { computeRa, computeRate, fcl, fsl, normalizeFcKey, normalizeFsKey, getVersionName, diffs, bg_color, t_color } from '../data/constants'
import { getPrimaryDifficulties } from '../utils/song-lookup'
import { escapeHtml } from '../utils/html'

const genreToCategory: Record<string, string> = {
  '流行&动漫': 'anime',
  '舞萌': 'maimai',
  'niconico & VOCALOID': 'niconico',
  '东方Project': 'touhou',
  '其他游戏': 'game',
  '音击&中二节奏': 'ongeki',
  'POPSアニメ': 'anime',
  'maimai': 'maimai',
  'niconicoボーカロイド': 'niconico',
  '東方Project': 'touhou',
  'ゲームバラエティ': 'game',
  'オンゲキCHUNITHM': 'ongeki',
}

function dxScoreStars(percent: number): number {
  if (percent <= 85) return 0
  if (percent <= 90) return 1
  if (percent <= 93) return 2
  if (percent <= 95) return 3
  if (percent <= 97) return 4
  return 5
}

export function renderMinfoHtml(song: Song, scores: any, renderer: Renderer): string {
  const coverUrl = renderer.getCoverUrl(song.id)
  const { label: typeLabel, list: difficulties } = getPrimaryDifficulties(song)
  const versionStr = getVersionName(song.version)
  const versionOverlayUrl = versionStr ? renderer.getAssetUrl(`mai/pic/${versionStr}.png`) : ''
  const safeVersion = escapeHtml(versionStr)
  const safeWatermark = escapeHtml(renderer.config.customWatermark || 'Designed for maimai DX')
  const safeBotName = escapeHtml(renderer.config.botName || 'koishi-plugin-maimaidx')

  const scoreList: any[] = Array.isArray(scores)
    ? scores
    : Array.isArray(scores?.scores)
      ? scores.scores
      : Array.isArray(scores?.records)
        ? scores.records
        : []

  const getLevelIndex = (s: any): number | undefined => {
    if (typeof s?.level_index === 'number') return s.level_index
    if (typeof s?.levelIndex === 'number') return s.levelIndex
    return undefined
  }

  if (renderer.hasAsset('mai/pic/info_bg.png')) {
    const bgUrl = renderer.getAssetUrl('mai/pic/info_bg.png')
    const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
    const typeOverlayUrl = renderer.getAssetUrl(`mai/pic/${typeLabel === 'SD' ? 'SD' : 'DX'}.png`)
    const genre = song.genre || ''
    const categoryKey = genreToCategory[genre] || 'anime'
    const genreOverlayUrl = renderer.getAssetUrl(`mai/pic/info-${categoryKey}.png`)
    const defaultColor = 'rgba(124,129,255,1)'

    let diffHtml = ''
    const ySpacing = 100
    for (let num = 0; num < difficulties.length; num++) {
      const diff = difficulties[num]
      if (!diff) continue
      const baseY = 235 + ySpacing * num
      const dIconUrl = renderer.getAssetUrl(`mai/pic/d-${num}.png`)
      diffHtml += `<img src="${dIconUrl}" style="position:absolute; left:650px; top:${baseY}px;" />`
      diffHtml += `<div style="position:absolute; left:685px; top:${baseY + 13}px; font-size:25px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${diff.level_value}</div>`

      const scoreInfo: any = scoreList.find((s: any) => getLevelIndex(s) === num) || null
      if (scoreInfo) {
        const achv = Number(scoreInfo.achievements ?? scoreInfo.achievement ?? 0)
        diffHtml += `<div style="position:absolute; left:510px; top:${baseY + 57}px; color:${defaultColor}; font-size:42px; font-family:Torus; transform:translateY(-50%); line-height:1;">${achv.toFixed(4)}%</div>`
        const rate = computeRate(achv)
        diffHtml += `<img src="${renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rate}.png`)}" style="position:absolute; left:737px; top:${baseY + 37}px; width:100px; height:45px;" />`
        diffHtml += `<img src="${renderer.getAssetUrl('mai/pic/ra-dx.png')}" style="position:absolute; left:850px; top:${baseY + 37}px; width:105px; height:48px;" />`
        const ra = computeRa(diff.level_value, achv, scoreInfo.fc)
        diffHtml += `<div style="position:absolute; left:915px; top:${baseY + 48}px; color:${defaultColor}; font-size:18px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${ra}</div>`

        const dxScoreValue = scoreInfo.dxScore ?? scoreInfo.dx_score
        if (dxScoreValue !== undefined) {
          const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num
          const maxDx = totalNotes * 3
          const stars = maxDx > 0 ? dxScoreStars((Number(dxScoreValue) / maxDx) * 100) : 0
          if (stars > 0) {
            diffHtml += `<img src="${renderer.getAssetUrl(`mai/pic/UI_GAM_Gauge_DXScoreIcon_0${stars}.png`)}" style="position:absolute; left:851px; top:${baseY + 61}px; width:32px; height:19px;" />`
          }
          diffHtml += `<div style="position:absolute; left:916px; top:${baseY + 69}px; color:${defaultColor}; font-size:13px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${dxScoreValue}/${maxDx}</div>`
        }
        diffHtml += `<img src="${renderer.getAssetUrl('mai/pic/fcfs.png')}" style="position:absolute; left:965px; top:${baseY + 30}px;" />`
        const fcKey = normalizeFcKey(scoreInfo.fc)
        if (fcKey && fcl[fcKey]) {
          diffHtml += `<img src="${renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fcl[fcKey]}.png`)}" style="position:absolute; left:960px; top:${baseY + 26}px; width:65px; height:65px;" />`
        }
        const fsKey = normalizeFsKey(scoreInfo.fs)
        if (fsKey && fsl[fsKey]) {
          diffHtml += `<img src="${renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fsl[fsKey]}.png`)}" style="position:absolute; left:1025px; top:${baseY + 26}px; width:65px; height:65px;" />`
        }
      } else {
        diffHtml += `<div style="position:absolute; left:800px; top:${baseY + 67}px; color:${defaultColor}; font-size:30px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">未游玩</div>`
      }
    }

    if (difficulties.length === 4) {
      const baseY = 235 + ySpacing * 4
      diffHtml += `<div style="position:absolute; left:800px; top:${baseY + 67}px; color:${defaultColor}; font-size:30px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">没有该难度</div>`
    }

    const artist = escapeHtml(song.artist.length > 30 ? song.artist.substring(0, 29) + '...' : song.artist)
    const title = escapeHtml(song.title.length > 20 ? song.title.substring(0, 19) + '...' : song.title)

    return `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" />
    <style>
      @font-face { font-family: 'SourceHanSans'; src: url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}'); }
      @font-face { font-family: 'Torus'; src: url('${renderer.getAssetUrl('Torus SemiBold.otf')}'); }
      body { margin: 0; padding: 0; width: 1200px; height: 900px; background: url('${bgUrl}') no-repeat; background-size: 1200px 900px; position: relative; color: ${defaultColor}; }
    </style>
  </head>
  <body>
    <img src="${logoUrl}" style="position:absolute; left:0px; top:34px; width:249px; height:120px;" />
    <img src="${coverUrl}" style="position:absolute; left:100px; top:260px; width:300px; height:300px;" />
    <img src="${genreOverlayUrl}" style="position:absolute; left:100px; top:260px;" onerror="this.style.display='none'" />
    ${versionOverlayUrl ? `<img src="${versionOverlayUrl}" style="position:absolute; left:295px; top:205px; width:183px; height:90px;" onerror="this.style.display='none'" />` : ''}
    <img src="${typeOverlayUrl}" style="position:absolute; left:350px; top:560px; width:55px; height:20px;" />
    <div style="position:absolute; left:255px; top:595px; font-size:12px; font-family:SourceHanSans; transform:translate(-50%,-50%); white-space:nowrap; line-height:1;">${artist}</div>
    <div style="position:absolute; left:255px; top:622px; font-size:18px; font-family:SourceHanSans; transform:translate(-50%,-50%); white-space:nowrap; line-height:1;">${title}</div>
    <div style="position:absolute; left:160px; top:720px; font-size:22px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${song.id}</div>
    <div style="position:absolute; left:380px; top:720px; font-size:22px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${song.bpm}</div>
    ${diffHtml}
    <div style="position:absolute; left:600px; top:827px; font-size:22px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1; white-space:nowrap;">${safeWatermark} Generated by ${safeBotName} BOT</div>
  </body>
</html>`
  }

  // === 现代 CSS 自适应渲染 ===
  const rowsHtml = difficulties.map((diff, num) => {
    const scoreInfo: any = scoreList.find((s: any) => getLevelIndex(s) === num) || null
    const diffBg = bg_color[num] || bg_color[3]
    const diffTxt = t_color[num] || '#fff'

    if (!scoreInfo) {
      return `
        <div class="score-row empty">
          <div class="diff-badge" style="background:${diffBg};color:${diffTxt};">
            <div>${diffs[num] || num}</div>
            <div class="ds">${escapeHtml(diff.level)} (${diff.level_value})</div>
          </div>
          <div class="unplayed">未游玩</div>
        </div>
      `
    }

    const achv = Number(scoreInfo.achievements ?? scoreInfo.achievement ?? 0)
    const rate = computeRate(achv)
    const ra = computeRa(diff.level_value, achv, scoreInfo.fc)
    const dxScoreValue = scoreInfo.dxScore ?? scoreInfo.dx_score
    const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num
    const maxDx = totalNotes * 3
    const stars = dxScoreValue !== undefined && maxDx > 0 ? dxScoreStars((Number(dxScoreValue) / maxDx) * 100) : 0
    const fcKey = normalizeFcKey(scoreInfo.fc)
    const fsKey = normalizeFsKey(scoreInfo.fs)

    return `
      <div class="score-row">
        <div class="diff-badge" style="background:${diffBg};color:${diffTxt};">
          <div>${diffs[num] || num}</div>
          <div class="ds">${escapeHtml(diff.level)} (${diff.level_value})</div>
        </div>
        <div class="achv">${achv.toFixed(4)}%</div>
        <div class="rank-pill">${rate.replace('p', '+')}</div>
        <div class="ra-box">
          <div class="ra-val">Rating ${ra}</div>
          ${dxScoreValue !== undefined ? `<div class="dx-val">DX ${dxScoreValue}/${maxDx}${stars > 0 ? ` ★${stars}` : ''}</div>` : ''}
        </div>
        <div class="bonus-pills">
          ${fcKey && fcl[fcKey] ? `<span class="pill fc" data-asset="${renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fcl[fcKey]}.png`)}">${fcl[fcKey].replace('p', '+')}</span>` : ''}
          ${fsKey && fsl[fsKey] ? `<span class="pill fs" data-asset="${renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fsl[fsKey]}.png`)}">${fsl[fsKey].replace('p', '+')}</span>` : ''}
        </div>
      </div>
    `
  }).join('')

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1120px;
    padding: 32px 34px 26px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(155deg, #6875f7 0%, #9cbcff 38%, #d6f5ec 82%, #ffffff 100%);
    color: #24294a;
  }
  .layout {
    display: grid;
    grid-template-columns: 320px 1fr;
    gap: 24px;
    align-items: start;
  }
  .left-card {
    background: rgba(255,255,255,0.92);
    border-radius: 20px;
    padding: 20px;
    text-align: center;
    box-shadow: 0 10px 26px rgba(60, 74, 150, 0.14);
  }
  .cover {
    width: 260px;
    height: 260px;
    border-radius: 16px;
    object-fit: cover;
    box-shadow: 0 8px 20px rgba(45, 55, 115, 0.22);
  }
  .song-title { margin-top: 14px; font-size: 20px; font-weight: 900; color: #2f3a99; }
  .song-artist { margin-top: 4px; font-size: 14px; color: #5f6994; }
  .meta-tags { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 12px; }
  .meta-tag { padding: 4px 10px; border-radius: 999px; background: #eef1fc; color: #3d48b0; font-size: 12px; font-weight: 800; }
  .right-col { display: flex; flex-direction: column; gap: 12px; }
  .score-row {
    display: grid;
    grid-template-columns: 132px 185px 78px minmax(150px, 1fr) 114px;
    align-items: center;
    gap: 12px;
    padding: 14px 18px;
    border-radius: 16px;
    background: rgba(255,255,255,0.92);
    box-shadow: 0 6px 18px rgba(60, 74, 150, 0.10);
  }
  .score-row.empty { grid-template-columns: 145px 1fr; }
  .diff-badge {
    padding: 8px 10px;
    border-radius: 12px;
    text-align: center;
    font-weight: 800;
    font-size: 15px;
  }
  .diff-badge .ds { font-size: 13px; opacity: 0.92; margin-top: 2px; }
  .achv { font-size: 30px; font-weight: 900; color: #3641a6; }
  .rank-pill {
    text-align: center;
    padding: 6px 10px;
    border-radius: 10px;
    background: linear-gradient(135deg, #ffd54f, #ff8f00);
    color: #422200;
    font-size: 18px;
    font-weight: 900;
  }
  .ra-val { font-size: 17px; font-weight: 800; color: #2b3478; white-space: nowrap; }
  .dx-val { margin-top: 3px; font-size: 13px; font-weight: 700; color: #67729e; white-space: nowrap; }
  .bonus-pills { display: flex; gap: 6px; justify-content: flex-end; }
  .pill { padding: 5px 10px; border-radius: 8px; font-size: 13px; font-weight: 900; color: #fff; }
  .pill.fc { background: #26a69a; }
  .pill.fs { background: #42a5f5; }
  .unplayed { text-align: center; font-size: 20px; font-weight: 700; color: #8c95bd; }
  .footer { margin-top: 18px; text-align: center; font-size: 14px; font-weight: 600; color: #5561b8; }
</style>
</head>
<body>
  <div class="layout" data-version-asset="${versionOverlayUrl}">
    <div class="left-card">
      <img src="${coverUrl}" class="cover" />
      <div class="song-title">${escapeHtml(song.title)}</div>
      <div class="song-artist">${escapeHtml(song.artist)}</div>
      <div class="meta-tags">
        <span class="meta-tag">${typeLabel}</span>
        <span class="meta-tag">ID ${song.id}</span>
        <span class="meta-tag">BPM ${song.bpm}</span>
        ${safeVersion ? `<span class="meta-tag">${safeVersion}</span>` : ''}
      </div>
    </div>
    <div class="right-col">${rowsHtml}</div>
  </div>
  <div class="footer">${safeWatermark} · Generated by ${safeBotName}</div>
</body>
</html>`
}
