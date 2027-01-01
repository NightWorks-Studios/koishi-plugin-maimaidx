import { describe, it, expect, vi } from 'vitest'

vi.mock('koishi', () => ({
  h: {
    image: (url: string) => ({ type: 'img', attrs: { src: url } }),
  },
}))

import {
  escapeMdLinkText,
  encodeQQInlineCmd,
  qqInlineLink,
  formatQQMarkdownLines,
  buildClickableList,
  normalizeButtonRows,
} from '../src/utils/qq'
import { renderSongInfoHtml } from '../src/renderer/info'

describe('QQ Native Markdown & UX helpers', () => {
  it('escapes brackets and parentheses in song titles for Markdown links', () => {
    const escaped = escapeMdLinkText('#264 [宴]Oshama Scramble! (Cranky Remix)')
    expect(escaped).toBe('#264 \\[宴\\]Oshama Scramble! \\(Cranky Remix\\)')
  })

  it('encodes inlinecmd commands using RFC 3986', () => {
    expect(encodeQQInlineCmd('/id 264')).toBe('%2Fid%20264')
    expect(encodeQQInlineCmd('/查歌 Oshama!')).toContain('%21')
  })

  it('builds mqqapi://aio/inlinecmd clickable links', () => {
    const link = qqInlineLink('#264 Oshama Scramble!', '/id 264')
    expect(link).toBe('[#264 Oshama Scramble!](mqqapi://aio/inlinecmd?command=%2Fid%20264&reply=false&enter=true)')
  })

  it('converts single newlines to compact hard breaks without \\r paragraph spacing', () => {
    const formatted = formatQQMarkdownLines('今日人品值：83\n宜：拼机、越级\n\n今日推荐歌曲：\nID.264 - L\'épilogue')
    expect(formatted).not.toContain('\r')
    expect(formatted).toBe('今日人品值：83  \n宜：拼机、越级\n\n今日推荐歌曲：  \nID.264 - L\'épilogue')
  })

  it('builds dual-mode clickable list without Markdown ordered-list hijacking', () => {
    const out = buildClickableList(
      '为您找到 2 首相关歌曲（第 1/1 页）：',
      [
        { label: '#264 [宴]Oshama Scramble! (Cranky Remix)', suffix: '[UTAGE]', command: '/id 264' },
        { label: '#834 PANDORA PARADOXXX', suffix: '[SD]', command: '/id 834' },
      ],
      '使用「id <曲目ID>」查看详情。',
      '点击曲名即可直接查看谱面详情'
    )

    expect(out.text).not.toContain('mqqapi://')
    expect(out.text).toContain('• #264 [宴]Oshama Scramble! (Cranky Remix) [UTAGE]')
    expect(out.text).not.toMatch(/^\d+\.\s/m)

    expect(out.markdown).toContain('mqqapi://aio/inlinecmd?command=%2Fid%20264&reply=false&enter=true')
    expect(out.markdown).toContain('\\[宴\\]Oshama Scramble! \\(Cranky Remix\\)')
    expect(out.markdown).toContain('点击曲名即可直接查看谱面详情')
    expect(out.markdown).not.toMatch(/^\d+\.\s/m)
  })

  it('normalizes 1D and 2D keyboard button rows', () => {
    const single = normalizeButtonRows([
      { text: '单曲成绩', command: '/minfo 834' },
      { text: '谱面统计', command: '/ginfo 834' },
    ])
    expect(single).toHaveLength(1)
    expect(single[0]).toHaveLength(2)

    const multi = normalizeButtonRows([
      [{ text: '底力分析', command: '/底力分析' }],
      [],
      [{ text: 'AP50', command: '/ap50' }, { text: 'FC50', command: '/fc50' }],
    ])
    expect(multi).toHaveLength(2)
    expect(multi[1]).toHaveLength(2)
  })

  it('centers song_bg difficulty labels inside the left colored column (left:184px)', () => {
    const mockRenderer = {
      config: { botName: 'TestBot', customWatermark: '' },
      hasAsset: () => true,
      getAssetUrl: (p: string) => `file:///static/${p}`,
      getCoverUrl: () => 'file:///static/mai/cover/598.png',
    } as any

    const mockSong = {
      id: 598,
      title: 'すーぱーぬこになりたい',
      artist: 'まふまふ',
      bpm: 194,
      genre: 'niconico & VOCALOID',
      version: 19000,
      difficulties: {
        standard: [
          { level: '6', level_value: 6, tap_num: 248, hold_num: 4, slide_num: 4, touch_num: 0, break_num: 9, note_designer: '-' },
          { level: '13+', level_value: 13.7, tap_num: 721, hold_num: 23, slide_num: 117, touch_num: 0, break_num: 36, note_designer: 'ぴちネコ' },
        ],
        dx: [],
        utage: [],
      },
    } as any

    const html = renderSongInfoHtml(mockSong, mockRenderer)
    expect(html).toContain('left:184px;')
    expect(html).not.toContain('left:118px;')
  })
})
