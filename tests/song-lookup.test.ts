import { describe, it, expect, vi } from 'vitest'
import { findSongByKeyword, searchSongsByAlias, getChartGroups } from '../src/utils/song-lookup'

const song1: any = {
  id: 834,
  title: 'PANDORA PARADOXXX',
  aliases: ['潘多拉', '白潘'],
  difficulties: {
    standard: [{ level: '15', level_value: 15.0 }],
    dx: [{ level: '14+', level_value: 14.8 }],
    utage: [],
  },
}

const song2: any = {
  id: 799,
  title: 'Oshama Scramble!',
  aliases: ['猫猫舞', '牛奶'],
  difficulties: {
    standard: [{ level: '13', level_value: 13.4 }],
    dx: [],
    utage: [],
  },
}

function makeSongsClient() {
  return {
    by_id: vi.fn(async (id: number) => [song1, song2].find(s => s.id === id)),
    by_title: vi.fn(async (t: string) => [song1, song2].find(s => s.title === t)),
    // maimai.js 2.0 contract: by_alias returns Song | undefined (NOT Song[])
    by_alias: vi.fn(async (a: string) => [song1, song2].find(s => s.aliases.includes(a))),
    get_all: vi.fn(async () => [song1, song2]),
  } as any
}

describe('song-lookup helpers (maimai.js 2.0 by_alias contract)', () => {
  it('resolves exact alias returning single Song without breaking on undefined.length', async () => {
    const client = makeSongsClient()
    const res = await findSongByKeyword(client, '白潘')
    expect(res.exact?.id).toBe(834)
  })

  it('falls back to partial alias search across get_all', async () => {
    const client = makeSongsClient()
    const res = await searchSongsByAlias(client, '猫猫')
    expect(res).toHaveLength(1)
    expect(res[0].id).toBe(799)
  })

  it('returns both SD and DX chart groups without dropping SD', () => {
    const groups = getChartGroups(song1)
    expect(groups.map(g => g.label)).toEqual(['SD', 'DX'])
  })
})
