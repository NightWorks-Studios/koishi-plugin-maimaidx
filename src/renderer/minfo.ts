import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { diffs, computeRa, computeRate, fcl, fsl } from '../data/constants'

/**
 * Genre → info overlay 文件名映射
 * 原插件: im.alpha_composite(Image.open(maimaidir / f'info-{category[music.basic_info.genre]}.png'), (100, 260))
 */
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

/**
 * DX Score 星星数量
 * 原插件: dxScore(dxscore / _dxscore * 100)
 */
function dxScoreStars(percent: number): number {
  if (percent <= 85) return 0
  if (percent <= 90) return 1
  if (percent <= 93) return 2
  if (percent <= 95) return 3
  if (percent <= 97) return 4
  return 5
}

/**
 * 渲染单曲个人成绩详情 (minfo)
 * 像素级匹配原插件 draw_music_play_data
 * 背景: info_bg.png (1200x900)
 * 坐标系统完全对应原插件 PIL 绝对坐标
 */
export function renderMinfoHtml(song: Song, scores: any, renderer: Renderer): string {
  const bgUrl = renderer.getAssetUrl('mai/pic/info_bg.png')
  const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
  const coverUrl = renderer.getCoverUrl(song.id)
  const typeLabel = song.difficulties.dx.length > 0 ? 'DX' : 'SD'
  const typeOverlayUrl = renderer.getAssetUrl(`mai/pic/${typeLabel}.png`)
  const difficulties = song.difficulties.dx.length > 0 ? song.difficulties.dx : song.difficulties.standard

  // 版本标签
  const versionStr = song.version || ''
  const versionOverlayUrl = versionStr ? renderer.getAssetUrl(`mai/pic/${versionStr}.png`) : ''

  // Genre overlay: info-{category}.png at (100, 260)
  const genre = song.genre || ''
  const categoryKey = genreToCategory[genre] || 'anime'
  const genreOverlayUrl = renderer.getAssetUrl(`mai/pic/info-${categoryKey}.png`)

  const defaultColor = 'rgba(124,129,255,1)'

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

  // 原插件: y = 100 间距, 每个难度 y = 235 + 100 * num
  let diffHtml = ''
  const ySpacing = 100
  for (let num = 0; num < difficulties.length; num++) {
    const diff = difficulties[num]
    if (!diff) continue

    const baseY = 235 + ySpacing * num

    // d-{num}.png at (650, baseY)
    const dIconUrl = renderer.getAssetUrl(`mai/pic/d-${num}.png`)
    diffHtml += `<img src="${dIconUrl}" style="position:absolute; left:650px; top:${baseY}px;" />`

    // DS text at (685, baseY+13) 25px anchor=mm
    diffHtml += `<div style="position:absolute; left:685px; top:${baseY + 13}px; font-size:25px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${diff.level_value}</div>`

    // 查找该难度的成绩
    const scoreInfo: any = scoreList.find((s: any) => getLevelIndex(s) === num) || null

    if (scoreInfo) {
      // 达成率 at (510, baseY+57) 42px anchor=lm
      const achv = Number(scoreInfo.achievements ?? scoreInfo.achievement ?? 0)
      diffHtml += `<div style="position:absolute; left:510px; top:${baseY + 57}px; color:${defaultColor}; font-size:42px; font-family:Torus; transform:translateY(-50%); line-height:1;">${achv.toFixed(4)}%</div>`

      // Rank icon at (737, baseY+37) 100x45
      const rate = computeRate(achv)
      const rankUrl = renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rate}.png`)
      diffHtml += `<img src="${rankUrl}" style="position:absolute; left:737px; top:${baseY + 37}px; width:100px; height:45px;" />`

      // ra-dx.png at (850, baseY+37)
      const raDxUrl = renderer.getAssetUrl('mai/pic/ra-dx.png')
      diffHtml += `<img src="${raDxUrl}" style="position:absolute; left:850px; top:${baseY + 37}px;" />`

      // Rating at (915, baseY+48) 18px anchor=mm
      const ra = computeRa(diff.level_value, achv)
      diffHtml += `<div style="position:absolute; left:915px; top:${baseY + 48}px; color:${defaultColor}; font-size:18px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${ra}</div>`

      // DX Score
      const dxScoreValue = scoreInfo.dxScore ?? scoreInfo.dx_score
      if (dxScoreValue !== undefined) {
        const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num
        const maxDx = totalNotes * 3
        const dxPercent = Number(dxScoreValue) / maxDx * 100
        const stars = dxScoreStars(dxPercent)
        if (stars > 0) {
          const dxIconUrl = renderer.getAssetUrl(`mai/pic/UI_GAM_Gauge_DXScoreIcon_0${stars}.png`)
          diffHtml += `<img src="${dxIconUrl}" style="position:absolute; left:851px; top:${baseY + 61}px; width:32px; height:19px;" />`
        }
        // DX score text at (916, baseY+69) 13px anchor=mm
        diffHtml += `<div style="position:absolute; left:916px; top:${baseY + 69}px; color:${defaultColor}; font-size:13px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${dxScoreValue}/${maxDx}</div>`
      }

      // fcfs.png at (965, baseY+30)
      const fcfsUrl = renderer.getAssetUrl('mai/pic/fcfs.png')
      diffHtml += `<img src="${fcfsUrl}" style="position:absolute; left:965px; top:${baseY + 30}px;" />`

      // FC icon at (960, baseY+26) 65x65
      if (scoreInfo.fc && fcl[scoreInfo.fc]) {
        const fcUrl = renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fcl[scoreInfo.fc]}.png`)
        diffHtml += `<img src="${fcUrl}" style="position:absolute; left:960px; top:${baseY + 26}px; width:65px; height:65px;" />`
      }
      // FS icon at (1025, baseY+26) 65x65
      if (scoreInfo.fs && fsl[scoreInfo.fs]) {
        const fsUrl = renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fsl[scoreInfo.fs]}.png`)
        diffHtml += `<img src="${fsUrl}" style="position:absolute; left:1025px; top:${baseY + 26}px; width:65px; height:65px;" />`
      }

      // ra.png at (1350, baseY+170) — 这个在原插件中是 (1350, 405 + y*num)
      // 但 405 = 235 + 170, 所以相对于 baseY 是 +170
      // 注意：原插件这里可能超出 1200 宽度，暂时跳过
    } else {
      // 未游玩 at (800, baseY+67) 30px anchor=mm
      diffHtml += `<div style="position:absolute; left:800px; top:${baseY + 67}px; color:${defaultColor}; font-size:30px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">未游玩</div>`
    }
  }

  // 如果只有4个难度，第5行显示"没有该难度"
  if (difficulties.length === 4) {
    const baseY = 235 + ySpacing * 4
    diffHtml += `<div style="position:absolute; left:800px; top:${baseY + 67}px; color:${defaultColor}; font-size:30px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">没有该难度</div>`
  }

  // 截断 artist
  const artist = song.artist.length > 30 ? song.artist.substring(0, 29) + '...' : song.artist
  const title = song.title.length > 20 ? song.title.substring(0, 19) + '...' : song.title

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @font-face { font-family: 'SourceHanSans'; src: url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}'); }
          @font-face { font-family: 'Torus'; src: url('${renderer.getAssetUrl('Torus SemiBold.otf')}'); }
          body {
            margin: 0; padding: 0;
            width: 1200px; height: 900px;
            background: url('${bgUrl}') no-repeat;
            background-size: 1200px 900px;
            position: relative;
            color: ${defaultColor};
          }
        </style>
      </head>
      <body>
        <!-- logo at (0, 34) 249x120 -->
        <img src="${logoUrl}" style="position:absolute; left:0px; top:34px; width:249px; height:120px;" />

        <!-- cover at (100, 260) 300x300 -->
        <img src="${coverUrl}" style="position:absolute; left:100px; top:260px; width:300px; height:300px;" />

        <!-- genre overlay at (100, 260) -->
        <img src="${genreOverlayUrl}" style="position:absolute; left:100px; top:260px;" onerror="this.style.display='none'" />

        <!-- version at (295, 205) 183x90 -->
        ${versionOverlayUrl ? `<img src="${versionOverlayUrl}" style="position:absolute; left:295px; top:205px; width:183px; height:90px;" onerror="this.style.display='none'" />` : ''}

        <!-- type at (350, 560) 55x20 -->
        <img src="${typeOverlayUrl}" style="position:absolute; left:350px; top:560px; width:55px; height:20px;" />

        <!-- artist at (255, 595) 12px anchor=mm -->
        <div style="position:absolute; left:255px; top:595px; font-size:12px; font-family:SourceHanSans; transform:translate(-50%,-50%); white-space:nowrap; line-height:1;">${artist}</div>

        <!-- title at (255, 622) 18px anchor=mm -->
        <div style="position:absolute; left:255px; top:622px; font-size:18px; font-family:SourceHanSans; transform:translate(-50%,-50%); white-space:nowrap; line-height:1;">${title}</div>

        <!-- ID at (160, 720) 22px anchor=mm -->
        <div style="position:absolute; left:160px; top:720px; font-size:22px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${song.id}</div>

        <!-- BPM at (380, 720) 22px anchor=mm -->
        <div style="position:absolute; left:380px; top:720px; font-size:22px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${song.bpm}</div>

        <!-- Difficulty scores -->
        ${diffHtml}

        <!-- Watermark at (600, 827) 22px anchor=mm -->
        <div style="position:absolute; left:600px; top:827px; font-size:22px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">
          ${renderer.config.customWatermark} Generated by ${renderer.config.botName} BOT
        </div>
      </body>
    </html>
  `
}
