import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  DivingFishProvider,
  LXNSProvider,
  WechatProvider,
  PlayerIdentifier,
  DeprecatedEndpointError,
  InvalidDeveloperTokenError,
  InvalidTokenError,
  PrivacyLimitationError,
  InvalidPlayerIdentifierError,
  RateLimitError,
  OAuthPendingError,
} from 'maimai.js'
import { Fetcher, formatMaimaiError } from '../src/fetcher'
import type { Config } from '../src/config'

const baseConfig: Config = {
  defaultSource: 'diving_fish',
  fallbackSource: 'lxns',
  dfToken: '',
  dfClientId: 'test-client-id',
  dfClientSecret: 'test-client-secret',
  dfOAuthScope: 'prober.records.read',
  lxnsToken: 'bot-dev-lxns-token',
  botName: 'TestBot',
  customWatermark: 'Test',
  staticAssetPath: '/nonexistent',
  onlineCoverFallback: true,
  yuzuAliasWhitelist: false,
  enableAliasPush: false,
  enableQQNativeMarkdown: false,
  enableQQInlineCmd: false,
  guessTimeout: 60,
  guessCooldown: 5,
}

function createMockCtx(bindRecord?: any) {
  return {
    database: {
      get: vi.fn().mockResolvedValue(bindRecord ? [bindRecord] : []),
      upsert: vi.fn().mockResolvedValue(undefined),
    },
  } as any
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('formatMaimaiError', () => {
  it('formats all maimai.js 2.0 typed errors cleanly in Chinese', () => {
    expect(formatMaimaiError(new DeprecatedEndpointError('gone'))).toContain('410')
    expect(formatMaimaiError(new InvalidDeveloperTokenError('bad dev'))).toContain('开发者 Token')
    expect(formatMaimaiError(new InvalidTokenError('bad user'))).toContain('OAuth')
    expect(formatMaimaiError(new PrivacyLimitationError('private'))).toContain('隐私')
    expect(formatMaimaiError(new InvalidPlayerIdentifierError('missing'))).toContain('未找到')
    expect(formatMaimaiError(new OAuthPendingError('pending'))).toContain('确认授权')
    expect(formatMaimaiError(new RateLimitError('slow'))).toContain('频繁')
  })
})

describe('Fetcher', () => {
  it('does NOT put bot lxnsToken into PlayerIdentifier.credentials when user binds lxns without personal token', async () => {
    const playersMock = vi.fn().mockResolvedValue({ name: 'LXUser', rating: 15000 })
    const bestsMock = vi.fn().mockResolvedValue({ rating: 15000, rating_b35: 10500, rating_b15: 4500, scores_b35: [], scores_b15: [] })
    const mockClient = { players: playersMock, bests: bestsMock } as any
    const df = new DivingFishProvider()
    const lxns = new LXNSProvider(baseConfig.lxnsToken)
    const wechat = new WechatProvider()
    const ctx = createMockCtx({ id: 'onebot:123456', source: 'lxns', credentials: '' })

    const fetcher = new Fetcher(mockClient, df, lxns, wechat, baseConfig, ctx)
    await fetcher.getBests({ platform: 'onebot', userId: '123456' })

    const passedId: PlayerIdentifier = playersMock.mock.calls[0][0]
    expect(passedId.qq).toBe(123456)
    expect(passedId.credentials).toBeUndefined()
    expect(passedId.access_token).toBeUndefined()
  })

  it('recognizes 10+ digit LXNS binding as friend_code instead of user_token', async () => {
    const playersMock = vi.fn().mockResolvedValue({ name: 'LXFriend', rating: 14800 })
    const bestsMock = vi.fn().mockResolvedValue({ rating: 14800, rating_b35: 10000, rating_b15: 4800, scores_b35: [], scores_b15: [] })
    const mockClient = { players: playersMock, bests: bestsMock } as any
    const ctx = createMockCtx({ id: 'onebot:123456', source: 'lxns', credentials: '123456789012345' })

    const fetcher = new Fetcher(mockClient, new DivingFishProvider(), new LXNSProvider('dev'), new WechatProvider(), baseConfig, ctx)
    await fetcher.getBests({ platform: 'onebot', userId: '123456' })

    const passedId: PlayerIdentifier = playersMock.mock.calls[0][0]
    expect(passedId.friend_code).toBe(123456789012345)
    expect(passedId.credentials).toBeUndefined()
  })

  it('builds DivingFish ref:<sha256> subject and exchanges + caches on-behalf-of OAuth token', async () => {
    const playersMock = vi.fn().mockResolvedValue({ name: 'DFOAuthUser', rating: 15500 })
    const bestsMock = vi.fn().mockResolvedValue({ rating: 15500, rating_b35: 11000, rating_b15: 4500, scores_b35: [], scores_b15: [] })
    const mockClient = { players: playersMock, bests: bestsMock } as any
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ access_token: 'df-obo-access-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )

    const ctx = createMockCtx({
      id: 'onebot:123456',
      source: 'diving_fish',
      authType: 'oauth',
      dfSubject: 'ref:abcdef123456',
    })

    const fetcher = new Fetcher(mockClient, new DivingFishProvider(), new LXNSProvider(), new WechatProvider(), baseConfig, ctx)
    const subject = fetcher.buildDivingFishRefSubject('onebot:123456')
    expect(subject).toMatch(/^ref:[0-9a-f]{64}$/)

    await fetcher.getBests({ platform: 'onebot', userId: '123456' })
    await fetcher.getBests({ platform: 'onebot', userId: '123456' })

    // Second call uses in-memory OBO cache, so fetch is only called once
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const passedId: PlayerIdentifier = playersMock.mock.calls[0][0]
    expect(passedId.access_token).toBe('df-obo-access-token')
    expect(passedId.auth_type).toBe('oauth')
  })

  it('delegates getRatingRanking to DivingFishProvider.get_rating_ranking', async () => {
    const df = new DivingFishProvider()
    const spy = vi.spyOn(df, 'get_rating_ranking').mockResolvedValue([{ username: 'top1', ra: 16500 }])
    const fetcher = new Fetcher({} as any, df, new LXNSProvider(), new WechatProvider(), baseConfig, createMockCtx())

    const res = await fetcher.getRatingRanking()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(res).toEqual([{ username: 'top1', ra: 16500 }])
  })

  it('falls back from defaultSource to fallbackSource in getScores', async () => {
    const scoresMock = vi
      .fn()
      .mockRejectedValueOnce(new DeprecatedEndpointError('410 gone'))
      .mockResolvedValueOnce({ scores: [] })
    const mockClient = { scores: scoresMock } as any
    const df = new DivingFishProvider()
    const lxns = new LXNSProvider('dev')
    const fetcher = new Fetcher(mockClient, df, lxns, new WechatProvider(), baseConfig, createMockCtx())

    const res = await fetcher.getScores({ platform: 'onebot', userId: '99999' })
    expect(res).toEqual({ scores: [] })
    expect(scoresMock).toHaveBeenCalledTimes(2)
    expect(scoresMock.mock.calls[0][1]).toBe(df)
    expect(scoresMock.mock.calls[1][1]).toBe(lxns)
  })

  it('queries targetUsername on DivingFish in getScores without falling back to self', async () => {
    const scoresMock = vi.fn().mockResolvedValue({ scores: [{ id: 834 }] })
    const mockClient = { scores: scoresMock } as any
    const df = new DivingFishProvider()
    const lxns = new LXNSProvider('dev')
    const ctx = createMockCtx({ id: 'onebot:123456', source: 'lxns', credentials: 'self-user-token' })
    const fetcher = new Fetcher(mockClient, df, lxns, new WechatProvider(), baseConfig, ctx)

    const res = await fetcher.getScores({ platform: 'onebot', userId: '123456' }, undefined, 'otherPlayer')
    expect(res).toEqual({ scores: [{ id: 834 }] })
    expect(scoresMock).toHaveBeenCalledTimes(1)
    const passedId: PlayerIdentifier = scoresMock.mock.calls[0][0]
    expect(passedId.username).toBe('otherPlayer')
    expect(scoresMock.mock.calls[0][1]).toBe(df)
  })

  it('falls back to refreshToken when DivingFish on-behalf-of exchange fails', async () => {
    const playersMock = vi.fn().mockResolvedValue({ name: 'DFRefreshed', rating: 15100 })
    const bestsMock = vi.fn().mockResolvedValue({ rating: 15100, rating_b35: 10500, rating_b15: 4600, scores_b35: [], scores_b15: [] })
    const mockClient = { players: playersMock, bests: bestsMock } as any
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'refreshed-token', expires_in: 3600 }), { status: 200 }))

    const ctx = createMockCtx({
      id: 'onebot:123456',
      source: 'diving_fish',
      authType: 'oauth',
      dfSubject: 'ref:abcdef',
      refreshToken: 'valid-refresh-token',
      tokenExpiresAt: 1,
    })
    const fetcher = new Fetcher(mockClient, new DivingFishProvider(), new LXNSProvider(), new WechatProvider(), baseConfig, ctx)
    await fetcher.getBests({ platform: 'onebot', userId: '123456' })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const passedId: PlayerIdentifier = playersMock.mock.calls[0][0]
    expect(passedId.access_token).toBe('refreshed-token')
    expect(ctx.database.upsert).toHaveBeenCalledTimes(1)
  })

  it('builds LXNS OAuth authorize URL with urn:ietf:wg:oauth:2.0:oob when redirectUri is omitted', () => {
    const fetcher = new Fetcher(
      {} as any,
      new DivingFishProvider(),
      new LXNSProvider(),
      new WechatProvider(),
      { ...baseConfig, lxnsClientId: 'lx-cid' },
      createMockCtx()
    )
    const url = fetcher.getLxnsAuthorizeUrl('state-1')
    expect(url).toContain('https://maimai.lxns.net/oauth/authorize?')
    expect(url).toContain('client_id=lx-cid')
    expect(url).toContain('redirect_uri=urn%3Aietf%3Awg%3Aoauth%3A2.0%3Aoob')
    expect(url).toContain('state=state-1')
  })
})
