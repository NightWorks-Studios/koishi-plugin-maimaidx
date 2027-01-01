import { describe, it, expect } from 'vitest'
import { FCType, FSType, Version } from 'maimai.js'
import {
  computeRa,
  computeScoreFromDsAndAchv,
  normalizeFcKey,
  normalizeFsKey,
  getFcRank,
  getFsRank,
  getVersionName,
} from '../src/data/constants'

describe('constants & maimai.js 2.0 helpers', () => {
  it('computes rating via ScoreCoefficient including CiRCLE SSS+ AP/AP+ +1 bonus', () => {
    // 14.0 * 100.5% * 0.224 = 315.168 -> 315; with AP/AP+ -> 316
    expect(computeRa(14.0, 100.5)).toBe(315)
    expect(computeRa(14.0, 100.5, FCType.FC)).toBe(315)
    expect(computeRa(14.0, 100.5, FCType.AP)).toBe(316)
    expect(computeRa(14.0, 100.5, FCType.APP)).toBe(316)
    expect(computeScoreFromDsAndAchv(13.2, 100.5)).toBe(297)
    expect(computeScoreFromDsAndAchv(14.0, 102)).toBe(0)
  })

  it('normalizes numeric FCType (including FCType.APP === 0) and legacy strings', () => {
    expect(normalizeFcKey(FCType.APP)).toBe('app')
    expect(normalizeFcKey(FCType.AP)).toBe('ap')
    expect(normalizeFcKey(FCType.FCP)).toBe('fcp')
    expect(normalizeFcKey(FCType.FC)).toBe('fc')
    expect(normalizeFcKey('ap+')).toBe('app')
    expect(normalizeFcKey('fc+')).toBe('fcp')
    expect(normalizeFcKey(null)).toBe('')
    expect(normalizeFcKey(undefined)).toBe('')

    expect(getFcRank(FCType.FC)).toBe(0)
    expect(getFcRank(FCType.FCP)).toBe(1)
    expect(getFcRank(FCType.AP)).toBe(2)
    expect(getFcRank(FCType.APP)).toBe(3)
    expect(getFcRank(null)).toBe(-1)
  })

  it('normalizes numeric FSType (including FSType.SYNC === 0) and legacy strings', () => {
    expect(normalizeFsKey(FSType.SYNC)).toBe('sync')
    expect(normalizeFsKey(FSType.FS)).toBe('fs')
    expect(normalizeFsKey(FSType.FSP)).toBe('fsp')
    expect(normalizeFsKey(FSType.FSD)).toBe('fsd')
    expect(normalizeFsKey(FSType.FSDP)).toBe('fsdp')
    expect(normalizeFsKey('fdx')).toBe('fsd')
    expect(normalizeFsKey('fdxp')).toBe('fsdp')
    expect(normalizeFsKey(null)).toBe('')

    expect(getFsRank(FSType.SYNC)).toBe(0)
    expect(getFsRank(FSType.FS)).toBe(1)
    expect(getFsRank(FSType.FSP)).toBe(2)
    expect(getFsRank(FSType.FSD)).toBe(3)
    expect(getFsRank(FSType.FSDP)).toBe(4)
    expect(getFsRank(undefined)).toBe(-1)
  })

  it('maps numeric Version values to version strings', () => {
    expect(getVersionName(Version.MAIMAI_DX_BUDDIES)).toBe('maimai でらっくす BUDDiES')
    expect(getVersionName(Version.MAIMAI_DX_PRISM)).toBe('maimai でらっくす PRiSM')
    expect(getVersionName('maimai FiNALE')).toBe('maimai FiNALE')
  })
})
