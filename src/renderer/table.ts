import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { bg_color, t_color, text_color, computeRate, fcl, normalizeFcKey, getFcRank, getFsRank } from '../data/constants'
import { escapeHtml } from '../utils/html'

export interface TableEntry {
  song: Song
  diffIndex: number
  ds: number
  type: string
  score?: any
}

function groupByDs(entries: TableEntry[]): Map<string, TableEntry[]> {
  const map = new Map<string, TableEntry[]>()
  for (const e of entries) {
    const key = Number(e.ds ?? 0).toFixed(1)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(e)
  }
  return map
}

function computeProgressStats(entries: TableEntry[]): Record<string, number> {
  const stats: Record<string, number> = {
    clear: 0, s: 0, sp: 0, ss: 0, ssp: 0, sss: 0, sssp: 0,
    fc: 0, fcp: 0, ap: 0, app: 0,
    fs: 0, fsp: 0, fsd: 0, fsdp: 0,
  }
  for (const e of entries) {
    if (!e.score) continue
    const achv = Number(e.score.achievements ?? 0)
    if (achv >= 80) stats.clear++
    if (achv >= 97) stats.s++
    if (achv >= 98) stats.sp++
    if (achv >= 99) stats.ss++
    if (achv >= 99.5) stats.ssp++
    if (achv >= 100) stats.sss++
    if (achv >= 100.5) stats.sssp++

    const fcRank = getFcRank(e.score.fc)
    if (fcRank >= 0) stats.fc++
    if (fcRank >= 1) stats.fcp++
    if (fcRank >= 2) stats.ap++
    if (fcRank >= 3) stats.app++

    const fsRank = getFsRank(e.score.fs)
    if (fsRank >= 1) stats.fs++
    if (fsRank >= 2) stats.fsp++
    if (fsRank >= 3) stats.fsd++
    if (fsRank >= 4) stats.fsdp++
  }
  return stats
}

