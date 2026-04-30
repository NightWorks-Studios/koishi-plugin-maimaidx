import { DivingFishPlayer, PlayerBests, ScoreExtend, RateType, FCType, FSType } from 'maimai.js'
import { Renderer } from '../renderer'

// 辅助方法格式化
function padRating(rating: number) {
  return rating.toString().padStart(5, '0')
}

function getRatingIcon(rating: number) {
  let num = '01'
  if (rating < 1000) num = '01'
  else if (rating < 2000) num = '02'
  else if (rating < 4000) num = '03'
  else if (rating < 7000) num = '04'
  else if (rating < 10000) num = '05'
  else if (rating < 12000) num = '06'
  else if (rating < 13000) num = '07'
  else if (rating < 14000) num = '08'
  else if (rating < 14500) num = '09'
  else if (rating < 15000) num = '10'
  else num = '11'
  return `UI_CMN_DXRating_${num}.png`
}

function getDxStar(info: ScoreExtend) {
  if (!info.dx_score || !info.level_dx_score) return 0;
  const dx = (info.dx_score / info.level_dx_score) * 100;
  if (dx <= 85) return 0;
  if (dx <= 90) return 1;
  if (dx <= 93) return 2;
  if (dx <= 95) return 3;
  if (dx <= 97) return 4;
  return 5;
}

const getEnumStr = (val: any, enumObj: any) => {
  if (val === undefined || val === null || val === '') return ''
  if (typeof val === 'number') return enumObj[val] || ''
  return String(val)
}

const formatIconName = (val: any) => {
  if (!val) return ''
  return String(val).toLowerCase().replace(/\+/g, 'p').replace(/^./, (c) => c.toUpperCase())
}

const formatRateName = (val: any) => {
  if (!val) return ''
  const str = String(val)
  // e.g. ss+ -> SSp, sss -> SSS, sp -> Sp
  return str.toUpperCase().replace(/\+P/g, 'p').replace(/\+/g, 'p').replace(/P$/g, 'p')
}

