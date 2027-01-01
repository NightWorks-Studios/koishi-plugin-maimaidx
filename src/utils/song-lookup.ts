import { MaimaiSongs, Song, SongDifficulty, SongType } from 'maimai.js'

export interface SongLookupResult {
  exact?: Song
  candidates: Song[]
}

/**
 * 统一查歌辅助：按 ID -> 精确曲名 -> 精确别名(maimai.js 2.0 返回 Song | undefined) -> 部分别名匹配
 */
export async function findSongByKeyword(songsClient: MaimaiSongs, rawKeyword: string): Promise<SongLookupResult> {
  const keyword = rawKeyword.trim()
  if (!keyword) return { candidates: [] }

  if (/^\d+$/.test(keyword)) {
    const byId = await songsClient.by_id(Number(keyword))
    if (byId) return { exact: byId, candidates: [byId] }
  }

  const byTitle = await songsClient.by_title(keyword)
  if (byTitle) return { exact: byTitle, candidates: [byTitle] }

  const byAlias = await songsClient.by_alias(keyword)
  if (byAlias) return { exact: byAlias, candidates: [byAlias] }

  // 若精确别名未命中，回退扫描所有歌曲的 aliases 做不区分大小写的包含匹配
  const lower = keyword.toLowerCase()
  const allSongs = await songsClient.get_all()
  const matched = allSongs.filter(s =>
    Array.isArray(s.aliases) && s.aliases.some(a => a.toLowerCase().includes(lower))
  )
  if (matched.length === 1) {
    return { exact: matched[0], candidates: matched }
  }
  return { candidates: matched }
}

/**
 * 通过别名查找匹配歌曲列表（先精确 by_alias，再不区分大小写部分匹配）
 */
export async function searchSongsByAlias(songsClient: MaimaiSongs, rawAlias: string): Promise<Song[]> {
  const alias = rawAlias.trim()
  if (!alias) return []

  const exact = await songsClient.by_alias(alias)
  const lower = alias.toLowerCase()
  const allSongs = await songsClient.get_all()
  const partial = allSongs.filter(s =>
    Array.isArray(s.aliases) && s.aliases.some(a => a.toLowerCase().includes(lower))
  )

  if (exact) {
    const map = new Map<number, Song>()
    map.set(exact.id, exact)
    for (const s of partial) {
      if (!map.has(s.id)) map.set(s.id, s)
    }
    return [...map.values()]
  }
  return partial
}

/**
 * 获取曲目默认展示用的谱面列表与类型标签（优先 DX，其次 SD，最后 UTAGE）
 */
export function getPrimaryDifficulties(song: Song): { type: SongType; label: 'DX' | 'SD' | 'UTAGE'; list: SongDifficulty[] } {
  if (song.difficulties.dx && song.difficulties.dx.length > 0) {
    return { type: SongType.DX, label: 'DX', list: song.difficulties.dx }
  }
  if (song.difficulties.standard && song.difficulties.standard.length > 0) {
    return { type: SongType.STANDARD, label: 'SD', list: song.difficulties.standard }
  }
  return { type: SongType.UTAGE, label: 'UTAGE', list: song.difficulties.utage || [] }
}

/**
 * 遍历曲目的全部谱面组（SD + DX，不再因存在 DX 而丢弃 SD）
 */
export function getChartGroups(song: Song): Array<{ type: SongType; label: 'SD' | 'DX'; list: SongDifficulty[] }> {
  const groups: Array<{ type: SongType; label: 'SD' | 'DX'; list: SongDifficulty[] }> = []
  if (song.difficulties.standard && song.difficulties.standard.length > 0) {
    groups.push({ type: SongType.STANDARD, label: 'SD', list: song.difficulties.standard })
  }
  if (song.difficulties.dx && song.difficulties.dx.length > 0) {
    groups.push({ type: SongType.DX, label: 'DX', list: song.difficulties.dx })
  }
  return groups
}
