/**
 * 从原插件 tool.py 移植的 qqhash 算法
 * 用于今日运势等基于用户ID的伪随机
 */
export function qqhash(qq: number): number {
  const days = Math.floor(Date.now() / 86400000) // 每天变化
  let h = (qq + days) & 0xFFFFFFFF
  // 简单的哈希混合
  h = ((h >> 16) ^ h) * 0x45d9f3b & 0xFFFFFFFF
  h = ((h >> 16) ^ h) * 0x45d9f3b & 0xFFFFFFFF
  h = (h >> 16) ^ h
  return h >>> 0 // 确保无符号
}
