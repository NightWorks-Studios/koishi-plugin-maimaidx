import { Context } from 'koishi'
import { Config } from './config'
import { MaimaiClient, DivingFishProvider, LXNSProvider, WechatProvider, PlayerIdentifier, PlayerBests, MaimaiScores, MaimaiSongs } from 'maimai.js'

export class Fetcher {
  constructor(
    public client: MaimaiClient,
    public df: DivingFishProvider,
    public lxns: LXNSProvider,
    public wechat: WechatProvider,
    public config: Config,
    public ctx: Context
  ) {}

  async getBoundPlayer(session: any): Promise<{ source: 'diving_fish' | 'lxns' | 'wechat', credentials?: string } | null> {
    if (!session || !session.userId) return null
    const bindId = `${session.platform}:${session.userId}`
    const result = await this.ctx.database.get('maimaidx_bind', bindId)
    if (result && result.length > 0) {
      return { source: result[0].source as any, credentials: result[0].credentials }
    }
    return null
  }

  private _getProviderAndIdentifier(source: 'diving_fish' | 'lxns' | 'wechat', qq: number, credentials?: string): { provider: any, identifier: PlayerIdentifier } {
    switch (source) {
      case 'wechat':
        return { provider: this.wechat, identifier: new PlayerIdentifier({ credentials: credentials || this.config.wechatToken }) }
      case 'lxns':
        return { provider: this.lxns, identifier: new PlayerIdentifier({ credentials: credentials || this.config.lxnsToken, qq }) }
      case 'diving_fish':
      default:
        // diving_fish 传 username 时不要再同时传 qq。
        // 原插件逻辑：提供 username 时会清空 qq，仅按用户名查。
        return credentials
          ? { provider: this.df, identifier: new PlayerIdentifier({ username: credentials }) }
          : { provider: this.df, identifier: new PlayerIdentifier({ qq }) }
    }
  }

  /** 获取最佳成绩 (B50) */
  async getBests(session: any, targetQQ?: number): Promise<{ player: any, bests: PlayerBests }> {
    const isSelf = !targetQQ || (session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        const { provider, identifier } = this._getProviderAndIdentifier(bound.source, Number(session.userId), bound.credentials)
        try {
          const player = await this.client.players(identifier, provider)
          const bests = await this.client.bests(identifier, provider)
          return { player, bests }
        } catch (e: any) {
          throw new Error(`使用您手动绑定的专属数据源 [${bound.source}] 查询失败: ${e.message}`)
        }
      }
    }

    const requestQQ = targetQQ || Number(session?.userId)
    const defaultSource = this.config.defaultSource

    try {
      return await this._tryFetchBests(defaultSource, requestQQ)
    } catch (e1: any) {
      if (this.config.fallbackSource === 'none' || this.config.fallbackSource === defaultSource) {
        throw new Error(`[${defaultSource}] 数据源查分失败并且没有备用数据源: ${e1.message || e1}`)
      }
      try {
        return await this._tryFetchBests(this.config.fallbackSource as any, requestQQ)
      } catch (e2: any) {
        throw new Error(`自动回退至 [${this.config.fallbackSource}] 后查分依然失败: ${e2.message || e2} (主源错误原因: ${e1.message || e1})`)
      }
    }
  }

  /** 获取玩家全部成绩 */
  async getScores(session: any, targetQQ?: number): Promise<MaimaiScores> {
    const isSelf = !targetQQ || (session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        const { provider, identifier } = this._getProviderAndIdentifier(bound.source, Number(session.userId), bound.credentials)
        try {
          return await this.client.scores(identifier, provider)
        } catch (e: any) {
          throw new Error(`使用绑定数据源 [${bound.source}] 查询成绩失败: ${e.message}`)
        }
      }
    }

    const requestQQ = targetQQ || Number(session?.userId)
    const identifier = new PlayerIdentifier({ qq: requestQQ })
    const provider = this.config.defaultSource === 'lxns' ? this.lxns : this.df
    return await this.client.scores(identifier, provider)
  }

  /** 获取牌子进度 */
  async getPlates(session: any, plate: string, targetQQ?: number): Promise<any> {
    const isSelf = !targetQQ || (session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        const { provider, identifier } = this._getProviderAndIdentifier(bound.source, Number(session.userId), bound.credentials)
        try {
          return await this.client.plates(identifier, plate, provider)
        } catch (e: any) {
          throw new Error(`使用绑定数据源 [${bound.source}] 查询牌子进度失败: ${e.message}`)
        }
      }
    }

    const requestQQ = targetQQ || Number(session?.userId)
    const identifier = new PlayerIdentifier({ qq: requestQQ })
    const provider = this.config.defaultSource === 'lxns' ? this.lxns : this.df
    return await this.client.plates(identifier, plate, provider)
  }

  /** 获取 Rating 排行榜（直接调用水鱼 API，maimai.js 不支持） */
  async getRatingRanking(): Promise<any[]> {
    const baseUrl = this.config.maimaiProberProxy || 'https://www.diving-fish.com/api/maimaidxprober'
    const resp = await fetch(`${baseUrl}/rating_ranking`, {
      headers: this.config.dfToken ? { 'developer-token': this.config.dfToken } : {}
    })
    if (!resp.ok) throw new Error(`获取排行榜失败: HTTP ${resp.status}`)
    return await resp.json()
  }

  /** 获取歌曲库 */
  async getSongs(): Promise<MaimaiSongs> {
    return await this.client.songs()
  }

  private async _tryFetchBests(role: 'diving_fish' | 'lxns', qq: number): Promise<{ player: any, bests: PlayerBests }> {
    const provider = role === 'lxns' ? this.lxns : this.df
    const identifier = new PlayerIdentifier({ qq })
    const player = await this.client.players(identifier, provider)
    const bests = await this.client.bests(identifier, provider)
    return { player, bests }
  }
}
