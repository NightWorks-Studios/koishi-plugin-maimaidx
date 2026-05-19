import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { bg_color, t_color, text_color, computeRate, fcl } from '../data/constants'

interface TableEntry {
  song: Song
  diffIndex: number
  ds: number
  type: string
  score?: any
}

/**
 * 按定数分组（从高到低）
 */
function groupByDs(entries: TableEntry[]): Map<string, TableEntry[]> {
  const map = new Map<string, TableEntry[]>()
  for (const e of entries) {
    const key = e.ds.toFixed(1)
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(e)
  }
  return map
}

/**
 * 渲染定数表/完成表 HTML — 像素级还原原插件
 *
 * 原插件精确参数：
 * - 宽度: 1400
 * - 高度: 325 + f*20 + 85*lines (f=分组数, lines=总行数)
 * - 封面: 75×75, 间距 85px, 每行 14 个
 * - 起始 y=100, 每组 y+=20, 每行 y+=85
 * - 等级图标: (50, y+80) 80×80
 * - 定数文字: (88, y+120) 35px anchor=mm
 * - 封面起始 x=160, 每个 x+=85
 * - DX标记: (x+31, y) 44×16
 * - 色条: (x, y+59) 75×16
 * - ID文字: (x+37, y+67) 13px anchor=mm
 * - design.png: (200, height-113)
 * - 水印: (700, height-70) 22px anchor=mm
 */
export function renderTableHtml(entries: TableEntry[], level: string, renderer: Renderer, showProgress: boolean): string {
  const WIDTH = 1400
  const COLS = 14
  const COVER = 75
  const SPACING = 85

  // 按定数分组
  const groups = groupByDs(entries)
  const sortedKeys = [...groups.keys()].sort((a, b) => parseFloat(b) - parseFloat(a))

  // 计算 lines（总行数）和 f（分组数）
  let lines = 0
  for (const key of sortedKeys) {
    const count = groups.get(key)!.length
    if (count === 0) { lines += 1; continue }
    lines += Math.ceil(count / COLS)
  }
  const f = sortedKeys.length

  // 原插件公式: height = 325 + f*20 + 85*lines
  const HEIGHT = 325 + f * 20 + SPACING * lines

  // 背景资源
  const auroraUrl = renderer.getAssetUrl('mai/pic/aurora.png')
  const shinesUrl = renderer.getAssetUrl('mai/pic/bg_shines.png')
  const rainbowUrl = renderer.getAssetUrl('mai/pic/rainbow.png')
  const rainbowBottomUrl = renderer.getAssetUrl('mai/pic/rainbow_bottom.png')
  const patternUrl = renderer.getAssetUrl('mai/pic/pattern.png')
  const designUrl = renderer.getAssetUrl('mai/pic/design.png')
  const levelIconUrl = renderer.getAssetUrl('mai/pic/UI_CMN_Chara_Level_S_01.png')
  const dxMarkUrl = renderer.getAssetUrl('mai/pic/DX.png')

  // pattern 平铺: range((height//358)+1), 每个间距 358+7=365
  const patternCount = Math.floor(HEIGHT / 358) + 1
  let patternHtml = ''
  for (let i = 0; i < patternCount; i++) {
    patternHtml += `<img src="${patternUrl}" style="position:absolute;left:0;top:${365 * i}px;width:1400px;opacity:0.3;" />`
  }

  // 统计面板（完成表模式）
  let statsHtml = ''
  if (showProgress) {
    const ratingBgUrl = renderer.getAssetUrl('mai/pic/rating_bg.png')
    const stats: Record<string, number> = { clear: 0, s: 0, sp: 0, ss: 0, ssp: 0, sss: 0, sssp: 0, fc: 0, fcp: 0, ap: 0, app: 0, fs: 0, fsp: 0, fsd: 0, fsdp: 0 }
    for (const e of entries) {
      if (!e.score) continue
      const achv = e.score.achievements || 0
      if (achv >= 80) stats.clear++
      if (achv >= 98) stats.s++
      if (achv >= 99) stats.sp++
      if (achv >= 99.5) stats.ss++
      if (achv >= 100) stats.ssp++
      if (achv >= 100.5) { stats.sss++; stats.sssp++ }
      const fc = e.score.fc || ''
      if (['fc', 'fcp', 'ap', 'app'].includes(fc)) stats.fc++
      if (['fcp', 'ap', 'app'].includes(fc)) stats.fcp++
      if (['ap', 'app'].includes(fc)) stats.ap++
      if (fc === 'app') stats.app++
    }
    const statKeys = ['clear', 's', 'sp', 'ss', 'ssp', 'sss', 'sssp', 'fc', 'fcp', 'ap', 'app', 'fs', 'fsp', 'fsd', 'fsdp']
    let statCells = ''
    statKeys.forEach((k, i) => {
      const col = i % 8
      const row = Math.floor(i / 8)
      // 原插件: x从824开始每个+64, y从22开始第二行+56
      const sx = 224 + col * 64
      const sy = 22 + row * 56
      statCells += `<div style="position:absolute;left:${sx}px;top:${sy}px;width:60px;height:30px;display:flex;align-items:center;justify-content:center;font-family:Torus;font-size:20px;color:${text_color};text-shadow:2px 2px 0 #fff,-2px -2px 0 #fff,2px -2px 0 #fff,-2px 2px 0 #fff;">${stats[k] || 0}</div>`
    })
    statsHtml = `<div style="position:absolute;left:600px;top:25px;width:750px;height:140px;"><img src="${ratingBgUrl}" style="width:750px;height:140px;" /><div style="position:absolute;left:0;top:0;width:100%;height:100%;">${statCells}</div></div>`
  }

  // 生成曲目区域
  let cellsHtml = ''
  let y = 100

  for (const dsKey of sortedKeys) {
    const group = groups.get(dsKey)!

    // y += 20 (组间距)
    y += 20

    // 等级图标: (50, y+80) 80×80
    cellsHtml += `<img src="${levelIconUrl}" style="position:absolute;left:50px;top:${y + 80}px;width:80px;height:80px;" />`

    // 定数文字: (88, y+120) 35px anchor=mm (居中)
    cellsHtml += `<div style="position:absolute;left:88px;top:${y + 120}px;transform:translate(-50%,-50%);font-family:Torus;font-size:35px;color:#333;">${dsKey}</div>`

    // 遍历曲目
    let x = 160
    for (let num = 0; num < group.length; num++) {
      // 原插件逻辑: if num % 14 == 0: x=160, y+=85; else: x+=85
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

      // 封面: (x, y) 75×75
      cellsHtml += `<img src="${coverUrl}" style="position:absolute;left:${x}px;top:${y}px;width:${COVER}px;height:${COVER}px;" />`

      // DX 标记: (x+31, y) 44×16
      if (entry.type === 'DX') {
        cellsHtml += `<img src="${dxMarkUrl}" style="position:absolute;left:${x + 31}px;top:${y}px;width:44px;height:16px;" />`
      }

      // 难度色条: (x, y+59) 75×16
      cellsHtml += `<div style="position:absolute;left:${x}px;top:${y + 59}px;width:${COVER}px;height:16px;background:${bgCol};"></div>`

      // ID 文字: (x+37, y+67) 13px anchor=mm
      cellsHtml += `<div style="position:absolute;left:${x + 37}px;top:${y + 67}px;transform:translate(-50%,-50%);font-family:Torus;font-size:13px;color:${tCol};">${entry.song.id}</div>`

      // 完成表模式
      if (showProgress && entry.score) {
        const achv = entry.score.achievements || 0
        const fc = entry.score.fc || ''
        const rate = computeRate(achv)
        const completeBgUrl = renderer.getAssetUrl('mai/pic/complete_bg.png')
        const unfinishedBgUrl = renderer.getAssetUrl('mai/pic/unfinished_bg.png')

        // complete/unfinished bg: (x+2, y-18)
        if (achv >= 100) {
          cellsHtml += `<img src="${completeBgUrl}" style="position:absolute;left:${x + 2}px;top:${y - 18}px;" />`
        } else {
          cellsHtml += `<img src="${unfinishedBgUrl}" style="position:absolute;left:${x + 2}px;top:${y - 18}px;" />`
        }

        // 评级图标: (x, y-5) 78×35
        const rankUrl = renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rate}.png`)
        cellsHtml += `<img src="${rankUrl}" style="position:absolute;left:${x}px;top:${y - 5}px;width:78px;height:35px;" />`

        // FC 图标: (x+15, y-12) 50×50
        if (fc && fcl[fc]) {
          const fcUrl = renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcl[fc]}.png`)
          cellsHtml += `<img src="${fcUrl}" style="position:absolute;left:${x + 15}px;top:${y - 12}px;width:50px;height:50px;" />`
        }
      }
    }

    // 空分组占一行
    if (group.length === 0) {
      y += SPACING
    }
  }

  // design.png: (200, height-113)
  // 水印: (700, height-70) 22px anchor=mm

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
<!-- 三色渐变: (124,129,255) → (193,247,225) 40% → (255,255,255) -->
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgb(124,129,255) 0%,rgb(193,247,225) 40%,rgb(255,255,255) 100%);"></div>

