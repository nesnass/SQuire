import { describe, expect, it } from 'vitest'
import { parseScan } from './scan'

describe('parseScan', () => {
  it('reads when the last scan ended', () => {
    expect(parseScan({ lastscan: '1798066431' })).toEqual({ running: false, last: new Date(1798066431000) })
  })
  it('reads how far a running scan is', () => {
    expect(parseScan({ rescan: '1', progressname: 'Files', progressdone: 5, progresstotal: 20 })).toMatchObject({
      running: true,
      step: 'Files',
      part: 0.25,
    })
  })
  it('leaves the part out when the total is unknown', () => {
    expect(parseScan({ rescan: '1', progresstotal: 0 }).part).toBeUndefined()
  })
})
