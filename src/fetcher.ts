import { createHash } from 'crypto'
import { Context } from 'koishi'
import { Config } from './config'
import {
  MaimaiClient,
  DivingFishProvider,
  LXNSProvider,
  WechatProvider,
  PlayerIdentifier,
  PlayerBests,
  MaimaiScores,
  MaimaiSongs,
  DivingFishRankingEntry,
  DeprecatedEndpointError,
  InvalidDeveloperTokenError,
  InvalidTokenError,
  PrivacyLimitationError,
  InvalidPlayerIdentifierError,
  RateLimitError,
} from 'maimai.js'
import type { MaimaidxBind } from './index'

export interface DivingFishDeviceAuthResponse {
  device_code: string
  user_code: string
  verification_uri: string
  verification_uri_complete?: string
  expires_in: number
  interval?: number
}

export interface OAuthTokenResponse {
  access_token: string
  token_type?: string
  expires_in?: number
  refresh_token?: string
  scope?: string
}

/**
 * 将 maimai.js 2.0 的结构化异常转换为清晰的中文用户提示
 */
export function formatMaimaiError(err: unknown): string {
  if (err instanceof DeprecatedEndpointError) {
    return '水鱼查分器旧版开发者接口已下线 (HTTP 410)，请联系管理员配置水鱼 OAuth 2.0，或使用「绑定水鱼 / 绑定落雪」切换授权方式。'
  }
  if (err instanceof InvalidDeveloperTokenError) {
    return '查分器开发者 Token 未配置或无效，请联系机器人管理员检查配置。'
  }
  if (err instanceof InvalidTokenError) {
    return '您的个人查分器 Token 或 OAuth 授权无效/已过期，请重新绑定后再试。'
  }
  if (err instanceof PrivacyLimitationError) {
    return '该玩家开启了隐私保护限制，无法直接查询，请本人完成绑定/授权后再查询。'
  }
  if (err instanceof InvalidPlayerIdentifierError) {
    return '未找到对应玩家或账号标识无效，请检查绑定的用户名、QQ 号或好友码是否正确。'
  }
  if (err instanceof RateLimitError) {
    return '查分器接口请求过于频繁，请稍后再试。'
  }
  if (err instanceof Error) {
    return err.message || String(err)
  }
  return String(err)
}

export class Fetcher {
  private dfOboCache = new Map<string, { token: string; expiresAt: number }>()

  constructor(
    public client: MaimaiClient,
    public df: DivingFishProvider,
    public lxns: LXNSProvider,
    public wechat: WechatProvider,
    public config: Config,
    public ctx: Context
  ) {}

  async getBoundPlayer(session: any): Promise<MaimaidxBind | null> {
    if (!session || !session.userId) return null
    const bindId = `${session.platform}:${session.userId}`
    const result = await this.ctx.database.get('maimaidx_bind', bindId)
    if (result && result.length > 0) {
      return result[0]
    }
    return null
  }

  /**
   * 构造水鱼 OAuth 2.0 推荐的 ref:<sha256(client_id:external_id)> subject（替代已退役的 qq:）
   */
  buildDivingFishRefSubject(externalId: string): string {
    const clientId = this.config.dfClientId?.trim()
    if (!clientId) {
      throw new Error('未配置水鱼 OAuth Client ID (dfClientId)')
    }
    const digest = createHash('sha256').update(`${clientId}:${externalId}`).digest('hex')
    return `ref:${digest}`
  }

