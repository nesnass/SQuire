import { describe, expect, it } from 'vitest'
import { connectionMessage, parseHostParams, playerMessage } from './lyrplay'

// The query strings LyrPlay builds (ContentView.swift materialWebURL)
const LYRPLAY = '?hide=mediaControls&nativePlayer=w&nativeConnectionStatus=w&topPad=59&appSettings=lmsstream://settings'
const LYRPLAY_FOCUS = '?player=iPhone&single&hide=mediaControls&nativePlayer=w&nativeConnectionStatus=w&appSettings=lmsstream://settings'

describe('parseHostParams', () => {
  it('reads LyrPlay params', () => {
    expect(parseHostParams(LYRPLAY)).toEqual({
      native: true,
      connectionStatus: true,
      settings: { url: 'lmsstream://settings', name: 'App settings' },
      focusPlayer: undefined,
    })
  })
  it('names the settings button from appSettingsName', () => {
    expect(parseHostParams(`${LYRPLAY}&appSettingsName=iOS%20App%20Settings`).settings?.name).toBe('iOS App Settings')
  })
  it('focuses on the named player only with single', () => {
    expect(parseHostParams(LYRPLAY_FOCUS).focusPlayer).toBe('iPhone')
    expect(parseHostParams('?player=iPhone').focusPlayer).toBeUndefined()
  })
  it('accepts only lmsstream: settings URLs', () => {
    expect(parseHostParams('?appSettings=javascript:alert(1)').settings).toBeUndefined()
    expect(parseHostParams('?appSettings=https://example.com').settings).toBeUndefined()
    expect(parseHostParams('?appSettings=lmsstream://settings&appSettings=javascript:alert(1)').settings?.url).toBe(
      'lmsstream://settings',
    )
  })
  it('ignores bridge values other than w', () => {
    expect(parseHostParams('?nativePlayer=3').native).toBe(false)
  })
  it('is inert in a plain browser', () => {
    expect(parseHostParams('')).toEqual({ native: false, connectionStatus: false, settings: undefined, focusPlayer: undefined })
  })
})

describe('playerMessage', () => {
  it('uses the line format LyrPlay parses', () => {
    expect(playerMessage({ id: 'aa:bb:cc:dd:ee:ff', name: 'Kitchen', ip: '192.168.1.50:34657' })).toBe(
      'MATERIAL-PLAYER\nID aa:bb:cc:dd:ee:ff\nNAME Kitchen\nIP 192.168.1.50:34657',
    )
  })
  it('omits unknown name and IP', () => {
    expect(playerMessage({ id: 'aa:bb:cc:dd:ee:ff' })).toBe('MATERIAL-PLAYER\nID aa:bb:cc:dd:ee:ff')
  })
})

describe('connectionMessage', () => {
  it("keeps Material's spelling", () => {
    expect(connectionMessage(false)).toBe('MATERIAL-CONNETIONSTATUS\nCONNECTED false')
  })
})
