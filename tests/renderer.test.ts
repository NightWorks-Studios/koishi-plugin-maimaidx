import { describe, it, expect, vi } from 'vitest'

vi.mock('koishi', () => ({
  h: {
    image: (src: any, type?: string) => ({ type: 'img', attrs: { src, type } }),
    parse: () => [],
  },
}))

import { FCType, FSType, RateType, SongType, Version, current_version, DivingFishProvider, LXNSProvider } from 'maimai.js'
import { Renderer } from '../src/renderer'
import { renderB50Html } from '../src/renderer/b50'
import { renderMinfoHtml } from '../src/renderer/minfo'
import { renderTableHtml } from '../src/renderer/table'
import { renderSongInfoHtml } from '../src/renderer/info'
import { renderHelpHtml } from '../src/renderer/help'
import { renderPlateTableHtml } from '../src/renderer/plate-table'
import { renderAnalysisHtml } from '../src/renderer/analysis'
import { renderRankingHtml } from '../src/renderer/ranking'
import { buildVariantBests } from '../src/commands/mai-score'
import { parsePagedQuery } from '../src/commands/mai-search'
import { buildPlateTableItems } from '../src/commands/mai-table'
import { renderTextToImageHtml } from '../src/utils/text-image'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { Config } from '../src/config'

const testConfig: Config = {
  defaultSource: 'diving_fish',
  fallbackSource: 'lxns',
  dfOAuthScope: 'prober:read:records prober:read:profile',
  botName: 'TestBot',
  customWatermark: 'TestWM',
  staticAssetPath: '/nonexistent-static-path',
  onlineCoverFallback: true,
  yuzuAliasWhitelist: false,
  enableAliasPush: false,
  enableQQNativeMarkdown: false,
  enableQQInlineCmd: false,
  guessTimeout: 60,
  guessCooldown: 5,
}

function makeRenderer(overrides?: Partial<Config>) {
  const renderer = new Renderer({} as any, { ...testConfig, ...overrides })
  renderer.getAssetUrl = (rel: string) => `asset://${rel}`
  return renderer
}

const sampleSong: any = {
  id: 834,
  title: 'PANDORA PARADOXXX',
  artist: '削除',
  genre: '舞萌',
  bpm: 150,
  version: Version.MAIMAI_DX_BUDDIES,
  difficulties: {
    standard: [
      { level: '7', level_value: 7.0, tap_num: 100, hold_num: 10, slide_num: 10, touch_num: 0, break_num: 5, note_designer: '-' },
      { level: '10', level_value: 10.0, tap_num: 200, hold_num: 20, slide_num: 20, touch_num: 0, break_num: 10, note_designer: '-' },
      { level: '13+', level_value: 13.7, tap_num: 400, hold_num: 30, slide_num: 30, touch_num: 0, break_num: 15, note_designer: 'Jack' },
      { level: '15', level_value: 15.0, tap_num: 800, hold_num: 50, slide_num: 50, touch_num: 0, break_num: 30, note_designer: 'はっぴー' },
    ],
    dx: [],
    utage: [],
  },
}

