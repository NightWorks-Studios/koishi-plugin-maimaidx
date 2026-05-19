import { Song, SongType, divingfish_to_version, Genre } from 'maimai.js'
import { Renderer } from '../renderer'

const textColors = ['#fff', '#fff', '#fff', '#fff', '#8a00e2']

export function renderSongInfoHtml(song: Song, renderer: Renderer): string {
  const bgUrl = renderer.getAssetUrl('mai/pic/song_bg.png')
  const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
  const coverUrl = renderer.getCoverUrl(song.id)
  const newTagUrl = renderer.getAssetUrl('mai/pic/UI_CMN_TabTitle_NewSong.png')
  const typeLabel = song.difficulties.dx.length > 0 ? 'DX' : 'SD' // Original takes type from music list
  const typeOverlayUrl = renderer.getAssetUrl(`mai/pic/${typeLabel}.png`)
  
  const versionLookup = Object.entries(divingfish_to_version).find(([k, v]) => v === song.version)
  const versionStr = versionLookup ? versionLookup[0] : ''
  const versionOverlayUrl = versionStr ? renderer.getAssetUrl(`mai/pic/${versionStr}.png`) : ''

  // Default color in python: (124, 130, 255, 255) => rgb(124,130,255)
  const defaultColor = '#7c82ff'

  const computeRa = (level_value: number, achievement: number) => {
    let baseRa = 0;
    if (achievement >= 100.5) baseRa = 22.4;
    else if (achievement >= 100) baseRa = 21.6;
    else if (achievement >= 99.5) baseRa = 21.1;
    else if (achievement >= 99) baseRa = 20.8;
    else if (achievement >= 98) baseRa = 20.3;
    else if (achievement >= 97) baseRa = 20.0;
    return Math.floor(level_value * (Math.min(100.5, achievement) / 100) * baseRa);
  }

  const difficulties = typeLabel === 'DX' ? song.difficulties.dx : song.difficulties.standard
  
  let layoutHtml = ''
  for (let i = 0; i < difficulties.length; i++) {
    const diff = difficulties[i]
    if (!diff) continue
    
    // y = 600 + 73 * num
    const y = 600 + 73 * i
    const color = i === 4 ? '#fff' : '#fff'

    const totalNotes = diff.tap_num + diff.hold_num + diff.slide_num + diff.touch_num + diff.break_num
    
    // Chart details row
    layoutHtml += `
      <div style="position:absolute; left:181px; top:${y+10}px; color:${color}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.level}(${diff.level_value})</div>
      <div style="position:absolute; left:315px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.curve ? diff.curve.fit_level_value?.toFixed(2) || '-' : '-'}</div>
      <div style="position:absolute; left:437px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${totalNotes}</div>
      <div style="position:absolute; left:${556 + 119 * 0}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.tap_num}</div>
      <div style="position:absolute; left:${556 + 119 * 1}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.hold_num}</div>
      <div style="position:absolute; left:${556 + 119 * 2}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.slide_num}</div>
      <div style="position:absolute; left:${556 + 119 * 3}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${typeLabel === 'SD' ? '-' : diff.touch_num}</div>
      <div style="position:absolute; left:${556 + 119 * 4}px; top:${y}px; color:${defaultColor}; font-size:30px; font-family:Torus; transform:translate(-50%, -50%); line-height:1;">${diff.break_num}</div>
    `
    // note_designer info
    if (i > 1 && diff.note_designer) {
      const cy = 1030 + 47 * (i - 2)
      // 截断超长名称
      const charterStr = diff.note_designer.length > 20 ? diff.note_designer.substring(0, 19) + "..." : diff.note_designer
      layoutHtml += `<div style="position:absolute; left:372px; top:${cy}px; color:${defaultColor}; font-size:18px; font-family:SourceHanSans; transform:translate(-50%, -50%); white-space:nowrap; line-height:1;">${charterStr}</div>`

      // 理论底分区域
      const achievementList = [100.5, 100.0, 99.5, 99.0, 98.0, 97.0]
      const raValues = achievementList.map(a => computeRa(diff.level_value, a))
      raValues.forEach((val, index) => {
        const cx = 536 + 101 * index
        layoutHtml += `<div style="position:absolute; left:${cx}px; top:${cy}px; color:${defaultColor}; font-size:25px; font-family:Torus; transform:translate(-50%, -50%); white-space:nowrap; line-height:1;">${val}</div>`
      })
    }
  }

  const genreLabels: any = {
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
        <!-- NewSong 标签 - 原插件: (940, 100) 249x120, 仅当 is_new 时显示 -->
        <img src="${newTagUrl}" style="position:absolute; left:940px; top:100px; width:249px; height:120px; display:${song.version === Object.values(divingfish_to_version).pop() ? 'block' : 'none'};" />
        
        <!-- 曲绘圆角模拟 - 原插件: (110, 180) 280x280 rounded_corners(17, (True, False, False, True)) = 左上,右上,右下,左下 -->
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
