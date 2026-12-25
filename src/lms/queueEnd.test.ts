import { expect, it } from 'vitest'
import { parseChoices } from './queueEnd'

it('reads the choices, skipping any that would run something else', () => {
  const item = (text: string, cmd: (string | number)[], radio = 0) => ({ text, radio, actions: { do: { cmd } } })
  expect(
    parseChoices([
      item('Disabled', ['playerpref', 'plugin.dontstopthemusic:provider', 0], 1),
      item('Song Mix', ['playerpref', 'plugin.dontstopthemusic:provider', 'PLUGIN_RANDOM_TRACK']),
      item('Odd', ['playlist', 'clear']),
      { text: 'Heading' },
    ]),
  ).toEqual([
    { label: 'Disabled', value: 0, selected: true },
    { label: 'Song Mix', value: 'PLUGIN_RANDOM_TRACK', selected: false },
  ])
})
