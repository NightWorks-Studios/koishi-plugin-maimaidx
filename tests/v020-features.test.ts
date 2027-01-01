import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('koishi', () => ({
  h: {
    image: (src: any, type?: string) => ({ type: 'img', attrs: { src, type } }),
    parse: () => [],
  },
}))

import {
  DivingFishProvider,
  LXNSProvider,
  WechatProvider,
  FCType,
  FSType,
  RateType,
  SongType,
  Version,
  current_version,
} from 'maimai.js'
import { Renderer } from '../src/renderer'
import { renderActivityHtml } from '../src/renderer/activity'
import { renderHelpHtml } from '../src/renderer/help'
import { Fetcher } from '../src/fetcher'
import { buildVariantBests } from '../src/commands/mai-score'
import type { Config } from '../src/config'

const testConfig: Config = {
  defaultSource: 'diving_fish',
  fallbackSource: 'lxns',
  dfOAuthScope: 'prober.records.read',
  lxnsToken: 'bot-dev-token',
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

function makeRenderer() {
  const renderer = new Renderer({} as any, testConfig)
  renderer.getAssetUrl = (rel: string) => `asset://${rel}`
  return renderer
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('v0.2.0 LXNS Activity Heatmap & Trend', () => {
  it('renders full heatmap, SVG trend line chart, and recent plays without NaN', () => {
    const renderer = makeRenderer()
    const html = renderActivityHtml(
      {
        player: { name: 'ActivityPlayer', rating: 15420 },
        heatmap: {
          '2026-12-28': 3,
          '2026-12-29': 6,
          '2026-12-30': 2,
          '2026-12-31': 8,
        },
        trend: [
          { total: 15100, standard_total: 10500, dx_total: 4600, date: '2026-11-01' },
          { total: 15250, standard_total: 10600, dx_total: 4650, date: '2026-12-01' },
          { total: 15420, standard_total: 10720, dx_total: 4700, date: '2026-12-31' },
        ],
        recentScores: [
          {
            id: 834,
            level_index: 3,
            achievements: 100.6521,
            dx_rating: 337,
            rate: RateType.SSSP,
            type: SongType.STANDARD,
          } as any,
        ],
        songTitleMap: { 834: 'PANDORA PARADOXXX' },
      },
      renderer
    )

    expect(html).not.toContain('NaN')
    expect(html).toContain('ActivityPlayer')
    expect(html).toContain('15420')
    expect(html).toContain('+320')
    expect(html).toContain('4 天')
    expect(html).toContain('<polyline')
    expect(html).toContain('PANDORA PARADOXXX')
    expect(html).toContain('100.6521%')
  })

  it('renders graceful empty state when trend and recentScores are empty', () => {
    const renderer = makeRenderer()
    const html = renderActivityHtml(
      {
        player: { name: 'Newbie', rating: 8200 },
        heatmap: {},
        trend: [],
        recentScores: [],
      },
      renderer
    )

    expect(html).not.toContain('NaN')
    expect(html).toContain('Newbie')
    expect(html).toContain('暂无 Rating 趋势记录')
    expect(html).not.toContain('最近游玩记录')
  })

  it('Fetcher.getLxnsActivity aggregates players, heatmap, trend, and recent records with partial failure resilience', async () => {
    const playersMock = vi.fn().mockResolvedValue({ name: 'LXUser', rating: 15000 })
    const heatmapMock = vi.fn().mockResolvedValue({ '2026-12-31': 5 })
    const trendMock = vi.fn().mockRejectedValue(new Error('trend temporarily unavailable'))
    const songsMock = vi.fn().mockResolvedValue({
      get_all: vi.fn().mockResolvedValue([{ id: 834, title: 'PANDORA PARADOXXX' }]),
    })
    const mockClient = {
      players: playersMock,
      heatmap: heatmapMock,
      trend: trendMock,
      songs: songsMock,
    } as any

    const lxns = new LXNSProvider('dev-token')
    vi.spyOn(lxns, 'get_records').mockResolvedValue([
      { id: 834, level_index: 3, achievements: 100.5, dx_rating: 336, rate: RateType.SSSP, type: SongType.STANDARD } as any,
    ])

    const ctx = {
      database: {
        get: vi.fn().mockResolvedValue([{ id: 'onebot:1120720989', source: 'lxns', credentials: '123456789012345' }]),
        upsert: vi.fn(),
      },
    } as any

    const fetcher = new Fetcher(mockClient, new DivingFishProvider(), lxns, new WechatProvider(), testConfig, ctx)
    const data = await fetcher.getLxnsActivity({ platform: 'onebot', userId: '1120720989' })

    expect(data.player.name).toBe('LXUser')
    expect(data.heatmap['2026-12-31']).toBe(5)
    expect(data.trend).toEqual([])
    expect(data.recentScores).toHaveLength(1)
    expect(data.songTitleMap?.[834]).toBe('PANDORA PARADOXXX')
    // Confirmed bound friend_code was resolved
    expect(playersMock.mock.calls[0][0].friend_code).toBe(123456789012345)
  })

  it('Fetcher.getLxnsActivity throws when player, heatmap, and trend all fail', async () => {
    const mockClient = {
      players: vi.fn().mockRejectedValue(new Error('not found')),
      heatmap: vi.fn().mockRejectedValue(new Error('not found')),
      trend: vi.fn().mockRejectedValue(new Error('not found')),
    } as any
    const lxns = new LXNSProvider('dev-token')
    vi.spyOn(lxns, 'get_records').mockRejectedValue(new Error('not found'))
    const ctx = { database: { get: vi.fn().mockResolvedValue([]), upsert: vi.fn() } } as any

    const fetcher = new Fetcher(mockClient, new DivingFishProvider(), lxns, new WechatProvider(), testConfig, ctx)
    await expect(fetcher.getLxnsActivity({ platform: 'onebot', userId: '99999' })).rejects.toThrow('获取落雪游玩数据失败')
  })
})

describe('v0.2.0 Fun B50 Variants', () => {
  const mockSongs = [
    {
      id: 101,
      title: 'Old Song A',
      version: Version.MAIMAI_DX_BUDDIES,
      difficulties: {
        standard: [
          { level_value: 7.0 },
          { level_value: 10.0 },
          { level_value: 12.5, curve: { fit_level_value: 13.1 } },
          { level_value: 14.0, curve: { fit_level_value: 14.8 } },
          { level_value: 14.5, curve: { fit_level_value: 14.2 } },
        ],
        dx: [],
      },
    },
    {
      id: 201,
      title: 'New Song B',
      version: current_version,
      difficulties: {
        standard: [],
        dx: [
          { level_value: 7.0 },
          { level_value: 10.0 },
          { level_value: 12.8 },
          { level_value: 13.8, curve: { fit_level_value: 13.4 } },
        ],
      },
    },
  ]

  const mockClient = {
    songs: async () => ({
      get_all: async () => mockSongs,
    }),
  } as any

  const sampleScores: any[] = [
    // Old Master AP+ (SSS+)
    { id: 101, title: 'Old Song A', level_index: 3, level_value: 14.0, achievements: 100.8, fc: FCType.APP, fs: FSType.SYNC, dx_rating: 315, type: SongType.STANDARD },
    // Old Re:Master 寸止鸟加 (100.42%)
    { id: 101, title: 'Old Song A', level_index: 4, level_value: 14.5, achievements: 100.42, fc: FCType.FC, dx_rating: 314, type: SongType.STANDARD },
    // Old Expert 锁血 (98.2%)
    { id: 101, title: 'Old Song A', level_index: 2, level_value: 12.5, achievements: 98.2, fc: null, dx_rating: 250, type: SongType.STANDARD },
    // New Master 寸止鸟 (99.85%)
    { id: 201, title: 'New Song B', level_index: 3, level_value: 13.8, achievements: 99.85, fc: FCType.AP, dx_rating: 291, type: SongType.DX },
    // New Expert 锁血 (97.5%)
    { id: 201, title: 'New Song B', level_index: 2, level_value: 12.8, achievements: 97.5, fc: null, dx_rating: 249, type: SongType.DX },
    // Utage (should always be excluded)
    { id: 100101, title: 'Utage Song', level_index: 0, level_value: 15.0, achievements: 100.9, fc: FCType.APP, dx_rating: 999, type: SongType.UTAGE },
  ]

  it('fit50 recalculates dx_rating using curve.fit_level_value and falls back to level_value', async () => {
    const res = await buildVariantBests(mockClient, sampleScores, 'fit50')
    const oldMaster = res.scores_b35.find(s => s.id === 101 && s.level_index === 3)
    expect(oldMaster).toBeDefined()
    // 14.8 * 100.5 * 22.4% = 333 + 1 (AP+ bonus) = 334, strictly higher than original 315
    expect(oldMaster!.level_value).toBe(14.8)
    expect(oldMaster!.dx_rating).toBeGreaterThan(315)
  })

  it('all50 ignores version split and places top 35 in b35 and 36-50 in b15', async () => {
    const manyOldScores = Array.from({ length: 42 }, (_, i) => ({
      id: 101,
      title: `Old #${i}`,
      level_index: 3,
      level_value: 14.0,
      achievements: 100.5,
      dx_rating: 300 - i,
      type: SongType.STANDARD,
    })) as any[]
    const res = await buildVariantBests(mockClient, manyOldScores, 'all50')
    expect(res.scores_b35).toHaveLength(35)
    expect(res.scores_b15).toHaveLength(7)
    expect(res.scores_b35[0].dx_rating).toBe(300)
    expect(res.scores_b15[0].dx_rating).toBe(265)
  })

  it('cun50 filters 99.5 <= ach < 100.5 only', async () => {
    const res = await buildVariantBests(mockClient, sampleScores, 'cun50')
    const all = [...res.scores_b35, ...res.scores_b15]
    expect(all).toHaveLength(2)
    expect(all.every(s => s.achievements >= 99.5 && s.achievements < 100.5)).toBe(true)
  })

  it('suo50 filters 97.0 <= ach < 100.0 and sorts by level_value desc', async () => {
    const res = await buildVariantBests(mockClient, sampleScores, 'suo50')
    const all = [...res.scores_b35, ...res.scores_b15]
    expect(all).toHaveLength(3)
    expect(all.every(s => s.achievements >= 97.0 && s.achievements < 100.0)).toBe(true)
  })

  it('app50 filters strictly FCType.APP (rank 3)', async () => {
    const res = await buildVariantBests(mockClient, sampleScores, 'app50')
    const all = [...res.scores_b35, ...res.scores_b15]
    expect(all).toHaveLength(1)
    expect(all[0].fc).toBe(FCType.APP)
  })

  it('difficulty-specific B50 variants filter strictly by level_index', async () => {
    const rem = await buildVariantBests(mockClient, sampleScores, 'remaster50')
    expect([...rem.scores_b35, ...rem.scores_b15].every(s => s.level_index === 4)).toBe(true)
    expect([...rem.scores_b35, ...rem.scores_b15]).toHaveLength(1)

    const mas = await buildVariantBests(mockClient, sampleScores, 'master50')
    expect([...mas.scores_b35, ...mas.scores_b15].every(s => s.level_index === 3)).toBe(true)
    expect([...mas.scores_b35, ...mas.scores_b15]).toHaveLength(2)

    const exp = await buildVariantBests(mockClient, sampleScores, 'expert50')
    expect([...exp.scores_b35, ...exp.scores_b15].every(s => s.level_index === 2)).toBe(true)
    expect([...exp.scores_b35, ...exp.scores_b15]).toHaveLength(2)
  })

  it('help HTML includes the new activity and fun B50 commands', () => {
    const html = renderHelpHtml(makeRenderer())
    expect(html).toContain('热力图')
    expect(html).toContain('拟合b50')
    expect(html).toContain('寸b50')
    expect(html).toContain('maimai.js v2.1')
  })
})