export function renderB50Html(player: DivingFishPlayer, bests: PlayerBests, renderer: Renderer): string {
  // 从 maimai.js 获取的数据构建 HTML
  
  const bgUrl = renderer.getAssetUrl('mai/pic/b50_bg.png')
  const logoUrl = renderer.getAssetUrl('mai/pic/logo.png')
  const basePath = renderer.getAssetUrl('mai/pic/')
  const ratingPic = renderer.getAssetUrl('mai/pic/' + getRatingIcon(player.rating))
  
  let matchLevelSuffix = player.additional_rating <= 10 ? 
    player.additional_rating.toString().padStart(2, '0') : 
    (player.additional_rating + 1).toString().padStart(2, '0')
  const matchLevel = renderer.getAssetUrl('mai/pic/UI_DNM_DaniPlate_' + matchLevelSuffix + '.png')
  
  const classLevel = renderer.getAssetUrl('mai/pic/UI_FBR_Class_00.png')
  const shougou = renderer.getAssetUrl('mai/pic/UI_CMN_Shougou_Rainbow.png')

  // Diff 样式映射常量
  const diffMap = ['basic', 'advanced', 'expert', 'master', 'remaster']
  const idColors = ['#81d955', '#f5bd15', '#ff818d', '#9f51dc', '#8a00e2']
  const textColors = ['#fff', '#fff', '#fff', '#fff', '#8a00e2']

  const renderCard = (info: ScoreExtend, x: number, y: number, isBest: boolean) => {
    // 处理各种图标状态映射
    const typeLabel = info.type === 'standard' ? 'SD' : 'DX' 
    const diff = diffMap[info.level_index]
    const coverUrl = renderer.getCoverUrl(info.id)
    const versionUrl = renderer.getAssetUrl(`mai/pic/${typeLabel}.png`)
    
    // Icons
    const rawRate = getEnumStr(info.rate, RateType)
    const rateName = formatRateName(rawRate)
    const rateHtml = rateName ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_TTR_Rank_${rateName}.png`)}" style="position:absolute;left:92px;top:78px;width:63px;height:28px;"/>` : ''

    const rawFc = getEnumStr(info.fc, FCType)
    const fcName = rawFc ? String(rawFc).toUpperCase().replace(/\+/g, 'p').replace(/P$/g, 'p') : ''
    const fcHtml = (fcName && fcName.toLowerCase() !== 'sync') ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fcName}.png`)}" style="position:absolute;left:154px;top:77px;width:34px;height:34px;"/>` : ''
    
    const rawFs = getEnumStr(info.fs, FSType)
    const fsName = rawFs ? String(rawFs).toUpperCase().replace(/\+/g, 'p').replace(/P$/g, 'p') : ''
    // Handle 'sync' matching properly (capitalized as Sync)
    const fsFixedName = String(rawFs || '').toLowerCase() === 'sync' ? 'Sync' : fsName
    const fsHtml = fsFixedName ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_MSS_MBase_Icon_${fsFixedName}.png`)}" style="position:absolute;left:185px;top:77px;width:34px;height:34px;"/>` : ''

    const dxStarNum = getDxStar(info)
    const dxStarHtml = dxStarNum > 0 ? `<img src="${renderer.getAssetUrl(`mai/pic/UI_GAM_Gauge_DXScoreIcon_0${dxStarNum}.png`)}" style="position:absolute;left:217px;top:80px;width:47px;height:26px;"/>` : ''
    
    // 各种偏移与文字按照原来的 pillow 代码严格 1:1 指定
    const ratingStr = info.dx_rating?.toString() || '0'
    const achv = info.achievements?.toFixed(4) + '%'

    return `
      <div style="position: absolute; left: ${x}px; top: ${y}px; width: 260px; height: 100px;">
        <img src="${renderer.getAssetUrl(`mai/pic/b50_score_${diff}.png`)}" style="position:absolute;left:0;top:0;"/>
        <img src="${coverUrl}" style="position:absolute;left:12px;top:12px;width:75px;height:75px;" />
        <img src="${versionUrl}" style="position:absolute;left:51px;top:91px;width:37px;height:14px;"/>
        ${rateHtml}
        ${fcHtml}
        ${fsHtml}
        ${dxStarHtml}
        
        <div style="position:absolute; left:26px; top:98px; color:${idColors[info.level_index]}; font-size:13px; transform:translate(-50%, -50%); font-family: Torus; line-height: 1;">${info.id}</div>
        
        <div style="position:absolute; left:93px; top:14px; color:${textColors[info.level_index]}; font-size:14px; font-family: SourceHanSans; transform:translateY(-50%); white-space:nowrap; width:155px; overflow:hidden; text-overflow:ellipsis; line-height: 1;">${info.title}</div>
        
        <div style="position:absolute; left:93px; top:38px; color:${textColors[info.level_index]}; font-size:30px; font-family: Torus; transform:translateY(-48%); line-height: 1; letter-spacing: -0.5px;">${achv}</div>
        
        <div style="position:absolute; left:219px; top:65px; color:${textColors[info.level_index]}; font-size:15px; transform:translate(-50%, -50%); font-family: Torus; line-height: 1;">${info.dx_score || 0}/${info.level_dx_score || 0}</div>
        
        <div style="position:absolute; left:93px; top:65px; color:${textColors[info.level_index]}; font-size:15px; transform:translateY(-50%); font-family: Torus; line-height: 1;">${info.level_value} -> ${ratingStr}</div>
      </div>
    `
  }

  // Bests
  let sdHtml = ''
  let ySd = 235
  bests.scores_b35.forEach((info, index) => {
    const row = Math.floor(index / 5)
    const col = index % 5
    const x = 16 + col * 276
    const y = ySd + row * 114
    sdHtml += renderCard(info, x, y, true)
  })

  let dxHtml = ''
  let yDx = 1085
  bests.scores_b15.forEach((info, index) => {
    const row = Math.floor(index / 5)
    const col = index % 5
    const x = 16 + col * 276
    const y = yDx + row * 114
    dxHtml += renderCard(info, x, y, false)
  })

  // 拼接大图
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
            width: 1400px;
            height: 1650px;
            background: url('${bgUrl}');
            background-size: cover;
            position: relative;
          }
        </style>
      </head>
      <body>
        <img src="${logoUrl}" style="position:absolute; left:14px; top:60px; width:249px; height:120px;" />
        
        <!-- Player Info -->
        <img src="${renderer.getAssetUrl('mai/pic/UI_Plate_300501.png')}" style="position:absolute; left:300px; top:60px; width:800px; height:130px;" />
        <img src="${renderer.getAssetUrl('mai/pic/UI_Icon_309503.png')}" style="position:absolute; left:305px; top:65px; width:120px; height:120px;" />
        
        <img src="${ratingPic}" style="position:absolute; left:435px; top:72px; width:186px; height:35px;" />
        ${padRating(player.rating).split('').map((char, n) => `<img src="${renderer.getAssetUrl(`mai/pic/UI_NUM_Drating_${char}.png`)}" style="position:absolute; left:${520 + 15 * n}px; top:80px; width:17px; height:20px;" />`).join('\n        ')}
        <img src="${renderer.getAssetUrl('mai/pic/Name.png')}" style="position:absolute; left:435px; top:115px;" />
        <img src="${matchLevel}" style="position:absolute; left:625px; top:120px; width:80px; height:32px;" />
        <img src="${classLevel}" style="position:absolute; left:620px; top:60px; width:90px; height:54px;" />
        <img src="${shougou}" style="position:absolute; left:435px; top:160px; width:270px; height:27px;" />
        
        <div style="position:absolute; left:445px; top:135px; color:#000; font-size:25px; font-family: SourceHanSans; transform:translateY(-50%); line-height: 1;">${player.nickname || player.name || 'Unknown'}</div>
        
        <div style="position:absolute; left:570px; top:172px; color:#000; font-size:16px; font-family: Torus; transform:translate(-50%, -50%); text-shadow: 0 0 3px #fff, 0 0 3px #fff; line-height: 1;">
          B35: ${bests.rating_b35} + B15: ${bests.rating_b15} = ${bests.rating}
        </div>
        
        <!-- Generated Watermark -->
        <div style="position:absolute; left:700px; top:1570px; color:#7c81ff; font-size:25px; font-family: SourceHanSans; transform:translate(-50%, -50%); text-shadow: 0 0 4px #fff, 0 0 4px #fff; line-height: 1;">
          ${renderer.config.customWatermark} Generated by ${renderer.config.botName}
        </div>

        <!-- Cards -->
        ${sdHtml}
        ${dxHtml}

      </body>
    </html>
  `
}