<!-- aurora: (0,0) -->
<img src="${auroraUrl}" style="position:absolute;left:0;top:0;width:1400px;height:220px;" />

<!-- shines: (34,0) -->
<img src="${shinesUrl}" style="position:absolute;left:34px;top:0;" />

<!-- rainbow: (319, height-643) -->
<img src="${rainbowUrl}" style="position:absolute;left:319px;top:${HEIGHT - 643}px;" />

<!-- rainbow_bottom: (100, height-343) 1200×200 -->
<img src="${rainbowBottomUrl}" style="position:absolute;left:100px;top:${HEIGHT - 343}px;width:1200px;height:200px;" />

<!-- pattern: 每365px平铺 -->
${patternHtml}

<!-- 标题: (305, 60) 65px anchor=mm, 描边5px白 -->
<div style="position:absolute;left:305px;top:60px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:65px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff,3px 3px 0 #fff,-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff;">Level.${level}</div>

<!-- 副标题: (305, 130) 65px anchor=mm -->
<div style="position:absolute;left:305px;top:130px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:65px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff,3px 3px 0 #fff,-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff;">${showProgress ? '完成表' : '定数表'}</div>

<!-- 总数: (700, 127) 45px anchor=mm -->
<div style="position:absolute;left:700px;top:127px;transform:translate(-50%,-50%);font-family:Torus;font-size:45px;color:${text_color};text-shadow:5px 0 0 #fff,-5px 0 0 #fff,0 5px 0 #fff,0 -5px 0 #fff,3px 3px 0 #fff,-3px -3px 0 #fff,3px -3px 0 #fff,-3px 3px 0 #fff;">${entries.length}</div>

${statsHtml}

<!-- 曲目区域 -->
${cellsHtml}

<!-- design: (200, height-113) -->
<img src="${designUrl}" style="position:absolute;left:200px;top:${HEIGHT - 113}px;" />

<!-- 水印: (700, height-70) 22px anchor=mm -->
<div style="position:absolute;left:700px;top:${HEIGHT - 70}px;transform:translate(-50%,-50%);font-family:SourceHanSans;font-size:22px;color:${text_color};">${renderer.config.customWatermark} Generated by ${renderer.config.botName}</div>
</body>
</html>`
}