export function renderTableHtml(entries: TableEntry[], level: string, renderer: Renderer, showProgress: boolean): string {
  const groups = groupByDs(entries)
  const sortedKeys = [...groups.keys()].sort((a, b) => parseFloat(b) - parseFloat(a))
  const stats = showProgress ? computeProgressStats(entries) : null
  const safeLevel = escapeHtml(level)
  const safeWatermark = escapeHtml(renderer.config.customWatermark || 'Designed for maimai DX')
  const safeBotName = escapeHtml(renderer.config.botName || 'koishi-plugin-maimaidx')

  if (renderer.hasAsset('mai/pic/aurora.png')) {
    const WIDTH = 1400
    const COLS = 14
    const COVER = 75
    const SPACING = 85

    let lines = 0
    for (const key of sortedKeys) {
      const count = groups.get(key)!.length
      lines += count === 0 ? 1 : Math.ceil(count / COLS)
    }
    const HEIGHT = 325 + sortedKeys.length * 20 + SPACING * lines

    const auroraUrl = renderer.getAssetUrl('mai/pic/aurora.png')
    const shinesUrl = renderer.getAssetUrl('mai/pic/bg_shines.png')
    const rainbowUrl = renderer.getAssetUrl('mai/pic/rainbow.png')
    const rainbowBottomUrl = renderer.getAssetUrl('mai/pic/rainbow_bottom.png')
    const patternUrl = renderer.getAssetUrl('mai/pic/pattern.png')
    const designUrl = renderer.getAssetUrl('mai/pic/design.png')
    const levelIconUrl = renderer.getAssetUrl('mai/pic/UI_CMN_Chara_Level_S_01.png')
    const dxMarkUrl = renderer.getAssetUrl('mai/pic/DX.png')

    const patternCount = Math.floor(HEIGHT / 358) + 1
    let patternHtml = ''
    for (let i = 0; i < patternCount; i++) {
      patternHtml += `<img src="${patternUrl}" style="position:absolute;left:0;top:${365 * i}px;width:1400px;opacity:0.3;" />`
    }

    let statsHtml = ''
    if (showProgress && stats) {
      const statKeys: Array<[string, string]> = [
        ['clear', 'CLEAR'], ['s', 'S'], ['sp', 'S+'], ['ss', 'SS'], ['ssp', 'SS+'], ['sss', 'SSS'], ['sssp', 'SSS+'],
        ['fc', 'FC'], ['fcp', 'FC+'], ['ap', 'AP'], ['app', 'AP+'], ['fs', 'FS'], ['fsp', 'FS+'], ['fsd', 'FSD'], ['fsdp', 'FSD+'],
      ]
      if (renderer.hasAsset('mai/pic/rating_bg.png')) {
        const ratingBgUrl = renderer.getAssetUrl('mai/pic/rating_bg.png')
        let statCells = ''
        statKeys.forEach(([k], i) => {
          const sx = 224 + (i % 8) * 64
          const sy = 22 + Math.floor(i / 8) * 56
          statCells += `<div data-stat="${k}" style="position:absolute;left:${sx}px;top:${sy}px;width:60px;height:30px;display:flex;align-items:center;justify-content:center;font-family:Torus;font-size:20px;color:${text_color};text-shadow:2px 2px 0 #fff,-2px -2px 0 #fff,2px -2px 0 #fff,-2px 2px 0 #fff;">${stats[k] || 0}</div>`
        })
        statsHtml = `<div style="position:absolute;left:600px;top:25px;width:750px;height:140px;"><img src="${ratingBgUrl}" style="width:750px;height:140px;" /><div style="position:absolute;left:0;top:0;width:100%;height:100%;">${statCells}</div></div>`
      } else {
        const pills = statKeys.map(([k, label]) => `
          <div data-stat="${k}" style="background:rgba(255,255,255,0.88);border:1.5px solid rgba(114,132,240,0.4);border-radius:10px;padding:4px 6px;text-align:center;">
            <div style="font-family:Torus;font-size:11px;font-weight:800;color:#6c75a8;line-height:1.1;">${label}</div>
            <div style="font-family:Torus;font-size:20px;font-weight:900;color:${text_color};line-height:1.2;">${stats[k] || 0}</div>
          </div>`).join('')
        statsHtml = `<div style="position:absolute;left:760px;top:22px;width:590px;display:grid;grid-template-columns:repeat(8,1fr);gap:6px;padding:10px;border-radius:16px;background:rgba(255,255,255,0.55);backdrop-filter:blur(6px);box-shadow:0 4px 14px rgba(80,95,180,0.14);">${pills}</div>`
      }
    }

    let cellsHtml = ''
    let y = 100
    for (const dsKey of sortedKeys) {
      const group = groups.get(dsKey)!
      y += 20
      cellsHtml += `<img src="${levelIconUrl}" style="position:absolute;left:50px;top:${y + 80}px;width:80px;height:80px;" />`
      cellsHtml += `<div style="position:absolute;left:88px;top:${y + 120}px;transform:translate(-50%,-50%);font-family:Torus;font-size:35px;color:#333;">${dsKey}</div>`

      let x = 160
      for (let num = 0; num < group.length; num++) {
        if (num % COLS === 0) { x = 160; y += SPACING } else { x += SPACING }
        const entry = group[num]
        const coverUrl = renderer.getCoverUrl(entry.song.id)
        const bgCol = bg_color[entry.diffIndex] || bg_color[3]
        const tCol = t_color[entry.diffIndex] || '#fff'

        cellsHtml += `<img src="${coverUrl}" style="position:absolute;left:${x}px;top:${y}px;width:${COVER}px;height:${COVER}px;" />`
        if (entry.type === 'DX') cellsHtml += `<img src="${dxMarkUrl}" style="position:absolute;left:${x + 31}px;top:${y}px;width:44px;height:16px;" />`
        cellsHtml += `<div style="position:absolute;left:${x}px;top:${y + 59}px;width:${COVER}px;height:16px;background:${bgCol};"></div>`
        cellsHtml += `<div style="position:absolute;left:${x + 37}px;top:${y + 67}px;transform:translate(-50%,-50%);font-family:Torus;font-size:13px;color:${tCol};">${entry.song.id}</div>`

        if (showProgress && entry.score) {
          const achv = Number(entry.score.achievements ?? 0)
          const rate = computeRate(achv)
          const bgAsset = achv >= 100 ? 'mai/pic/complete_bg.png' : 'mai/pic/unfinished_bg.png'
          cellsHtml += `<img src="${renderer.getAssetUrl(bgAsset)}" style="position:absolute;left:${x + 2}px;top:${y - 18}px;" />`
          cellsHtml += `<img src="${renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rate}.png`)}" style="position:absolute;left:${x}px;top:${y - 5}px;width:78px;height:35px;" />`
          const fcKey = normalizeFcKey(entry.score.fc)
          if (fcKey && fcl[fcKey]) {
            cellsHtml += `<img src="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcl[fcKey]}.png`)}" style="position:absolute;left:${x + 15}px;top:${y - 12}px;width:50px;height:50px;" />`
          }
        }
      }
      if (group.length === 0) y += SPACING
    }

    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" />