  /**
   * 发起水鱼 OAuth 2.0 设备码授权流程 (RFC 8628)
   */
  async startDivingFishDeviceAuth(): Promise<DivingFishDeviceAuthResponse> {
    const clientId = this.config.dfClientId?.trim()
    if (!clientId) {
      throw new Error('管理员尚未配置水鱼 OAuth Client ID (dfClientId)')
    }
    const body = new URLSearchParams({
      client_id: clientId,
      scope: this.config.dfOAuthScope || 'prober:read:records prober:read:profile',
    })
    const resp = await fetch(`${this.df.oauth_base_url}oauth/device_authorization`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    })
    const data: any = await resp.json().catch(() => ({}))
    if (!resp.ok || !data.device_code) {
      throw new Error(data.error_description || data.error || `水鱼设备码授权发起失败 (HTTP ${resp.status})`)
    }
    return data as DivingFishDeviceAuthResponse
  }

  /**
   * 轮询水鱼 OAuth 2.0 设备码授权结果
   */
  async pollDivingFishDeviceToken(deviceCode: string, intervalSec = 5, expiresInSec = 180): Promise<OAuthTokenResponse> {
    const clientId = this.config.dfClientId?.trim()
    if (!clientId) {
      throw new Error('管理员尚未配置水鱼 OAuth Client ID (dfClientId)')
    }
    const deadline = Date.now() + Math.min(expiresInSec, 300) * 1000
    let waitMs = Math.max(intervalSec, 3) * 1000

    while (Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, waitMs))
      const params = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: deviceCode,
        client_id: clientId,
      })
      if (this.config.dfClientSecret?.trim()) {
        params.set('client_secret', this.config.dfClientSecret.trim())
      }
      const resp = await fetch(`${this.df.oauth_base_url}oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      })
      const data: any = await resp.json().catch(() => ({}))
      if (resp.ok && data.access_token) {
        return data as OAuthTokenResponse
      }
      if (data.error === 'authorization_pending') continue
      if (data.error === 'slow_down') {
        waitMs += 5000
        continue
      }
      throw new Error(data.error_description || data.error || `设备码授权失败 (HTTP ${resp.status})`)
    }
    throw new Error('水鱼 OAuth 授权超时，请重新发起绑定。')
  }

  /**
   * 使用水鱼 OAuth 2.0 on-behalf-of 换取用户短期 Access Token（自动内存缓存）
   */
  async exchangeDivingFishOnBehalfOf(subject: string): Promise<string> {
    const cached = this.dfOboCache.get(subject)
    if (cached && cached.expiresAt > Date.now() + 30_000) {
      return cached.token
    }
    const clientId = this.config.dfClientId?.trim()
    const clientSecret = this.config.dfClientSecret?.trim()
    if (!clientId || !clientSecret) {
      throw new InvalidTokenError('未配置水鱼 OAuth Client ID / Client Secret，无法执行 on-behalf-of 换取。')
    }
    const params = new URLSearchParams({
      grant_type: 'urn:diving-fish:oauth:grant-type:on-behalf-of',
      client_id: clientId,
      client_secret: clientSecret,
      subject,
      scope: this.config.dfOAuthScope || 'prober:read:records prober:read:profile',
    })
    const resp = await fetch(`${this.df.oauth_base_url}oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    })
    const data: any = await resp.json().catch(() => ({}))
    if (!resp.ok || !data.access_token) {
      throw new InvalidTokenError(data.error_description || data.error || `水鱼 OAuth 换取 Token 失败 (HTTP ${resp.status})`)
    }
    const expiresIn = Number(data.expires_in) || 3600
    this.dfOboCache.set(subject, {
      token: data.access_token,
      expiresAt: Date.now() + expiresIn * 1000,
    })
    return data.access_token
  }

  /**
   * 构造落雪 OAuth 2.0 授权链接
   */
  getLxnsAuthorizeUrl(state?: string): string | null {
    const clientId = this.config.lxnsClientId?.trim()
    const redirectUri = this.config.lxnsRedirectUri?.trim()
    if (!clientId || !redirectUri) return null
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read_user_profile read_player read_scores',
    })
    if (state) params.set('state', state)
    return `https://maimai.lxns.net/oauth/authorize?${params.toString()}`
  }

  /**
   * 使用落雪 OAuth 授权码换取 Token
   */
  async exchangeLxnsOAuthCode(code: string): Promise<OAuthTokenResponse> {
    const clientId = this.config.lxnsClientId?.trim()
    if (!clientId) {
      throw new Error('管理员尚未配置落雪 OAuth Client ID (lxnsClientId)')
    }
    return await this.lxns.exchange_oauth_token(
      {
        client_id: clientId,
        client_secret: this.config.lxnsClientSecret?.trim() || undefined,
        grant_type: 'authorization_code',
        code: code.trim(),
        redirect_uri: this.config.lxnsRedirectUri?.trim() || undefined,
      },
      this.client
    )
  }

  /**
   * 刷新落雪 OAuth Token
   */
  async refreshLxnsOAuthToken(refreshToken: string): Promise<OAuthTokenResponse> {
    const clientId = this.config.lxnsClientId?.trim()
    if (!clientId) {
      throw new InvalidTokenError('未配置落雪 OAuth Client ID，无法刷新授权。')
    }
    return await this.lxns.exchange_oauth_token(
      {
        client_id: clientId,
        client_secret: this.config.lxnsClientSecret?.trim() || undefined,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      },
      this.client
    )
  }

  private async _refreshDivingFishToken(refreshToken: string): Promise<OAuthTokenResponse> {
    const clientId = this.config.dfClientId?.trim()
    if (!clientId) {
      throw new InvalidTokenError('未配置水鱼 OAuth Client ID，无法刷新授权。')
    }
    const params = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
    })
    if (this.config.dfClientSecret?.trim()) {
      params.set('client_secret', this.config.dfClientSecret.trim())
    }
    const resp = await fetch(`${this.df.oauth_base_url}oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    })
    const data: any = await resp.json().catch(() => ({}))
    if (!resp.ok || !data.access_token) {
      throw new InvalidTokenError(data.error_description || data.error || `水鱼 OAuth 刷新失败 (HTTP ${resp.status})`)
    }
    return data as OAuthTokenResponse
  }

  /**
   * 确保绑定记录中的 OAuth Access Token 处于有效状态，必要时自动刷新并写回数据库
   */
  private async _ensureFreshAccessToken(bound: MaimaidxBind): Promise<string | undefined> {
    const now = Date.now()
    if (bound.accessToken && (!bound.tokenExpiresAt || bound.tokenExpiresAt > now + 60_000)) {
      return bound.accessToken
    }

    // 1. 水鱼 on-behalf-of 换取（失败时若存在 refreshToken 则回退至刷新流程）
    if (bound.source === 'diving_fish' && bound.dfSubject && this.config.dfClientId && this.config.dfClientSecret) {
      try {
        return await this.exchangeDivingFishOnBehalfOf(bound.dfSubject)
      } catch (e) {
        if (!bound.refreshToken) throw e
      }
    }

    // 2. Refresh Token 刷新
    if (bound.refreshToken) {
      const refreshed = bound.source === 'lxns'
        ? await this.refreshLxnsOAuthToken(bound.refreshToken)
        : bound.source === 'diving_fish'
          ? await this._refreshDivingFishToken(bound.refreshToken)
          : null

      if (refreshed?.access_token) {
        const expiresAt = refreshed.expires_in ? now + refreshed.expires_in * 1000 : undefined
        await this.ctx.database.upsert('maimaidx_bind', [{
          ...bound,
          accessToken: refreshed.access_token,
          refreshToken: refreshed.refresh_token || bound.refreshToken,
          tokenExpiresAt: expiresAt,
          authType: 'oauth',
        }])
        return refreshed.access_token
      }
    }

    return bound.accessToken || undefined
  }

  private async _resolveBoundProviderAndIdentifier(bound: MaimaidxBind, qq?: number): Promise<{ provider: any; identifier: PlayerIdentifier }> {
    const validQQ = qq && Number.isFinite(qq) && qq > 0 ? qq : undefined

    switch (bound.source) {
      case 'wechat':
        return {
          provider: this.wechat,
          identifier: new PlayerIdentifier({ credentials: bound.credentials || this.config.wechatToken }),
        }

      case 'lxns': {
        // 严禁把 bot 的开发者 Token (this.config.lxnsToken) 塞入 PlayerIdentifier.credentials，
        // 否则 maimai.js 2.0 会误走 Personal/User API (X-User-Token) 而非 Developer API。
        if (bound.authType === 'oauth' || bound.accessToken || bound.refreshToken) {
          const token = await this._ensureFreshAccessToken(bound)
          if (token) {
            return {
              provider: this.lxns,
              identifier: new PlayerIdentifier({ access_token: token, auth_type: 'oauth' }),
            }
          }
        }
        const cred = bound.credentials?.trim()
        if (cred) {
          // 若用户绑定的是纯数字（好友码），按 friend_code 走开发者 API；否则按个人 X-User-Token 走用户 API
          if (/^\d{10,}$/.test(cred)) {
            return { provider: this.lxns, identifier: new PlayerIdentifier({ friend_code: Number(cred) }) }
          }
          return { provider: this.lxns, identifier: new PlayerIdentifier({ credentials: cred, auth_type: 'user_token' }) }
        }
        return { provider: this.lxns, identifier: new PlayerIdentifier({ qq: validQQ }) }
      }

      case 'diving_fish':
      default: {
        if (bound.authType === 'oauth' || bound.accessToken || bound.refreshToken || bound.dfSubject) {
          const token = await this._ensureFreshAccessToken(bound)
          if (token) {
            return {
              provider: this.df,
              identifier: new PlayerIdentifier({
                access_token: token,
                auth_type: 'oauth',
                username: bound.credentials?.trim() || undefined,
              }),
            }
          }
        }
        const cred = bound.credentials?.trim()
        if (bound.authType === 'import_token' && cred) {
          return {
            provider: this.df,
            identifier: new PlayerIdentifier({ credentials: cred, auth_type: 'import_token' }),
          }
        }
        if (cred) {
          return { provider: this.df, identifier: new PlayerIdentifier({ username: cred }) }
        }
        return { provider: this.df, identifier: new PlayerIdentifier({ qq: validQQ }) }
      }
    }
  }

  private _buildDefaultIdentifier(role: 'diving_fish' | 'lxns', target: { qq?: number; username?: string }): { provider: any; identifier: PlayerIdentifier } {
    const provider = role === 'lxns' ? this.lxns : this.df
    if (role === 'diving_fish' && target.username) {
      return { provider, identifier: new PlayerIdentifier({ username: target.username }) }
    }
    return { provider, identifier: new PlayerIdentifier({ qq: target.qq }) }
  }

  private async _tryFetchBests(role: 'diving_fish' | 'lxns', target: { qq?: number; username?: string }): Promise<{ player: any; bests: PlayerBests }> {
    const { provider, identifier } = this._buildDefaultIdentifier(role, target)
    const player = await this.client.players(identifier, provider)
    const bests = await this.client.bests(identifier, provider)
    return { player, bests }
  }

  /** 获取最佳成绩 (B50) */
  async getBests(session: any, targetQQ?: number, targetUsername?: string): Promise<{ player: any; bests: PlayerBests }> {
    const isSelf = !targetQQ && !targetUsername || (targetQQ !== undefined && !targetUsername && session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        const { provider, identifier } = await this._resolveBoundProviderAndIdentifier(bound, Number(session.userId))
        try {
          const player = await this.client.players(identifier, provider)
          const bests = await this.client.bests(identifier, provider)
          return { player, bests }
        } catch (e: unknown) {
          throw new Error(`使用您绑定的数据源 [${bound.source}] 查询失败：${formatMaimaiError(e)}`)
        }
      }
    }

    // 指定水鱼用户名时优先走水鱼源
    if (targetUsername) {
      try {
        return await this._tryFetchBests('diving_fish', { username: targetUsername })
      } catch (e: unknown) {
        throw new Error(`查询水鱼玩家 [${targetUsername}] 失败：${formatMaimaiError(e)}`)
      }
    }

    const requestQQ = targetQQ || Number(session?.userId)
    const defaultSource = this.config.defaultSource

    try {
      return await this._tryFetchBests(defaultSource, { qq: requestQQ })
    } catch (e1: unknown) {
      if (this.config.fallbackSource === 'none' || this.config.fallbackSource === defaultSource) {
        throw new Error(`[${defaultSource}] 数据源查分失败：${formatMaimaiError(e1)}`)
      }
      try {
        return await this._tryFetchBests(this.config.fallbackSource, { qq: requestQQ })
      } catch (e2: unknown) {
        throw new Error(`主源 [${defaultSource}] 与备用源 [${this.config.fallbackSource}] 均查分失败。\n主源：${formatMaimaiError(e1)}\n备用源：${formatMaimaiError(e2)}`)
      }
    }
  }

  /** 获取玩家全部成绩 */
  async getScores(session: any, targetQQ?: number, targetUsername?: string): Promise<MaimaiScores> {
    const isSelf = (!targetQQ && !targetUsername) || (targetQQ !== undefined && !targetUsername && session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        const { provider, identifier } = await this._resolveBoundProviderAndIdentifier(bound, Number(session.userId))
        try {
          return await this.client.scores(identifier, provider)
        } catch (e: unknown) {
          throw new Error(`使用绑定数据源 [${bound.source}] 查询成绩失败：${formatMaimaiError(e)}`)
        }
      }
    }

    if (targetUsername) {
      try {
        const { provider, identifier } = this._buildDefaultIdentifier('diving_fish', { username: targetUsername })
        return await this.client.scores(identifier, provider)
      } catch (e: unknown) {
        throw new Error(`查询水鱼玩家 [${targetUsername}] 成绩失败：${formatMaimaiError(e)}`)
      }
    }

    const requestQQ = targetQQ || Number(session?.userId)
    const defaultSource = this.config.defaultSource

    try {
      const { provider, identifier } = this._buildDefaultIdentifier(defaultSource, { qq: requestQQ })
      return await this.client.scores(identifier, provider)
    } catch (e1: unknown) {
      if (this.config.fallbackSource === 'none' || this.config.fallbackSource === defaultSource) {
        throw new Error(`[${defaultSource}] 查询成绩失败：${formatMaimaiError(e1)}`)
      }
      try {
        const { provider, identifier } = this._buildDefaultIdentifier(this.config.fallbackSource, { qq: requestQQ })
        return await this.client.scores(identifier, provider)
      } catch (e2: unknown) {
        throw new Error(`主源 [${defaultSource}] 与备用源 [${this.config.fallbackSource}] 查询成绩均失败。\n主源：${formatMaimaiError(e1)}\n备用源：${formatMaimaiError(e2)}`)
      }
    }
  }

  /** 获取牌子进度 */
  async getPlates(session: any, plate: string, targetQQ?: number): Promise<any> {
    const isSelf = !targetQQ || (session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        const { provider, identifier } = await this._resolveBoundProviderAndIdentifier(bound, Number(session.userId))
        try {
          return await this.client.plates(identifier, plate, provider)
        } catch (e: unknown) {
          throw new Error(`使用绑定数据源 [${bound.source}] 查询牌子进度失败：${formatMaimaiError(e)}`)
        }
      }
    }

    const requestQQ = targetQQ || Number(session?.userId)
    const defaultSource = this.config.defaultSource

    try {
      const { provider, identifier } = this._buildDefaultIdentifier(defaultSource, { qq: requestQQ })
      return await this.client.plates(identifier, plate, provider)
    } catch (e1: unknown) {
      if (this.config.fallbackSource === 'none' || this.config.fallbackSource === defaultSource) {
        throw new Error(`[${defaultSource}] 查询牌子进度失败：${formatMaimaiError(e1)}`)
      }
      try {
        const { provider, identifier } = this._buildDefaultIdentifier(this.config.fallbackSource, { qq: requestQQ })
        return await this.client.plates(identifier, plate, provider)
      } catch (e2: unknown) {
        throw new Error(`主源 [${defaultSource}] 与备用源 [${this.config.fallbackSource}] 查询牌子进度均失败。\n主源：${formatMaimaiError(e1)}\n备用源：${formatMaimaiError(e2)}`)
      }
    }
  }

  /** 获取 Rating 排行榜（使用 maimai.js 2.0 DivingFishProvider.get_rating_ranking） */
  async getRatingRanking(): Promise<DivingFishRankingEntry[]> {
    try {
      const list = await this.df.get_rating_ranking(this.client)
      return [...list].sort((a, b) => (b.ra || 0) - (a.ra || 0))
    } catch (e: unknown) {
      throw new Error(`获取排行榜失败：${formatMaimaiError(e)}`)
    }
  }

  /** 获取歌曲库 */
  async getSongs(): Promise<MaimaiSongs> {
    return await this.client.songs()
  }
}
