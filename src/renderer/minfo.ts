import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { computeRa, computeRate, fcl, fsl, normalizeFcKey, normalizeFsKey, getVersionName } from '../data/constants'
import { getPrimaryDifficulties } from '../utils/song-lookup'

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
  const bgUrl = renderer.getAssetUrl('mai/pic/info_bg.png')
  const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
  const coverUrl = renderer.getCoverUrl(song.id)
  const { label: typeLabel, list: difficulties } = getPrimaryDifficulties(song)
  const typeOverlayUrl = renderer.getAssetUrl(`mai/pic/${typeLabel === 'SD' ? 'SD' : 'DX'}.png`)

  // 将数值版本号映射为水鱼版本名（对应本地 mai/pic/<version>.png）
  const versionStr = getVersionName(song.version)
  const versionOverlayUrl = versionStr ? renderer.getAssetUrl(`mai/pic/${versionStr}.png`) : ''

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
      const rankUrl = renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rate}.png`)
      diffHtml += `<img src="${rankUrl}" style="position:absolute; left:737px; top:${baseY + 37}px; width:100px; height:45px;" />`

      const raDxUrl = renderer.getAssetUrl('mai/pic/ra-dx.png')
      diffHtml += `<img src="${raDxUrl}" style="position:absolute; left:850px; top:${baseY + 37}px;" />`

      const ra = computeRa(diff.level_value, achv, scoreInfo.fc)
      diffHtml += `<div style="position:absolute; left:915px; top:${baseY + 48}px; color:${defaultColor}; font-size:18px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${ra}</div>`

      const dxScoreValue = scoreInfo.dxScore ?? scoreInfo.dx_score
      if (dxScoreValue !== undefined) {
        const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num
        const maxDx = totalNotes * 3
        const dxPercent = maxDx > 0 ? (Number(dxScoreValue) / maxDx) * 100 : 0
        const stars = dxScoreStars(dxPercent)
        if (stars > 0) {
          const dxIconUrl = renderer.getAssetUrl(`mai/pic/UI_GAM_Gauge_DXScoreIcon_0${stars}.png`)
          diffHtml += `<img src="${dxIconUrl}" style="position:absolute; left:851px; top:${baseY + 61}px; width:32px; height:19px;" />`
        }
        diffHtml += `<div style="position:absolute; left:916px; top:${baseY + 69}px; color:${defaultColor}; font-size:13px; font-family:Torus; transform:translate(-50%,-50%); line-height:1;">${dxScoreValue}/${maxDx}</div>`
      }

      const fcfsUrl = renderer.getAssetUrl('mai/pic/fcfs.png')
      diffHtml += `<img src="${fcfsUrl}" style="position:absolute; left:965px; top:${baseY + 30}px;" />`

      // FC icon (supports numeric FCType.APP === 0)
      const fcKey = normalizeFcKey(scoreInfo.fc)
      if (fcKey && fcl[fcKey]) {
        const fcUrl = renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fcl[fcKey]}.png`)
        diffHtml += `<img src="${fcUrl}" style="position:absolute; left:960px; top:${baseY + 26}px; width:65px; height:65px;" />`
      }

      // FS icon (supports numeric FSType.SYNC === 0)
      const fsKey = normalizeFsKey(scoreInfo.fs)
      if (fsKey && fsl[fsKey]) {
        const fsUrl = renderer.getAssetUrl(`mai/pic/UI_CHR_PlayBonus_${fsl[fsKey]}.png`)
        diffHtml += `<img src="${fsUrl}" style="position:absolute; left:1025px; top:${baseY + 26}px; width:65px; height:65px;" />`
      }
    } else {
      diffHtml += `<div style="position:absolute; left:800px; top:${baseY + 67}px; color:${defaultColor}; font-size:30px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">未游玩</div>`
    }
  }

  if (difficulties.length === 4) {
    const baseY = 235 + ySpacing * 4
    diffHtml += `<div style="position:absolute; left:800px; top:${baseY + 67}px; color:${defaultColor}; font-size:30px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">没有该难度</div>`
  }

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

        <div style="position:absolute; left:600px; top:827px; font-size:22px; font-family:SourceHanSans; transform:translate(-50%,-50%); line-height:1;">
          ${renderer.config.customWatermark} Generated by ${renderer.config.botName} BOT
        </div>
      </body>
    </html>
  `
}