<style>
@font-face{font-family:'SourceHanSans';src:url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}');}
@font-face{font-family:'Torus';src:url('${renderer.getAssetUrl('Torus SemiBold.otf')}');}
body{margin:0;padding:0;width:${WIDTH}px;height:${HEIGHT}px;position:relative;overflow:hidden;}
</style>
</head>
<body>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgb(124,129,255) 0%,rgb(193,247,225) 40%,rgb(255,255,255) 100%);"></div>
<img src="${auroraUrl}" style="position:absolute;left:0;top:0;width:1400px;height:220px;" />
<img src="${shinesUrl}" style="position:absolute;left:34px;top:0;" />
<img src="${rainbowUrl}" style="position:absolute;left:319px;top:${HEIGHT - 643}px;" />
<img src="${rainbowBottomUrl}" style="position:absolute;left:100px;top:${HEIGHT - 343}px;width:1200px;height:200px;" />
${patternHtml}
<div style="position:absolute;left:305px;top:60px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:65px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff;">Level.${safeLevel}</div>
<div style="position:absolute;left:305px;top:130px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:65px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff;">${showProgress ? '完成表' : '定数表'}</div>
<div style="position:absolute;left:700px;top:127px;transform:translate(-50%,-50%);font-family:Torus;font-size:45px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff;">${entries.length}</div>
${statsHtml}
${cellsHtml}
<img src="${designUrl}" style="position:absolute;left:200px;top:${HEIGHT - 113}px;" />
<div style="position:absolute;left:700px;top:${HEIGHT - 70}px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:22px;color:${text_color};">${safeWatermark} Generated by ${safeBotName}</div>
</body>
</html>`
  }

  // === 现代 CSS 自适应渲染 ===
  const statDefs: Array<[string, string]> = [
    ['clear', 'CLEAR'], ['s', 'S'], ['sp', 'S+'], ['ss', 'SS'], ['ssp', 'SS+'], ['sss', 'SSS'], ['sssp', 'SSS+'],
    ['fc', 'FC'], ['fcp', 'FC+'], ['ap', 'AP'], ['app', 'AP+'], ['fs', 'FS'], ['fsp', 'FS+'], ['fsd', 'FSD'], ['fsdp', 'FSD+'],
  ]
  const statsPanelHtml = showProgress && stats ? `
    <div class="stats-grid">
      ${statDefs.map(([k, lbl]) => `
        <div class="stat-box">
          <div class="stat-lbl">${lbl}</div>
          <div class="stat-num" data-stat="${k}">${stats[k] || 0}</div>
        </div>
      `).join('')}
    </div>
  ` : ''

  const groupsHtml = sortedKeys.map(dsKey => {
    const group = groups.get(dsKey)!
    const cardsHtml = group.map(entry => {
      const coverUrl = renderer.getCoverUrl(entry.song.id)
      const bgCol = bg_color[entry.diffIndex] || bg_color[3]
      const tCol = t_color[entry.diffIndex] || '#fff'
      const achv = entry.score ? Number(entry.score.achievements ?? 0) : undefined
      const rate = achv !== undefined ? computeRate(achv) : ''
      const fcKey = entry.score ? normalizeFcKey(entry.score.fc) : ''

      return `
        <div class="cell ${showProgress && achv !== undefined && achv >= 100 ? 'cleared' : ''}">
          <div class="cover-wrap">
            <img src="${coverUrl}" class="cover" />
            ${entry.type === 'DX' ? '<span class="dx-tag">DX</span>' : ''}
            ${showProgress && rate ? `<span class="rate-tag">${rate.replace('p', '+')}</span>` : ''}
            ${showProgress && fcKey && fcl[fcKey] ? `<span class="fc-tag" data-asset="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcl[fcKey]}.png`)}">${fcl[fcKey].replace('p', '+')}</span>` : ''}
          </div>
          <div class="id-bar" style="background:${bgCol};color:${tCol};">${entry.song.id}</div>
        </div>
      `
    }).join('')

    return `
      <div class="ds-row">
        <div class="ds-badge">${dsKey}</div>
        <div class="cells">${cardsHtml}</div>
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
    width: 1400px;
    padding: 30px 32px 24px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(180deg, #7480ff 0%, #c0f2e1 36%, #f8fbff 100%);
    color: #24294a;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 26px;
    border-radius: 20px;
    background: rgba(255,255,255,0.92);
    box-shadow: 0 8px 24px rgba(62, 76, 160, 0.14);
    margin-bottom: 18px;
  }
  .title { font-size: 38px; font-weight: 900; color: #3945a8; }
  .sub { margin-top: 4px; font-size: 16px; color: #5b6590; font-weight: 700; }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 8px;
    width: 680px;
  }
  .stat-box {
    background: #f3f5ff;
    border-radius: 10px;
    padding: 6px 4px;
    text-align: center;
    border: 1px solid rgba(92, 107, 192, 0.18);
  }
  .stat-lbl { font-size: 11px; font-weight: 800; color: #5c6bc0; }
  .stat-num { font-size: 18px; font-weight: 900; color: #2a337a; }
  .ds-row {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    background: rgba(255,255,255,0.88);
    border-radius: 16px;
    padding: 14px 16px;
    margin-bottom: 14px;
    box-shadow: 0 4px 14px rgba(60, 74, 150, 0.08);
  }
  .ds-badge {
    width: 86px;
    height: 86px;
    border-radius: 16px;
    background: linear-gradient(135deg, #5c6bc0, #7e57c2);
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 28px;
    font-weight: 900;
    flex-shrink: 0;
  }
  .cells {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: 10px;
  }
  .cell {
    border-radius: 9px;
    overflow: hidden;
    background: #fff;
    border: 2px solid transparent;
    box-shadow: 0 3px 8px rgba(45, 55, 110, 0.10);
  }
  .cell.cleared { border-color: #26a69a; }
  .cover-wrap { position: relative; width: 100%; aspect-ratio: 1 / 1; background: #e8ecfa; }
  .cover { width: 100%; height: 100%; object-fit: cover; display: block; }
  .dx-tag {
    position: absolute; top: 3px; right: 3px;
    padding: 1px 4px; border-radius: 4px;
    background: #ff7043; color: #fff; font-size: 10px; font-weight: 800;
  }
  .rate-tag {
    position: absolute; left: 3px; bottom: 3px;
    padding: 1px 5px; border-radius: 4px;
    background: rgba(34, 41, 86, 0.88); color: #ffd54f; font-size: 11px; font-weight: 900;
  }
  .fc-tag {
    position: absolute; right: 3px; bottom: 3px;
    padding: 1px 4px; border-radius: 4px;
    background: rgba(38, 166, 154, 0.94); color: #fff; font-size: 10px; font-weight: 900;
  }
  .id-bar { text-align: center; font-size: 12px; font-weight: 800; padding: 2px 0; }
  .footer { margin-top: 14px; text-align: center; font-size: 15px; font-weight: 700; color: #5561b8; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">Level.${safeLevel} ${showProgress ? '完成表' : '定数表'}</div>
      <div class="sub">共收录 ${entries.length} 张谱面</div>
    </div>
    ${statsPanelHtml}
  </div>
  ${groupsHtml}
  <div class="footer">${safeWatermark} · Generated by ${safeBotName}</div>
</body>
</html>`
}
