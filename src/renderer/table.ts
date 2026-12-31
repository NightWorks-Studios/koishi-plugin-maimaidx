import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { bg_color, t_color, text_color, computeRate, fcl, normalizeFcKey, getFcRank, getFsRank } from '../data/constants'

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
    const key = e.ds.toFixed(1)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(e)
  }
  return map
}

export function renderTableHtml(entries: TableEntry[], level: string, renderer: Renderer, showProgress: boolean): string {
  const WIDTH = 1400
  const COLS = 14
  const COVER = 75
  const SPACING = 85

  const groups = groupByDs(entries)
  const sortedKeys = [...groups.keys()].sort((a, b) => parseFloat(b) - parseFloat(a))

  let lines = 0
  for (const key of sortedKeys) {
    const count = groups.get(key)!.length
    if (count === 0) { lines += 1; continue }
    lines += Math.ceil(count / COLS)
  }
  const f = sortedKeys.length
  const HEIGHT = 325 + f * 20 + SPACING * lines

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

  // 统计面板（完成表模式）
  let statsHtml = ''
  if (showProgress) {
    const ratingBgUrl = renderer.getAssetUrl('mai/pic/rating_bg.png')
    const stats: Record<string, number> = {
      clear: 0, s: 0, sp: 0, ss: 0, ssp: 0, sss: 0, sssp: 0,
      fc: 0, fcp: 0, ap: 0, app: 0,
      fs: 0, fsp: 0, fsd: 0, fsdp: 0,
    }
    for (const e of entries) {
      if (!e.score) continue
      const achv = Number(e.score.achievements ?? 0)
      // 修复原代码偏移一档的阈值 bug：S=97, S+=98, SS=99, SS+=99.5, SSS=100, SSS+=100.5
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

      // 补齐原代码漏掉的 FS/FSP/FSD/FSDP 统计
      const fsRank = getFsRank(e.score.fs)
      if (fsRank >= 1) stats.fs++
      if (fsRank >= 2) stats.fsp++
      if (fsRank >= 3) stats.fsd++
      if (fsRank >= 4) stats.fsdp++
    }
    const statKeys = ['clear', 's', 'sp', 'ss', 'ssp', 'sss', 'sssp', 'fc', 'fcp', 'ap', 'app', 'fs', 'fsp', 'fsd', 'fsdp']
    let statCells = ''
    statKeys.forEach((k, i) => {
      const col = i % 8
      const row = Math.floor(i / 8)
      const sx = 224 + col * 64
      const sy = 22 + row * 56
      statCells += `<div data-stat="${k}" style="position:absolute;left:${sx}px;top:${sy}px;width:60px;height:30px;display:flex;align-items:center;justify-content:center;font-family:Torus;font-size:20px;color:${text_color};text-shadow:2px 2px 0 #fff,-2px -2px 0 #fff,2px -2px 0 #fff,-2px 2px 0 #fff;">${stats[k] || 0}</div>`
    })
    statsHtml = `<div style="position:absolute;left:600px;top:25px;width:750px;height:140px;"><img src="${ratingBgUrl}" style="width:750px;height:140px;" /><div style="position:absolute;left:0;top:0;width:100%;height:100%;">${statCells}</div></div>`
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
      if (num % COLS === 0) {
        x = 160
        y += SPACING
      } else {
        x += SPACING
      }

      const entry = group[num]
      const coverUrl = renderer.getCoverUrl(entry.song.id)
      const diffIdx = entry.diffIndex
      const bgCol = bg_color[diffIdx] || bg_color[3]
      const tCol = t_color[diffIdx] || '#fff'

      cellsHtml += `<img src="${coverUrl}" style="position:absolute;left:${x}px;top:${y}px;width:${COVER}px;height:${COVER}px;" />`

      if (entry.type === 'DX') {
        cellsHtml += `<img src="${dxMarkUrl}" style="position:absolute;left:${x + 31}px;top:${y}px;width:44px;height:16px;" />`
      }

      cellsHtml += `<div style="position:absolute;left:${x}px;top:${y + 59}px;width:${COVER}px;height:16px;background:${bgCol};"></div>`
      cellsHtml += `<div style="position:absolute;left:${x + 37}px;top:${y + 67}px;transform:translate(-50%,-50%);font-family:Torus;font-size:13px;color:${tCol};">${entry.song.id}</div>`

      if (showProgress && entry.score) {
        const achv = Number(entry.score.achievements ?? 0)
        const rate = computeRate(achv)
        const completeBgUrl = renderer.getAssetUrl('mai/pic/complete_bg.png')
        const unfinishedBgUrl = renderer.getAssetUrl('mai/pic/unfinished_bg.png')

        if (achv >= 100) {
          cellsHtml += `<img src="${completeBgUrl}" style="position:absolute;left:${x + 2}px;top:${y - 18}px;" />`
        } else {
          cellsHtml += `<img src="${unfinishedBgUrl}" style="position:absolute;left:${x + 2}px;top:${y - 18}px;" />`
        }

        const rankUrl = renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rate}.png`)
        cellsHtml += `<img src="${rankUrl}" style="position:absolute;left:${x}px;top:${y - 5}px;width:78px;height:35px;" />`

        const fcKey = normalizeFcKey(entry.score.fc)
        if (fcKey && fcl[fcKey]) {
          const fcUrl = renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcl[fcKey]}.png`)
          cellsHtml += `<img src="${fcUrl}" style="position:absolute;left:${x + 15}px;top:${y - 12}px;width:50px;height:50px;" />`
        }
      }
    }

    if (group.length === 0) {
      y += SPACING
    }
  }

  return `<!DOCTYPE html>
<html>
<head>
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
<div style="position:absolute;left:305px;top:60px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:65px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff,3px 3px 0 #fff,-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff;">Level.${level}</div>
<div style="position:absolute;left:305px;top:130px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:65px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff,3px 3px 0 #fff,-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff;">${showProgress ? '完成表' : '定数表'}</div>
<div style="position:absolute;left:700px;top:127px;transform:translate(-50%,-50%);font-family:Torus;font-size:45px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff,3px 3px 0 #fff,-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff;">${entries.length}</div>
${statsHtml}
${cellsHtml}
<img src="${designUrl}" style="position:absolute;left:200px;top:${HEIGHT - 113}px;" />
<div style="position:absolute;left:700px;top:${HEIGHT - 70}px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:22px;color:${text_color};">${renderer.config.customWatermark} Generated by ${renderer.config.botName}</div>
</body>
</html>`
}
