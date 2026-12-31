import { describe, it, expect, vi } from 'vitest'

vi.mock('koishi', () => ({
  h: {
    image: (src: any, type?: string) => ({ type: 'img', attrs: { src, type } }),
  },
}))

import { FCType, FSType, RateType, SongType, Version, current_version, DivingFishProvider, LXNSProvider } from 'maimai.js'
import { Renderer } from '../src/renderer'
import { renderB50Html } from '../src/renderer/b50'
import { renderMinfoHtml } from '../src/renderer/minfo'
import { renderTableHtml } from '../src/renderer/table'
import { renderSongInfoHtml } from '../src/renderer/info'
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
  // Stub getAssetUrl so HTML assertions can inspect requested asset filenames directly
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

describe('Renderer & HTML templates', () => {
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
          level_index: 3,
          level_value: 15.0,
          achievements: 100.8,
          fc: FCType.APP, // numeric 0!
          fs: FSType.SYNC, // numeric 0!
          dx_score: 2800,
          level_dx_score: 2850,
          dx_rating: 337,
          rate: RateType.SSSP,
          type: SongType.STANDARD,
        },
      ],
      scores_b15: [],
    }

    const html = renderB50Html(lxPlayer, bests, renderer)
    expect(html).not.toContain('NaN')
    expect(html).toContain('LXPlayerOne')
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
    expect(oldHtml).toContain('UI_CMN_TabTitle_NewSong.png" style="position:absolute; left:940px; top:100px; width:249px; height:120px; display:none;')

    const newSong = { ...sampleSong, version: current_version }
    const newHtml = renderSongInfoHtml(newSong, renderer)
    expect(newHtml).toContain('UI_CMN_TabTitle_NewSong.png" style="position:absolute; left:940px; top:100px; width:249px; height:120px; display:block;')
  })

  it('falls back to official online cover URL when local cover file is missing', () => {
    const dfRenderer = new Renderer({} as any, { ...testConfig, defaultSource: 'diving_fish', onlineCoverFallback: true })
    expect(dfRenderer.getCoverUrl(834)).toBe(DivingFishProvider.coverUrl(834))

    const lxRenderer = new Renderer({} as any, { ...testConfig, defaultSource: 'lxns', onlineCoverFallback: true })
    expect(lxRenderer.getCoverUrl(834)).toBe(LXNSProvider.assetUrl('jacket', 834))
  })
})
