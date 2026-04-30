import { Context } from 'koishi'
import { Config } from './config'
import { MaimaiClient, DivingFishProvider, LXNSProvider, WechatProvider, PlayerIdentifier, PlayerBests } from 'maimai.js'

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

  // 统一接口：获取最佳成绩 (B50 接口)
  async getBests(session: any, targetQQ?: number): Promise<{ player: any, bests: PlayerBests }> {
    // Is queried self?
    const isSelf = !targetQQ || (session?.userId === targetQQ.toString())

    if (isSelf) {
      const bound = await this.getBoundPlayer(session)
      if (bound) {
        let identifier: PlayerIdentifier
        let provider: any
        
        switch(bound.source) {
          case 'wechat':
             identifier = new PlayerIdentifier({ credentials: bound.credentials || this.config.wechatToken })
             provider = this.wechat
             break
          case 'lxns':
             identifier = new PlayerIdentifier({ credentials: bound.credentials || this.config.lxnsToken, qq: Number(session.userId) })
             provider = this.lxns
             break
          case 'diving_fish':
          default:
             identifier = new PlayerIdentifier({ username: bound.credentials, qq: Number(session.userId) })
             provider = this.df
             break
        }
        
        try {
           const player = await this.client.players(identifier, provider)
           const bests = await this.client.bests(identifier, provider)
           return { player, bests }
        } catch (e: any) {
           throw new Error(`使用您手动绑定的专属数据源 [${bound.source}] 查询失败: ${e.message}`)
        }
      }
    }

    // Generic Fetching with Defaults and Fallbacks
    const requestQQ = targetQQ || Number(session?.userId)
    
    const defaultSource = this.config.defaultSource

    try {
       return await this._tryFetchByRole(defaultSource, requestQQ)
    } catch (e1: any) {
       if (this.config.fallbackSource === 'none' || this.config.fallbackSource === defaultSource) {
          throw new Error(`[${defaultSource}] 数据源查分失败并且没有备用数据源: ${e1.message || e1}`)
       }
       // Fallback logic
       try {
          return await this._tryFetchByRole(this.config.fallbackSource as any, requestQQ)
       } catch (e2: any) {
          throw new Error(`自动回退至 [${this.config.fallbackSource}] 后查分依然失败: ${e2.message || e2} (主源错误原因: ${e1.message || e1})`)
       }
    }
  }

  private async _tryFetchByRole(role: 'diving_fish' | 'lxns', qq: number): Promise<{ player: any, bests: PlayerBests }> {
     let provider: any
     let identifier = new PlayerIdentifier({ qq })
     
     switch(role) {
       case 'lxns':
          provider = this.lxns
          break
       case 'diving_fish':
       default:
          provider = this.df
          break
     }
     
     const player = await this.client.players(identifier, provider)
     const bests = await this.client.bests(identifier, provider)
     return { player, bests }
  }
}
