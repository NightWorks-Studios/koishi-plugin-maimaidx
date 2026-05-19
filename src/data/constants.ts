/**
 * 从原插件 __init__.py 移植的常量定义
 */

// 每页显示歌曲数
export const SONGS_PER_PAGE = 25

// 难度名称
export const diffs = ['Basic', 'Advanced', 'Expert', 'Master', 'Re:Master']
export const diffColors = ['#22bb5b', '#fb9c2c', '#f64861', '#9e45e2', '#ba67f8']

// 原插件精确颜色 (RGBA → CSS)
export const bg_color = ['rgba(111,212,61,1)', 'rgba(248,183,9,1)', 'rgba(255,129,141,1)', 'rgba(159,81,220,1)', 'rgba(219,170,255,1)']
export const t_color = ['#ffffff', '#ffffff', '#ffffff', '#ffffff', 'rgba(138,0,226,1)']
export const id_color = ['rgba(129,217,85,1)', 'rgba(245,189,21,1)', 'rgba(255,129,141,1)', 'rgba(159,81,220,1)', 'rgba(138,0,226,1)']
export const text_color = 'rgba(124,129,255,1)'

// 评级列表
export const scoreRank = ['d', 'c', 'b', 'bb', 'bbb', 'a', 'aa', 'aaa', 's', 's+', 'ss', 'ss+', 'sss', 'sss+']
export const score_Rank = ['d', 'c', 'b', 'bb', 'bbb', 'a', 'aa', 'aaa', 's', 'sp', 'ss', 'ssp', 'sss', 'sssp']
export const score_Rank_l: Record<string, string> = {
  'd': 'D', 'c': 'C', 'b': 'B', 'bb': 'BB', 'bbb': 'BBB',
  'a': 'A', 'aa': 'AA', 'aaa': 'AAA', 's': 'S', 'sp': 'Sp',
  'ss': 'SS', 'ssp': 'SSp', 'sss': 'SSS', 'sssp': 'SSSp'
}

// FC/FS 图标映射
export const fcl: Record<string, string> = { 'fc': 'FC', 'fcp': 'FCp', 'ap': 'AP', 'app': 'APp' }
export const fsl: Record<string, string> = { 'fs': 'FS', 'fsp': 'FSp', 'fsd': 'FSD', 'fdx': 'FSD', 'fsdp': 'FSDp', 'fdxp': 'FSDp', 'sync': 'Sync' }

// 等级列表
export const levelList = [
  '1', '2', '3', '4', '5', '6', '7', '7+', '8', '8+',
  '9', '9+', '10', '10+', '11', '11+', '12', '12+',
  '13', '13+', '14', '14+', '15'
]

// 达成率与底分系数
export const achievementList = [50.0, 60.0, 70.0, 75.0, 80.0, 90.0, 94.0, 97.0, 98.0, 99.0, 99.5, 100.0, 100.5]
export const BaseRaSpp = [7.0, 8.0, 9.6, 11.2, 12.0, 13.6, 15.2, 16.8, 20.0, 20.3, 20.8, 21.1, 21.6, 22.4]

// 版本映射
export const plate_to_sd_version: Record<string, string> = {
  '初': 'maimai', '真': 'maimai PLUS', '超': 'maimai GreeN',
  '檄': 'maimai GreeN PLUS', '橙': 'maimai ORANGE', '暁': 'maimai ORANGE PLUS',
  '晓': 'maimai ORANGE PLUS', '桃': 'maimai PiNK', '櫻': 'maimai PiNK PLUS',
  '樱': 'maimai PiNK PLUS', '紫': 'maimai MURASAKi', '菫': 'maimai MURASAKi PLUS',
  '堇': 'maimai MURASAKi PLUS', '白': 'maimai MiLK', '雪': 'MiLK PLUS',
  '輝': 'maimai FiNALE', '辉': 'maimai FiNALE'
}

export const plate_to_dx_version: Record<string, string> = {
  ...plate_to_sd_version,
  '熊': 'maimai でらっくす', '華': 'maimai でらっくす PLUS', '华': 'maimai でらっくす PLUS',
  '爽': 'maimai でらっくす Splash', '煌': 'maimai でらっくす Splash PLUS',
  '宙': 'maimai でらっくす UNiVERSE', '星': 'maimai でらっくす UNiVERSE PLUS',
  '祭': 'maimai でらっくす FESTiVAL', '祝': 'maimai でらっくす FESTiVAL PLUS',
  '双': 'maimai でらっくす BUDDiES', '宴': 'maimai でらっくす BUDDiES PLUS',
  '镜': 'maimai でらっくす PRiSM', '彩': 'maimai でらっくす PRiSM PLUS'
}

// 简繁映射
export const platecn: Record<string, string> = {
  '晓': '暁', '樱': '櫻', '堇': '菫', '辉': '輝', '华': '華'
}

// 今日运势列表
export const wm_list = [
  '拼机', '推分', '越级', '下埋', '夜勤',
  '练底力', '练手法', '打旧框', '干饭', '抓绝赞', '收歌'
]

/**
 * 计算底分 (Rating)
 */
export function computeRa(ds: number, achievement: number): number {
  let baseRa: number
  if (achievement < 50) baseRa = 7.0
  else if (achievement < 60) baseRa = 8.0
  else if (achievement < 70) baseRa = 9.6
  else if (achievement < 75) baseRa = 11.2
  else if (achievement < 80) baseRa = 12.0
  else if (achievement < 90) baseRa = 13.6
  else if (achievement < 94) baseRa = 15.2
  else if (achievement < 97) baseRa = 16.8
  else if (achievement < 98) baseRa = 20.0
  else if (achievement < 99) baseRa = 20.3
  else if (achievement < 99.5) baseRa = 20.8
  else if (achievement < 100) baseRa = 21.1
  else if (achievement < 100.5) baseRa = 21.6
  else baseRa = 22.4
  return Math.floor(ds * (Math.min(100.5, achievement) / 100) * baseRa)
}

/**
 * 计算评价等级
 */
export function computeRate(achievement: number): string {
  if (achievement < 50) return 'D'
  if (achievement < 60) return 'C'
  if (achievement < 70) return 'B'
  if (achievement < 75) return 'BB'
  if (achievement < 80) return 'BBB'
  if (achievement < 90) return 'A'
  if (achievement < 94) return 'AA'
  if (achievement < 97) return 'AAA'
  if (achievement < 98) return 'S'
  if (achievement < 99) return 'Sp'
  if (achievement < 99.5) return 'SS'
  if (achievement < 100) return 'SSp'
  if (achievement < 100.5) return 'SSS'
  return 'SSSp'
}

/**
 * 计算指定定数和达成率的分数（用于"XX的XX是多少分"命令）
 */
export function computeScoreFromDsAndAchv(ds: number, achievement: number): number {
  const b = Math.min(achievement, 100.5)
  let coef = 0
  const thresholds: [number, number, number][] = [
    [10, 20, 0.016], [20, 30, 0.032], [30, 40, 0.048],
    [40, 50, 0.064], [50, 60, 0.08], [60, 70, 0.096],
    [70, 75, 0.112], [75, 80, 0.128], [80, 90, 0.136],
    [90, 94, 0.152], [94, 97, 0.168], [97, 98, 0.2],
    [98, 99, 0.203], [99, 99.5, 0.208], [99.5, 100, 0.211],
    [100, 100.5, 0.216]
  ]
  if (b >= 100.5 && b <= 101) coef = 0.224
  else {
    for (const [low, high, c] of thresholds) {
      if (b >= low && b < high) { coef = c; break }
    }
  }
  return Math.floor(ds * b * coef)
}
