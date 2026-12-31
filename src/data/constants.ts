import { FCType, FSType, ScoreCoefficient, divingfish_to_version } from 'maimai.js'

/**
 * 从原插件 __init__.py 移植的常量定义与 maimai.js 2.0 辅助函数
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
  '镜': 'maimai でらっくす PRiSM', '鏡': 'maimai でらっくす PRiSM',
  '彩': 'maimai でらっくす PRiSM PLUS',
  '丸': 'maimai でらっくす CiRCLE',
  '回': 'maimai でらっくす CiRCLE PLUS', '廻': 'maimai でらっくす CiRCLE PLUS',
}

// 简繁映射
export const platecn: Record<string, string> = {
  '晓': '暁', '樱': '櫻', '堇': '菫', '辉': '輝', '华': '華', '镜': '鏡'
}

// 今日运势列表
export const wm_list = [
  '拼机', '推分', '越级', '下埋', '夜勤',
  '练底力', '练手法', '打旧框', '干饭', '抓绝赞', '收歌'
]

/**
 * 将 maimai.js 2.0 数值枚举 FCType 或旧字符串规范化为小写键：
 * 'fc' | 'fcp' | 'ap' | 'app' | ''
 * 注意：FCType.APP === 0，必须显式判断 !== null && !== undefined。
 */
export function normalizeFcKey(fc: FCType | string | null | undefined): '' | 'fc' | 'fcp' | 'ap' | 'app' {
  if (fc === null || fc === undefined || fc === '') return ''
  if (typeof fc === 'number') {
    switch (fc) {
      case FCType.APP: return 'app'
      case FCType.AP: return 'ap'
      case FCType.FCP: return 'fcp'
      case FCType.FC: return 'fc'
      default: return ''
    }
  }
  const s = String(fc).trim().toLowerCase().replace(/\+/g, 'p')
  if (s === 'app' || s === 'ap' || s === 'fcp' || s === 'fc') return s
  return ''
}

/**
 * 将 maimai.js 2.0 数值枚举 FSType 或旧字符串规范化为小写键：
 * 'sync' | 'fs' | 'fsp' | 'fsd' | 'fsdp' | ''
 * 注意：FSType.SYNC === 0，必须显式判断 !== null && !== undefined。
 */
export function normalizeFsKey(fs: FSType | string | null | undefined): '' | 'sync' | 'fs' | 'fsp' | 'fsd' | 'fsdp' {
  if (fs === null || fs === undefined || fs === '') return ''
  if (typeof fs === 'number') {
    switch (fs) {
      case FSType.SYNC: return 'sync'
      case FSType.FS: return 'fs'
      case FSType.FSP: return 'fsp'
      case FSType.FSD: return 'fsd'
      case FSType.FSDP: return 'fsdp'
      default: return ''
    }
  }
  const s = String(fs).trim().toLowerCase().replace(/\+/g, 'p')
  if (s === 'sync' || s === 'fs' || s === 'fsp') return s
  if (s === 'fsd' || s === 'fdx') return 'fsd'
  if (s === 'fsdp' || s === 'fdxp') return 'fsdp'
  return ''
}

/**
 * 将 FC 值转为可比较的阶梯等级：fc=0, fcp=1, ap=2, app=3, 无=-1
 */
export function getFcRank(fc: FCType | string | null | undefined): number {
  const key = normalizeFcKey(fc)
  if (!key) return -1
  return ['fc', 'fcp', 'ap', 'app'].indexOf(key)
}

/**
 * 将 FS 值转为可比较的阶梯等级：sync=0, fs=1, fsp=2, fsd=3, fsdp=4, 无=-1
 */
export function getFsRank(fs: FSType | string | null | undefined): number {
  const key = normalizeFsKey(fs)
  if (!key) return -1
  return ['sync', 'fs', 'fsp', 'fsd', 'fsdp'].indexOf(key)
}

/**
 * 将 maimai.js 的数值版本号（如 24000）映射为水鱼版本字符串（如 'maimai でらっくす BUDDiES'）
 */
export function getVersionName(version: number | string | undefined): string {
  if (version === undefined || version === null || version === '') return ''
  if (typeof version === 'string') return version
  const entries = Object.entries(divingfish_to_version).sort((a, b) => a[1] - b[1])
  let matched = ''
  let bestV = -1
  for (const [name, v] of entries) {
    if (v <= version) {
      if (v > bestV) {
        bestV = v
        matched = name
      }
    } else {
      break
    }
  }
  return matched || String(version)
}

/**
 * 计算底分 (Rating)，委托给 maimai.js 2.0 ScoreCoefficient（支持 CiRCLE SSS+ AP/AP+ +1 奖励）
 */
export function computeRa(ds: number, achievement: number, fc?: FCType | null): number {
  if (!Number.isFinite(ds) || !Number.isFinite(achievement) || ds <= 0 || achievement < 0) return 0
  return new ScoreCoefficient(achievement, fc ?? undefined).ra(ds)
}

/**
 * 计算评价等级（图标后缀）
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
export function computeScoreFromDsAndAchv(ds: number, achievement: number, fc?: FCType | null): number {
  if (!Number.isFinite(ds) || !Number.isFinite(achievement) || ds <= 0 || achievement < 0 || achievement > 101) {
    return 0
  }
  return computeRa(ds, achievement, fc)
}
