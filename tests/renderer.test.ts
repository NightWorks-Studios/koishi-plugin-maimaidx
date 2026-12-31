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

    expect(parsePagedQuery('14.0-14.5 2')).toEqual({ query: '14.0-14.5', page: 2 })
    expect(parsePagedQuery('Oshama')).toEqual({ query: 'Oshama', page: 1 })
  })
})
