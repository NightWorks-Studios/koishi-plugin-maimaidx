import { Song } from 'maimai.js'
import { Renderer } from '../renderer'
import { bg_color, t_color, computeRate, fcl, fsl, normalizeFcKey, normalizeFsKey } from '../data/constants'
import { buildNativeThemeChrome } from './native-theme'
import { escapeHtml } from '../utils/html'

export interface PlateTableItem {
  song: Song
  levelIndex: number
  level: string
  ds: number
  type: 'SD' | 'DX'
  cleared: boolean
  score?: {
    achievements?: number
    fc?: any
    fs?: any
  }
}

export interface PlateTableData {
  plateName: string
  playerName?: string
  clearedCount: number
  totalCount: number
  items: PlateTableItem[]
}

/**
 * 渲染牌子完成表视觉图（按定数降序分组，展示每首曲目封面、难度色条、达成状态与总进度条）
 */
export function renderPlateTableHtml(data: PlateTableData, renderer: Renderer): string {
  const { plateName, playerName, clearedCount, totalCount, items } = data
  const native = buildNativeThemeChrome(renderer, 1360)
  const isSafePlateFile = plateName.length > 0 && !/[/\\]|\.\.|\0/.test(plateName)
  const plateBannerRel = isSafePlateFile ? `mai/plate_version/${plateName}.png` : ''
  const plateBannerHtml = native.enabled && plateBannerRel && renderer.hasAsset(plateBannerRel)
    ? `<img src="${renderer.getAssetUrl(plateBannerRel)}" style="height:56px;width:auto;border-radius:8px;box-shadow:0 3px 10px rgba(40,50,120,0.22);" />`
    : ''
  const percent = totalCount > 0 ? ((clearedCount / totalCount) * 100).toFixed(1) : '0.0'
  const remainedCount = Math.max(0, totalCount - clearedCount)
  const safePlateName = escapeHtml(plateName)
  const safePlayerName = playerName ? escapeHtml(playerName) : ''

  // 按等级分组（从高到低）
  const levelOrder = ['15', '14+', '14', '13+', '13', '12+', '12', '11+', '11', '10+', '10', '9+', '9', '8+', '8', '7+', '7', '6', '5', '4', '3', '2', '1']
  const groups = new Map<string, PlateTableItem[]>()
  for (const item of items) {
    const key = item.level || '?'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(item)
  }
  const sortedLevels = [...groups.keys()].sort((a, b) => {
    const ia = levelOrder.indexOf(a)
    const ib = levelOrder.indexOf(b)
    if (ia >= 0 && ib >= 0) return ia - ib
    if (ia >= 0) return -1
    if (ib >= 0) return 1
    return b.localeCompare(a)
  })

  const sectionsHtml = sortedLevels.map(lv => {
    const list = groups.get(lv)!.sort((a, b) => Number(a.cleared) - Number(b.cleared) || (Number(b.ds) || 0) - (Number(a.ds) || 0) || a.song.id - b.song.id)
    const lvCleared = list.filter(i => i.cleared).length
    const cards = list.map(item => {
      const coverUrl = renderer.getCoverUrl(item.song.id)
      const diffBg = bg_color[item.levelIndex] || bg_color[3]
      const diffText = t_color[item.levelIndex] || '#fff'
      const rawAchv = item.score?.achievements
      const achv = typeof rawAchv === 'number' && Number.isFinite(rawAchv) ? rawAchv : undefined
      const rate = achv !== undefined ? computeRate(achv) : ''
      const fcKey = normalizeFcKey(item.score?.fc)
      const fsKey = normalizeFsKey(item.score?.fs)
      const badgeText = fcKey ? fcl[fcKey] : fsKey ? fsl[fsKey] : rate
      const safeType = item.type === 'SD' ? 'SD' : 'DX'

      return `
        <div class="cell ${item.cleared ? 'done' : 'todo'}">
          <div class="cover-wrap">
            <img src="${coverUrl}" class="cover" />
            <span class="type-tag ${safeType.toLowerCase()}">${safeType}</span>
            ${item.cleared ? '<div class="done-mask"><span>CLEAR</span></div>' : ''}
            ${badgeText ? `<span class="badge-pill">${escapeHtml(badgeText)}</span>` : ''}
          </div>
          <div class="id-bar" style="background:${diffBg};color:${diffText};">${escapeHtml(item.song.id)}</div>
          <div class="achv-bar">${achv !== undefined ? `${achv.toFixed(2)}%` : '未游玩'}</div>
        </div>
      `
    }).join('')

    return `
      <div class="group">
        <div class="group-title">
          <span class="lv-pill">Lv.${escapeHtml(lv)}</span>
          <span class="lv-stat">${lvCleared} / ${list.length}</span>
        </div>
        <div class="cells">${cards}</div>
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
    width: 1360px;
    padding: 32px 36px 26px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(180deg, #7580ff 0%, #bfeede 38%, #f8fbff 100%);
    color: #24294a;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 28px;
    border-radius: 20px;
    background: rgba(255, 255, 255, 0.90);
    box-shadow: 0 8px 24px rgba(74, 88, 175, 0.14);
    margin-bottom: 22px;
  }
  .title {
    font-size: 36px;
    font-weight: 800;
    color: #3d48b0;
  }
  .sub {
    margin-top: 6px;
    font-size: 16px;
    color: #5b6590;
  }
  .progress-box {
    width: 440px;
  }
  .progress-meta {
    display: flex;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 700;
    color: #35409e;
    margin-bottom: 8px;
  }
  .progress-track {
    width: 100%;
    height: 18px;
    border-radius: 999px;
    background: #e4e9fb;
    overflow: hidden;
  }
  .progress-fill {
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #5c6bc0, #26a69a);
  }
  .group {
    background: rgba(255, 255, 255, 0.86);
    border-radius: 16px;
    padding: 14px 18px 16px;
    margin-bottom: 16px;
    box-shadow: 0 4px 16px rgba(60, 74, 150, 0.08);
  }
  .group-title {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }
  .lv-pill {
    padding: 4px 14px;
    border-radius: 999px;
    background: #4e5bc0;
    color: #fff;
    font-size: 16px;
    font-weight: 800;
  }
  .lv-stat {
    font-size: 15px;
    font-weight: 700;
    color: #536094;
  }
  .cells {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: 10px;
  }
  .cell {
    border-radius: 10px;
    overflow: hidden;
    background: #fff;
    border: 2px solid transparent;
    box-shadow: 0 3px 10px rgba(45, 55, 110, 0.09);
  }
  .cell.done { border-color: #26a69a; }
  .cell.todo { border-color: rgba(130, 140, 195, 0.25); }
  .cover-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    background: #e8ecfa;
  }
  .cover {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .type-tag {
    position: absolute;
    top: 4px;
    right: 4px;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 10px;
    font-weight: 800;
    color: #fff;
  }
  .type-tag.dx { background: #ff7043; }
  .type-tag.sd { background: #42a5f5; }
  .done-mask {
    position: absolute;
    inset: 0;
    background: rgba(24, 150, 128, 0.42);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .done-mask span {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(17, 112, 95, 0.92);
    color: #fff;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.6px;
  }
  .badge-pill {
    position: absolute;
    left: 4px;
    bottom: 4px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(34, 41, 86, 0.85);
    color: #ffd54f;
    font-size: 11px;
    font-weight: 800;
  }
  .id-bar {
    text-align: center;
    font-size: 12px;
    font-weight: 800;
    padding: 2px 0;
  }
  .achv-bar {
    text-align: center;
    font-size: 11px;
    font-weight: 700;
    color: #4b5582;
    padding: 2px 0 4px;
  }
  .footer {
    margin-top: 14px;
    text-align: center;
    font-size: 15px;
    font-weight: 600;
    color: #5561b8;
  }
${native.fontCss}
</style>
</head>
<body class="${native.bgStyle}">
  ${native.backdropHtml}
  <div class="native-content">
  <div class="${native.enabled ? 'native-sky-header' : 'header'}" style="gap:16px;">
    ${native.logoHtml}
    ${plateBannerHtml}
    <div>
      <div class="title ${native.enabled ? 'native-title-stroke' : ''}" style="${native.enabled ? 'font-size:38px;' : ''}">「${safePlateName}」牌子完成表</div>
      <div class="sub">${safePlayerName ? `玩家：${safePlayerName} · ` : ''}剩余 ${remainedCount} 首未完成（每组内未完成优先置前）</div>
    </div>
    <div class="progress-box">
      <div class="progress-meta">
        <span>完成进度：${clearedCount} / ${totalCount}</span>
        <span>${percent}%</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${percent}%;"></div>
      </div>
    </div>
  </div>
  ${sectionsHtml}
  ${native.footerHtml}
  </div>
</body>
</html>`
}