describe('Renderer & HTML templates (Phase 1 + Phase 2)', () => {
  it('renders B50 cleanly for LXNSPlayer without NaN and with numeric FCType.APP=0 / FSType.SYNC=0', () => {
    const renderer = makeRenderer()
    const lxPlayer: any = {
      name: 'LXPlayerOne',
      rating: 15200,
      course_rank: 12,
      class_rank: 5,
      friend_code: 123456789012345,
    }
    const bests: any = {
      rating: 15200,
      rating_b35: 10600,
      rating_b15: 4600,
      scores_b35: [
        {
          id: 834,
          title: 'PANDORA PARADOXXX',
          level: '15',
          level_index: 3,
          level_value: 15.0,
          achievements: 100.8,
          fc: FCType.APP,
          fs: FSType.SYNC,
          dx_score: 2800,
          level_dx_score: 2850,
          dx_rating: 337,
          rate: RateType.SSSP,
          type: SongType.STANDARD,
        },
      ],
      scores_b15: [],
    }

    const html = renderB50Html(lxPlayer, bests, renderer, 'AP 50')
    expect(html).not.toContain('NaN')
    expect(html).toContain('LXPlayerOne')
    expect(html).toContain('AP 50')
    expect(html).toContain('asset://mai/pic/UI_DNM_DaniPlate_13.png')
    expect(html).toContain('asset://mai/pic/UI_FBR_Class_05.png')
    expect(html).toContain('asset://mai/pic/UI_MSS_MBase_Icon_APp.png')
    expect(html).toContain('asset://mai/pic/UI_MSS_MBase_Icon_Sync.png')
  })

  it('renders minfo with numeric version string mapping and numeric FCType.APP=0 / FSType.SYNC=0 icons', () => {
    const renderer = makeRenderer()
    const scores = [
      {
        level_index: 3,
        achievements: 100.5,
        fc: FCType.APP,
        fs: FSType.SYNC,
        dx_score: 2700,
      },
    ]

    const html = renderMinfoHtml(sampleSong, scores, renderer)
    expect(html).toContain('asset://mai/pic/maimai でらっくす BUDDiES.png')
    expect(html).not.toContain('asset://mai/pic/24000.png')
    expect(html).toContain('asset://mai/pic/UI_CHR_PlayBonus_APp.png')
    expect(html).toContain('asset://mai/pic/UI_CHR_PlayBonus_Sync.png')
  })

  it('renders progress table with accurate rank thresholds (S=97..SSS+=100.5) and FC/FS counts', () => {
    const renderer = makeRenderer()
    const entries = [
      { song: sampleSong, diffIndex: 3, ds: 14.0, type: 'SD', score: { achievements: 97.5, fc: null, fs: null } },
      { song: sampleSong, diffIndex: 3, ds: 14.0, type: 'SD', score: { achievements: 98.5, fc: null, fs: null } },
      { song: sampleSong, diffIndex: 3, ds: 14.0, type: 'SD', score: { achievements: 100.2, fc: FCType.APP, fs: FSType.FSD } },
      { song: sampleSong, diffIndex: 3, ds: 14.0, type: 'SD', score: { achievements: 100.6, fc: FCType.FC, fs: FSType.FSDP } },
    ]

    const html = renderTableHtml(entries, '14', renderer, true)
    const getStat = (key: string) => {
      const m = html.match(new RegExp(`data-stat="${key}"[^>]*>(\\d+)<`))
      return m ? Number(m[1]) : -1
    }

    expect(getStat('clear')).toBe(4)
    expect(getStat('s')).toBe(4)
    expect(getStat('sp')).toBe(3)
    expect(getStat('ss')).toBe(2)
    expect(getStat('ssp')).toBe(2)
    expect(getStat('sss')).toBe(2)
    expect(getStat('sssp')).toBe(1)
    expect(getStat('fc')).toBe(2)
    expect(getStat('fcp')).toBe(1)
    expect(getStat('ap')).toBe(1)
    expect(getStat('app')).toBe(1)
    expect(getStat('fs')).toBe(2)
    expect(getStat('fsp')).toBe(2)
    expect(getStat('fsd')).toBe(2)
    expect(getStat('fsdp')).toBe(1)
    expect(html).toContain('asset://mai/pic/UI_MSS_MBase_Icon_APp.png')
  })

  it('uses current_version for NewSong badge in renderSongInfoHtml', () => {
    const renderer = makeRenderer()
    const oldHtml = renderSongInfoHtml(sampleSong, renderer)
    expect(oldHtml).toContain('display:none;')

    const newSong = { ...sampleSong, version: current_version }
    const newHtml = renderSongInfoHtml(newSong, renderer)
    expect(newHtml).toContain('display:block;')
  })

  it('falls back to official online cover URL when local cover file is missing', () => {
    const dfRenderer = new Renderer({} as any, { ...testConfig, defaultSource: 'diving_fish', onlineCoverFallback: true })
    expect(dfRenderer.getCoverUrl(834)).toBe(DivingFishProvider.coverUrl(834))

    const lxRenderer = new Renderer({} as any, { ...testConfig, defaultSource: 'lxns', onlineCoverFallback: true })
    expect(lxRenderer.getCoverUrl(834)).toBe(LXNSProvider.assetUrl('jacket', 834))
  })

  it('renders Phase 2 templates: Help, PlateTable, Analysis, and Ranking', () => {
    const renderer = makeRenderer()

    const helpHtml = renderHelpHtml(renderer)
    expect(helpHtml).toContain('maimai DX 指令帮助手册')
    expect(helpHtml).toContain('牌子完成表')

    const plateHtml = renderPlateTableHtml({
      plateName: '极将',
      playerName: 'TestUser',
      clearedCount: 1,
      totalCount: 2,
      items: [
        { song: sampleSong, levelIndex: 3, level: '15', ds: 15.0, type: 'SD', cleared: true, score: { achievements: 100.5, fc: FCType.AP } },
        { song: sampleSong, levelIndex: 2, level: '13+', ds: 13.7, type: 'SD', cleared: false },
      ],
    }, renderer)
    expect(plateHtml).toContain('「极将」牌子完成表')
    expect(plateHtml).toContain('50.0%')

    const analysisHtml = renderAnalysisHtml({ name: 'TestUser', rating: 15200 } as any, {
      rating: 15200,
      rating_b35: 10600,
      rating_b15: 4600,
      scores_b35: [{ id: 834, title: 'PANDORA', level: '15', level_value: 15.0, achievements: 100.5, dx_rating: 336, fc: FCType.AP } as any],
      scores_b15: [{ id: 11451, title: 'NewSong', level: '14', level_value: 14.2, achievements: 100.2, dx_rating: 306, fc: FCType.FC } as any],
    } as any, renderer)
    expect(analysisHtml).toContain('B50 底力分析')
    expect(analysisHtml).toContain('推分地板线建议')

    const rankingHtml = renderRankingHtml({
      entries: [{ username: 'Top1', ra: 16500 }, { username: 'Me', ra: 15200 }],
      page: 1,
      totalPages: 10,
      startRank: 1,
      totalPlayers: 500,
      highlightUsername: 'me',
    }, renderer)
    expect(rankingHtml).toContain('全服 Rating 排行榜')
    expect(rankingHtml).toContain('class="item me"')
  })

  it('builds AP50/FC50 variant bests and parses paged queries', async () => {
    const mockClient = {
      songs: async () => ({
        get_all: async () => [
          { id: 1, version: Version.MAIMAI_DX_BUDDIES },
          { id: 2, version: current_version },
        ],
      }),
    } as any
    const scores: any[] = [
      { id: 1, type: SongType.STANDARD, fc: FCType.AP, dx_rating: 310, achievements: 100.5 },
      { id: 2, type: SongType.DX, fc: FCType.FC, dx_rating: 300, achievements: 100.1 },
    ]
    const ap50 = await buildVariantBests(mockClient, scores, 'ap50')
    expect(ap50.scores_b35).toHaveLength(1)
    expect(ap50.scores_b15).toHaveLength(0)

    const fc50 = await buildVariantBests(mockClient, scores, 'fc50')
    expect(fc50.scores_b35).toHaveLength(1)
    expect(fc50.scores_b15).toHaveLength(1)

    expect(parsePagedQuery('14.0-14.5 2')).toEqual({ query: '14.0-14.5', page: 2, hasExplicitPage: false })
    expect(parsePagedQuery('Jack 2 p3')).toEqual({ query: 'Jack 2', page: 3, hasExplicitPage: true })
    expect(parsePagedQuery('Jack 2 -p 4')).toEqual({ query: 'Jack 2', page: 4, hasExplicitPage: true })
    expect(parsePagedQuery('Oshama')).toEqual({ query: 'Oshama', page: 1, hasExplicitPage: false })
  })

  it('escapes HTML/XSS payloads across all renderers and text-image', () => {
    const xss = '<img src=x onerror=alert(1)>'
    const renderer = makeRenderer({ customWatermark: xss, botName: '<b>Bot</b>' })
    const evilSong: any = {
      ...sampleSong,
      title: xss,
      artist: '<script>evil()</script>',
      difficulties: {
        ...sampleSong.difficulties,
        standard: sampleSong.difficulties.standard.map((d: any) => ({ ...d, note_designer: xss })),
      },
    }
    const evilBests: any = {
      rating: 15000,
      rating_b35: 10000,
      rating_b15: 5000,
      scores_b35: [{ id: 834, title: xss, level: '15', level_index: 3, level_value: 15.0, achievements: 100.5, dx_rating: 336, type: SongType.STANDARD }],
      scores_b15: [],
    }
    const outputs = [
      renderB50Html({ name: xss, rating: 15000 } as any, evilBests, renderer, xss),
      renderSongInfoHtml(evilSong, renderer),
      renderMinfoHtml(evilSong, [], renderer),
      renderTableHtml([{ song: evilSong, diffIndex: 3, ds: 15.0, type: 'SD' }], xss, renderer, false),
      renderPlateTableHtml({ plateName: xss, playerName: xss, clearedCount: 0, totalCount: 1, items: [] }, renderer),
      renderAnalysisHtml({ name: xss, rating: 15000 } as any, evilBests, renderer),
      renderRankingHtml({ entries: [{ username: xss, ra: 15000 }], page: 1, totalPages: 1, totalPlayers: 1 }, renderer),
      renderHelpHtml(renderer),
      renderTextToImageHtml(xss, renderer),
    ]
    for (const html of outputs) {
      expect(html).not.toContain('<img src=x onerror=alert(1)>')
      expect(html).not.toContain('<script>evil()</script>')
      expect(html.replace(/&nbsp;/g, ' ')).toContain('&lt;img src=x onerror=alert(1)&gt;')
    }
  })

  it('blocks path traversal, handles invalid file:// URLs, and avoids sticky negative cache', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'mai-test-'))
    try {
      const r = new Renderer({} as any, { ...testConfig, staticAssetPath: tmp })
      expect(r.hasAsset('../../../etc/passwd')).toBe(false)
      expect(r.hasAsset('/etc/passwd')).toBe(false)

      // Negative lookup must not be permanently cached
      expect(r.hasAsset('mai/pic/test.png')).toBe(false)
      r.getAssetUrl('mai/pic/test.png')
      mkdirSync(join(tmp, 'mai/pic'), { recursive: true })
      writeFileSync(join(tmp, 'mai/pic/test.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      expect(r.hasAsset('mai/pic/test.png')).toBe(true)

      // Invalid/Windows file:// URL on Linux must not throw
      const rBadUrl = new Renderer({} as any, { ...testConfig, staticAssetPath: 'file://not-a-valid-host/path' })
      expect(() => rBadUrl.hasAsset('mai/pic/b50_bg.png')).not.toThrow()
      expect(rBadUrl.hasAsset('mai/pic/b50_bg.png')).toBe(false)
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('splits B15 using CN PRiSM PLUS (25500) cutoff and chart-level version in buildVariantBests', async () => {
    const mockClient = {
      songs: async () => ({
        get_all: async () => [
          { id: 10, version: 25000 }, // PRiSM -> B35
          { id: 20, version: 25500 }, // PRiSM PLUS -> B15 in CN
          { id: 30, version: 24000 }, // Old song with newer chart version override
        ],
      }),
    } as any
    const scores: any[] = [
      { id: 10, type: SongType.DX, fc: FCType.AP, dx_rating: 310, achievements: 100.5 },
      { id: 20, type: SongType.DX, fc: FCType.AP, dx_rating: 320, achievements: 100.6 },
      { id: 30, type: SongType.DX, fc: FCType.AP, dx_rating: 330, achievements: 100.7, version: 25500 },
    ]
    const ap50 = await buildVariantBests(mockClient, scores, 'ap50')
    expect(ap50.scores_b35.map(s => s.id)).toEqual([10])
    expect(ap50.scores_b15.map(s => s.id)).toEqual([30, 20])
  })

  it('handles PlateObject.levels as Set<LevelIndex> and checks per-difficulty cleared status', () => {
    const songWithRemaster: any = {
      ...sampleSong,
      difficulties: {
        ...sampleSong.difficulties,
        standard: [
          ...sampleSong.difficulties.standard,
          { level: '14+', level_value: 14.8, tap_num: 900, hold_num: 60, slide_num: 60, touch_num: 0, break_num: 35, note_designer: 'Test' },
        ],
      },
    }
    const all = [
      { song: songWithRemaster, levels: new Set([3, 4]), scores: [{ level_index: 4, achievements: 99.8 }] },
    ]
    // Only Master (3) is cleared, Re:Master (4) is NOT cleared
    const cleared = [
      { song: songWithRemaster, levels: new Set([3]), scores: [] },
    ]
    const items = buildPlateTableItems(all, cleared)
    expect(items).toHaveLength(1)
    expect(items[0].levelIndex).toBe(4)
    expect(items[0].level).toBe('14+')
    expect(items[0].cleared).toBe(false)

    // When Re:Master (4) is also cleared
    const itemsCleared = buildPlateTableItems(all, [{ song: songWithRemaster, levels: new Set([3, 4]), scores: [] }])
    expect(itemsCleared[0].cleared).toBe(true)
  })

  it('handles empty B35/B15, low/NaN rating in analysis, and empty ranking gracefully', () => {
    const renderer = makeRenderer()
    const analysisHtml = renderAnalysisHtml({ name: 'Newbie', rating: 8500 } as any, {
      rating: Number.NaN,
      rating_b35: 0,
      rating_b15: 0,
      scores_b35: [],
      scores_b15: [],
    } as any, renderer)
    expect(analysisHtml).not.toContain('NaN')
    expect(analysisHtml).not.toContain('目标 ≥ 1')
    expect(analysisHtml).toContain('暂无旧曲成绩记录')
    expect(analysisHtml).toContain('暂无新曲成绩记录')

    const rankingHtml = renderRankingHtml({ entries: [], page: 1, totalPages: 1, totalPlayers: 0 }, renderer)
    expect(rankingHtml).toContain('暂无排行榜数据')
  })
})
