import { Song, Genre, current_version } from 'maimai.js'
import { Renderer } from '../renderer'
import { computeRa, getVersionName } from '../data/constants'
import { getPrimaryDifficulties } from '../utils/song-lookup'

export function renderSongInfoHtml(song: Song, renderer: Renderer): string {
  const bgUrl = renderer.getAssetUrl('mai/pic/song_bg.png')
  const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
  const coverUrl = renderer.getCoverUrl(song.id)
  const newTagUrl = renderer.getAssetUrl('mai/pic/UI_CMN_TabTitle_NewSong.png')

  const { label: typeLabel, list: difficulties } = getPrimaryDifficulties(song)
  const typeOverlayUrl = renderer.getAssetUrl(`mai/pic/${typeLabel === 'SD' ? 'SD' : 'DX'}.png`)

  const versionStr = getVersionName(song.version)
  const versionOverlayUrl = versionStr ? renderer.getAssetUrl(`mai/pic/${versionStr}.png`) : ''
  const isNewSong = typeof song.version === 'number' && song.version >= current_version

  const defaultColor = '#7c82ff'

  let layoutHtml = ''
  for (let i = 0; i < difficulties.length; i++) {
    const diff = difficulties[i]
    if (!diff) continue

    const y = 600 + 73 * i
    const color = '#fff'
    const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num

    layoutHtml += `
      <div style="position:absolute; left:181px; top:${y + 10}px; color:${color}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.level}(${diff.level_value})</div>
      <div style="position:absolute; left:315px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.curve ? diff.curve.fit_level_value?.toFixed(2) || '-' : '-'}</div>
      <div style="position:absolute; left:437px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${totalNotes}</div>
      <div style="position:absolute; left:${556 + 119 * 0}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.tap_num}</div>
      <div style="position:absolute; left:${556 + 119 * 1}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.hold_num}</div>
      <div style="position:absolute; left:${556 + 119 * 2}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.slide_num}</div>
      <div style="position:absolute; left:${556 + 119 * 3}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${typeLabel === 'SD' ? '-' : diff.touch_num}</div>
      <div style="position:absolute; left:${556 + 119 * 4}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.break_num}</div>
    `

    if (i > 1 && diff.note_designer) {
      const cy = 1030 + 47 * (i - 2)
      const charterStr = diff.note_designer.length > 20 ? diff.note_designer.substring(0, 19) + '...' : diff.note_designer
      layoutHtml += `<div style="position:absolute; left:372px; top:${cy}px; color:${defaultColor}; font-size:18px; font-family:SourceHanSans; transform:translate(-50%, -50%); white-space:nowrap; line-height:1;">${charterStr}</div>`

      const achievementList = [100.5, 100.0, 99.5, 99.0, 98.0, 97.0]
      const raValues = achievementList.map(a => computeRa(diff.level_value, a))
      raValues.forEach((val, index) => {
        const cx = 536 + 101 * index
        layoutHtml += `<div style="position:absolute; left:${cx}px; top:${cy}px; color:${defaultColor}; font-size:25px; font-family:Torus; transform:translate(-50%, -50%); white-space:nowrap; line-height:1;">${val}</div>`
      })
    }
  }

  const genreLabels: Record<string, string> = {
    [Genre.POPS_ANIME]: '流行&动漫',
    [Genre.NICONICO_VOCALOID]: 'niconico & VOCALOID',
    [Genre.TOUHOU]: '东方Project',
    [Genre.GAME_VARIETY]: '其他游戏',
    [Genre.MAIMAI]: '舞萌',
    [Genre.ONGEKI_CHUNITHM]: '音击&中二节奏',
    [Genre.UTAGE]: '宴会場'
  }
  const genreText = genreLabels[song.genre as any] || song.genre

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @font-face {
            font-family: 'SourceHanSans';
            src: url('${renderer.getAssetUrl('ResourceHanRoundedCN-Bold.ttf')}');
          }
          @font-face {
            font-family: 'Torus';
            src: url('${renderer.getAssetUrl('Torus SemiBold.otf')}');
          }
          body {
            margin: 0;
            padding: 0;
            width: 1200px;
            height: 1300px;
            background: url('${bgUrl}') no-repeat;
            background-size: cover;
            position: relative;
          }
        </style>
      </head>
      <body>
        <img src="${logoUrl}" style="position:absolute; left:65px; top:25px; width:249px; height:120px;" />
        <img src="${newTagUrl}" style="position:absolute; left:940px; top:100px; width:249px; height:120px; display:${isNewSong ? 'block' : 'none'};" />

        <div style="position:absolute; left:110px; top:180px; width:280px; height:280px; border-radius:17px 0 0 17px; overflow:hidden;">
          <img src="${coverUrl}" style="width:100%; height:100%;" />
        </div>

        <img src="${versionOverlayUrl}" style="position:absolute; left:800px; top:370px; width:182px; height:90px;" onerror="this.style.display='none'" />
        <img src="${typeOverlayUrl}" style="position:absolute; left:410px; top:375px; width:80px; height:30px;" onerror="this.style.display='none'" />

        <!-- Metadata -->
        <div style="position:absolute; left:405px; top:220px; color:${defaultColor}; font-size:28px; font-family:SourceHanSans; transform:translateY(-50%); white-space:nowrap; max-width:700px; overflow:hidden; text-overflow:ellipsis;">${song.title}</div>
        <div style="position:absolute; left:407px; top:265px; color:${defaultColor}; font-size:20px; font-family:SourceHanSans; transform:translateY(-50%); white-space:nowrap; max-width:700px; overflow:hidden; text-overflow:ellipsis;">${song.artist}</div>
        <div style="position:absolute; left:460px; top:330px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translateY(-50%);">${song.bpm}</div>
        <div style="position:absolute; left:405px; top:435px; color:${defaultColor}; font-size:28px; font-family:Torus; transform:translateY(-50%);">ID ${song.id}</div>
        <div style="position:absolute; left:665px; top:435px; color:${defaultColor}; font-size:24px; font-family:SourceHanSans; transform:translate(-50%, -50%);">${genreText}</div>

        ${layoutHtml}

        <div style="position:absolute; left:600px; top:1212px; color:${defaultColor}; font-size:22px; font-family:SourceHanSans; transform:translate(-50%, -50%);">${renderer.config.customWatermark} Generated by ${renderer.config.botName} BOT</div>
      </body>
    </html>
  `
}
