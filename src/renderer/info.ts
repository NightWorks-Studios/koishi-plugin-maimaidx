import { Song, Genre, current_version } from 'maimai.js'
import { Renderer } from '../renderer'
import { computeRa, getVersionName, diffs, bg_color, t_color } from '../data/constants'
import { getPrimaryDifficulties } from '../utils/song-lookup'
import { escapeHtml } from '../utils/html'

export function renderSongInfoHtml(song: Song, renderer: Renderer): string {
  const coverUrl = renderer.getCoverUrl(song.id)
  const { label: typeLabel, list: difficulties } = getPrimaryDifficulties(song)
  const versionStr = getVersionName(song.version)
  const isNewSong = typeof song.version === 'number' && song.version >= current_version

  const genreLabels: Record<string, string> = {
    [Genre.POPS_ANIME]: '流行&动漫',
    [Genre.NICONICO_VOCALOID]: 'niconico & VOCALOID',
    [Genre.TOUHOU]: '东方Project',
    [Genre.GAME_VARIETY]: '其他游戏',
    [Genre.MAIMAI]: '舞萌',
    [Genre.ONGEKI_CHUNITHM]: '音击&中二节奏',
    [Genre.UTAGE]: '宴会場'
  }
  const genreText = escapeHtml(genreLabels[song.genre as any] || song.genre)
  const safeTitle = escapeHtml(song.title)
  const safeArtist = escapeHtml(song.artist)
  const safeVersion = escapeHtml(versionStr)
  const safeWatermark = escapeHtml(renderer.config.customWatermark || 'Designed for maimai DX')
  const safeBotName = escapeHtml(renderer.config.botName || 'koishi-plugin-maimaidx')

  if (renderer.hasAsset('mai/pic/song_bg.png')) {
    const bgUrl = renderer.getAssetUrl('mai/pic/song_bg.png')
    const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
    const newTagUrl = renderer.getAssetUrl('mai/pic/UI_CMN_TabTitle_NewSong.png')
    const typeOverlayUrl = renderer.getAssetUrl(`mai/pic/${typeLabel === 'SD' ? 'SD' : 'DX'}.png`)
    const versionOverlayUrl = versionStr ? renderer.getAssetUrl(`mai/pic/${versionStr}.png`) : ''
    const defaultColor = '#7c82ff'

    let layoutHtml = ''
    for (let i = 0; i < difficulties.length; i++) {
      const diff = difficulties[i]
      if (!diff) continue
      const y = 600 + 73 * i
      const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num

      layoutHtml += `
        <div style="position:absolute; left:184px; top:${y + 3}px; color:#fff; font-size:21px; max-width:128px; text-align:center; white-space:nowrap; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${escapeHtml(diff.level)}(${diff.level_value})</div>
        <div style="position:absolute; left:315px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.curve ? diff.curve.fit_level_value?.toFixed(2) || '-' : '-'}</div>
        <div style="position:absolute; left:437px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${totalNotes}</div>
        <div style="position:absolute; left:556px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.tap_num}</div>
        <div style="position:absolute; left:675px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.hold_num}</div>
        <div style="position:absolute; left:794px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.slide_num}</div>
        <div style="position:absolute; left:913px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${typeLabel === 'SD' ? '-' : diff.touch_num}</div>
        <div style="position:absolute; left:1032px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.break_num}</div>
      `
      if (i > 1 && diff.note_designer) {
        const cy = 1030 + 47 * (i - 2)
        const charterStr = diff.note_designer.length > 20 ? diff.note_designer.substring(0, 19) + '...' : diff.note_designer
        layoutHtml += `<div style="position:absolute; left:372px; top:${cy}px; color:${defaultColor}; font-size:18px; font-family:SourceHanSans; transform:translate(-50%, -50%); white-space:nowrap; line-height:1;">${escapeHtml(charterStr)}</div>`
        const achievementList = [100.5, 100.0, 99.5, 99.0, 98.0, 97.0]
        achievementList.map(a => computeRa(diff.level_value, a)).forEach((val, index) => {
          layoutHtml += `<div style="position:absolute; left:${536 + 101 * index}px; top:${cy}px; color:${defaultColor}; font-size:25px; font-family:Torus; transform:translate(-50%, -50%); white-space:nowrap; line-height:1;">${val}</div>`
        })
      }
    }

    return `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8" />
    <style>
      @font-face { font-family: 'SourceHanSans'; src: url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}'); }
      @font-face { font-family: 'Torus'; src: url('${renderer.getAssetUrl('Torus SemiBold.otf')}'); }
      body { margin: 0; padding: 0; width: 1200px; height: 1300px; background: url('${bgUrl}') no-repeat; background-size: cover; position: relative; }
    </style>
  </head>
  <body>
    <img src="${logoUrl}" style="position:absolute; left:65px; top:25px; width:249px; height:120px;" />
    <img src="${newTagUrl}" style="position:absolute; left:940px; top:100px; width:249px; height:120px; display:${isNewSong ? 'block' : 'none'};" />
    <div style="position:absolute; left:110px; top:180px; width:280px; height:280px; border-radius:17px 0 0 17px; overflow:hidden;"><img src="${coverUrl}" style="width:100%; height:100%;" /></div>
    <img src="${versionOverlayUrl}" style="position:absolute; left:800px; top:370px; width:182px; height:90px;" onerror="this.style.display='none'" />
    <img src="${typeOverlayUrl}" style="position:absolute; left:410px; top:375px; width:80px; height:30px;" onerror="this.style.display='none'" />
    <div style="position:absolute; left:405px; top:220px; color:${defaultColor}; font-size:28px; font-family:SourceHanSans; transform:translateY(-50%); white-space:nowrap; max-width:700px; overflow:hidden; text-overflow:ellipsis;">${safeTitle}</div>
    <div style="position:absolute; left:407px; top:265px; color:${defaultColor}; font-size:20px; font-family:SourceHanSans; transform:translateY(-50%); white-space:nowrap; max-width:700px; overflow:hidden; text-overflow:ellipsis;">${safeArtist}</div>
    <div style="position:absolute; left:460px; top:330px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translateY(-50%);">${song.bpm}</div>
    <div style="position:absolute; left:405px; top:435px; color:${defaultColor}; font-size:28px; font-family:Torus; transform:translateY(-50%);">ID ${song.id}</div>
    <div style="position:absolute; left:665px; top:435px; color:${defaultColor}; font-size:24px; font-family:SourceHanSans; transform:translate(-50%, -50%);">${genreText}</div>
    ${layoutHtml}
    <div style="position:absolute; left:600px; top:1212px; color:${defaultColor}; font-size:22px; font-family:SourceHanSans; transform:translate(-50%, -50%); white-space:nowrap;">${safeWatermark} Generated by ${safeBotName} BOT</div>
  </body>
</html>`
  }

  // === 现代 CSS 自适应渲染 ===
  const notesRows = difficulties.map((diff, i) => {
    const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num
    return `
      <tr>
        <td><span class="diff-pill" style="background:${bg_color[i] || bg_color[3]};color:${t_color[i] || '#fff'};">${diffs[i] || i} ${escapeHtml(diff.level)} (${diff.level_value})</span></td>
        <td>${diff.curve?.fit_level_value ? diff.curve.fit_level_value.toFixed(2) : '-'}</td>
        <td><b>${totalNotes}</b></td>
        <td>${diff.tap_num}</td>
        <td>${diff.hold_num}</td>
        <td>${diff.slide_num}</td>
        <td>${typeLabel === 'SD' ? '-' : diff.touch_num}</td>
        <td>${diff.break_num}</td>
      </tr>
    `
  }).join('')

  const raRows = difficulties.slice(2).map((diff, idx) => {
    const i = idx + 2
    const achvs = [100.5, 100.0, 99.5, 99.0, 98.0, 97.0]
    return `
      <tr>
        <td><span class="diff-pill" style="background:${bg_color[i] || bg_color[3]};color:${t_color[i] || '#fff'};">${diffs[i]}</span></td>
        <td class="charter">${escapeHtml(diff.note_designer || '-')}</td>
        ${achvs.map(a => `<td><b>${computeRa(diff.level_value, a)}</b></td>`).join('')}
      </tr>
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
    padding: 32px 36px 26px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(160deg, #6875f7 0%, #9abaff 38%, #d6f5ec 82%, #ffffff 100%);
    color: #24294a;
  }
  .hero {
    display: flex;
    gap: 26px;
    padding: 24px;
    border-radius: 22px;
    background: rgba(255,255,255,0.92);
    box-shadow: 0 10px 28px rgba(62, 76, 160, 0.14);
    margin-bottom: 20px;
    position: relative;
  }
  .cover {
    width: 240px;
    height: 240px;
    border-radius: 16px;
    object-fit: cover;
    flex-shrink: 0;
    box-shadow: 0 8px 20px rgba(45, 55, 115, 0.22);
  }
  .info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between; }
  .title { font-size: 32px; font-weight: 900; color: #2f3a99; line-height: 1.2; }
  .artist { margin-top: 6px; font-size: 18px; color: #5b6592; font-weight: 600; }
  .tags { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
  .tag {
    padding: 6px 14px;
    border-radius: 999px;
    background: #eef1fc;
    color: #3d48b0;
    font-size: 14px;
    font-weight: 800;
  }
  .tag.dx { background: #ff7043; color: #fff; }
  .tag.sd { background: #42a5f5; color: #fff; }
  .new-badge {
    position: absolute;
    top: 20px;
    right: 24px;
    padding: 6px 16px;
    border-radius: 999px;
    background: linear-gradient(135deg, #ff7043, #ffca28);
    color: #fff;
    font-size: 14px;
    font-weight: 900;
  }
  .panel {
    background: rgba(255,255,255,0.92);
    border-radius: 18px;
    padding: 18px 22px;
    box-shadow: 0 6px 20px rgba(60, 74, 150, 0.08);
    margin-bottom: 18px;
  }
  .panel-title { font-size: 18px; font-weight: 800; color: #3641a6; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; text-align: center; }
  th { padding: 10px 8px; font-size: 14px; color: #646f9c; border-bottom: 2px solid #e6eaf9; }
  td { padding: 11px 8px; font-size: 16px; border-bottom: 1px solid #eef1fa; color: #2b336b; }
  tr:last-child td { border-bottom: none; }
  .diff-pill {
    display: inline-block;
    padding: 4px 12px;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 800;
    min-width: 130px;
  }
  .charter { max-width: 240px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14px; }
  .footer { text-align: center; font-size: 14px; font-weight: 600; color: #5561b8; }
</style>
</head>
<body>
  <div class="hero">
    <div class="new-badge" data-asset="UI_CMN_TabTitle_NewSong.png" style="display:${isNewSong ? 'block' : 'none'};">NEW SONG</div>
    <img src="${coverUrl}" class="cover" />
    <div class="info">
      <div>
        <div class="title">${safeTitle}</div>
        <div class="artist">${safeArtist}</div>
      </div>
      <div class="tags">
        <span class="tag ${typeLabel === 'SD' ? 'sd' : 'dx'}">${typeLabel}</span>
        <span class="tag">ID ${song.id}</span>
        <span class="tag">BPM ${song.bpm}</span>
        <span class="tag">${genreText}</span>
        ${safeVersion ? `<span class="tag">${safeVersion}</span>` : ''}
      </div>
    </div>
  </div>

  <div class="panel">
    <div class="panel-title">各难度谱面物量与拟合定数</div>
    <table>
      <thead><tr><th>难度 / 定数</th><th>拟合</th><th>总物量</th><th>TAP</th><th>HOLD</th><th>SLIDE</th><th>TOUCH</th><th>BREAK</th></tr></thead>
      <tbody>${notesRows}</tbody>
    </table>
  </div>

  ${raRows ? `
  <div class="panel">
    <div class="panel-title">谱师与理论底分表 (ScoreCoefficient)</div>
    <table>
      <thead><tr><th>难度</th><th>谱师</th><th>SSS+ (100.5)</th><th>SSS (100.0)</th><th>SS+ (99.5)</th><th>SS (99.0)</th><th>S+ (98.0)</th><th>S (97.0)</th></tr></thead>
      <tbody>${raRows}</tbody>
    </table>
  </div>` : ''}

  <div class="footer">${safeWatermark} · Generated by ${safeBotName}</div>
</body>
</html>`
}
