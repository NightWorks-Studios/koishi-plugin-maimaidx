import { Renderer } from '../renderer'
import { escapeHtml } from '../utils/html'

/**
 * 内置指令帮助图 HTML（当本地缺少 maimaidxhelp.png 时自动渲染）
 */
export function renderHelpHtml(renderer: Renderer): string {
  const safeWatermark = escapeHtml(renderer.config.customWatermark || 'Designed for maimai DX')
  const safeBotName = escapeHtml(renderer.config.botName || 'koishi-plugin-maimaidx')
  const sections = [
    {
      title: '账号绑定与基础',
      color: '#5c6bc0',
      items: [
        ['绑定水鱼 [用户名|token:xxx]', '水鱼 OAuth 2.0 设备码授权或用户名/导入 Token 绑定'],
        ['绑定落雪 [code:xxx|好友码|Token]', '落雪 OAuth 2.0 / 好友码 / 个人 Token 绑定'],
        ['解绑', '解除当前查分数据源绑定'],
        ['今日mai', '每日固定人品运势（宜/忌）与推荐曲目'],
        ['查看排名 [页码] / 我的排名', '查看水鱼全服 Rating 排行榜图与个人排名'],
      ],
    },
    {
      title: '成绩查询与分析',
      color: '#ec407a',
      items: [
        ['b50 [QQ|@提及|用户名]', '查询 Best 50 成绩图（兼容水鱼 / 落雪）'],
        ['ap50 / ap+50 / fc50 / dx50 / 达成率50', '按 AP / AP+ / FC / DX星级 / 达成率筛选的分表 B50'],
        ['拟合b50 / 全曲b50 / 寸b50 / 锁血b50', '拟合定数、无版本限制、寸止(99.5~100.5%)、锁血趣味 B50'],
        ['白b50 / 紫b50 / 红b50', '仅含 Re:MASTER / MASTER / EXPERT 单难度的 B50'],
        ['热力图 / 趋势图 [QQ|@提及]', '落雪近 26 周出勤热力图、Rating 成长曲线与近期游玩'],
        ['底力分析 [QQ|@提及|用户名]', '分析 B50 定数分布、评级占比与推分地板线'],
        ['minfo <ID|曲名|别名>', '查询单曲个人各难度成绩与 DX 分数'],
        ['ginfo [绿黄红紫白]<曲目>', '查询单曲全服游玩次数、拟合定数与平均达成率'],
        ['分数线 <难度+ID> <达成率>', '计算目标达成率容错与 BREAK 50 落等价'],
        ['计算分数 <定数>的<达成率>是多少分', '换算单曲 Rating（含 CiRCLE AP+1 规则）'],
      ],
    },
    {
      title: '曲库检索与别名',
      color: '#26a69a',
      items: [
        ['查歌 <关键词> [页码]', '模糊搜索歌曲，单结果直出曲目详情图'],
        ['id <歌曲ID>', '按歌曲数字 ID 查看谱面物量与理论底分'],
        ['随歌 / 来个 [dx|sd][颜色]<等级>', '全曲库随机或按条件筛选随机抽歌'],
        ['定数查歌 <定数或范围> [页码]', '按单一定数或区间查询全部 SD/DX 谱面'],
        ['bpm查歌 / 曲师查歌 / 谱师查歌', '按 BPM、曲师或谱师名称检索（支持分页）'],
        ['别名查歌 <别名> / 查看别名 <曲目>', '曲目别名双向查询'],
      ],
    },
    {
      title: '定数表 / 完成表 / 娱乐',
      color: '#ab47bc',
      items: [
        ['定数表 <等级> / 完成表 <等级>', '生成指定等级定数一览图或个人完成进度表'],
        ['牌子进度 <牌子名>', '查看牌子完成进度文字清单（如 极将、舞舞将）'],
        ['牌子完成表 <牌子名>', '生成牌子完成进度视觉图（已完成/未完成矩阵）'],
        ['等级进度 <等级> <目标评级>', '统计指定等级达成 S~SSS+ / FC~AP+ 进度'],
        ['猜歌 / 猜曲绘 / 提示 / 不猜了', '群聊猜歌与猜曲绘游戏（支持曲名与别名作答）'],
        ['猜歌开关 / 别名推送 开启|关闭', '群管理员控制本群功能开关'],
      ],
    },
  ]

  const cardsHtml = sections.map(sec => `
    <div class="card">
      <div class="card-header" style="background:${sec.color};">${escapeHtml(sec.title)}</div>
      <div class="card-body">
        ${sec.items.map(([cmd, desc]) => `
          <div class="row">
            <div class="cmd">${escapeHtml(cmd)}</div>
            <div class="desc">${escapeHtml(desc)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('')

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    padding: 36px 40px 28px;
    font-family: "Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", sans-serif;
    background: linear-gradient(155deg, #6b78ff 0%, #99b8ff 36%, #d5f5eb 78%, #ffffff 100%);
    color: #24294a;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 24px;
    padding: 22px 28px;
    border-radius: 20px;
    background: rgba(255, 255, 255, 0.88);
    box-shadow: 0 10px 30px rgba(72, 86, 178, 0.14);
  }
  .title {
    font-size: 36px;
    font-weight: 800;
    color: #3945a8;
    letter-spacing: 0.5px;
  }
  .subtitle {
    margin-top: 6px;
    font-size: 16px;
    color: #5b648f;
  }
  .badge {
    padding: 10px 18px;
    border-radius: 999px;
    background: linear-gradient(135deg, #5c6bc0, #7e57c2);
    color: #fff;
    font-size: 16px;
    font-weight: 700;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }
  .card {
    background: rgba(255, 255, 255, 0.92);
    border-radius: 18px;
    overflow: hidden;
    box-shadow: 0 8px 24px rgba(55, 68, 150, 0.10);
    border: 1px solid rgba(114, 127, 232, 0.18);
  }
  .card-header {
    padding: 12px 20px;
    color: #fff;
    font-size: 20px;
    font-weight: 700;
  }
  .card-body {
    padding: 14px 20px 16px;
  }
  .row {
    padding: 8px 0;
    border-bottom: 1px dashed rgba(120, 130, 190, 0.22);
  }
  .row:last-child { border-bottom: none; }
  .cmd {
    font-size: 16px;
    font-weight: 700;
    color: #2f3a8f;
    font-family: "JetBrains Mono", "Consolas", "Noto Sans CJK SC", monospace;
  }
  .desc {
    margin-top: 3px;
    font-size: 14px;
    color: #555f88;
  }
  .footer {
    margin-top: 22px;
    text-align: center;
    font-size: 15px;
    font-weight: 600;
    color: #5561b8;
  }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">maimai DX 指令帮助手册</div>
      <div class="subtitle">koishi-plugin-maimaidx · 基于 maimai.js v2.1（支持水鱼 / 落雪 OAuth 2.0 双源）</div>
    </div>
    <div class="badge">Koishi Plugin</div>
  </div>
  <div class="grid">${cardsHtml}</div>
  <div class="footer">${safeWatermark} · Generated by ${safeBotName}</div>
</body>
</html>`
}
