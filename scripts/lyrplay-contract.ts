// Checks a LyrPlay source tree for what Squire relies on: the bridge in src/native/lyrplay.ts and the plugin's
// LyrPlay redirect in plugin/Squire/Plugin.pm (see docs/lyrplay-bridge.md). Prints the missing items as Markdown
// and exits 1 if there are any. Usage: node scripts/lyrplay-contract.ts <LyrPlay checkout>
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// Fixed strings, so a hit means LyrPlay's code still says exactly this
const CONTRACT: { text: string; breaks: string }[] = [
  { text: 'path: "/material/"', breaks: 'LyrPlay no longer loads /material/, so the plugin redirect never runs' },
  { text: 'nativePlayer=w&nativeConnectionStatus=w', breaks: 'Squire no longer installs the bridge or sends connection status' },
  { text: '&appSettings=', breaks: 'The plugin no longer recognises LyrPlay, and Rooms loses the settings button' },
  { text: 'lmsstream://settings', breaks: 'Squire rejects the settings URL, and the plugin no longer recognises LyrPlay' },
  { text: '&single', breaks: 'Player Focus no longer limits Rooms to the phone' },
  { text: 'mskNative', breaks: 'Player switches and connection status no longer reach LyrPlay' },
  { text: 'MATERIAL-PLAYER', breaks: 'LyrPlay no longer understands player switch messages' },
  { text: 'MATERIAL-CONNETIONSTATUS', breaks: 'LyrPlay no longer understands connection messages' },
  { text: 'setCurrentPlayer', breaks: 'LyrPlay can no longer reselect itself after a reconnect' },
  { text: 'incrementVolume', breaks: 'Phone volume buttons no longer change another room' },
  { text: 'decrementVolume', breaks: 'Phone volume buttons no longer change another room' },
  { text: 'refreshStatus', breaks: 'Squire no longer polls straight away after LyrPlay returns from the background' },
  { text: 'connectToCometD', breaks: 'Squire no longer polls straight away after a network handover' },
  { text: '--top-pad', breaks: 'Squire falls back to the safe-area inset for top padding' },
  { text: 'lyrplayStreamText', breaks: 'Now playing no longer shows the stream format' },
  { text: 'host == serverHost', breaks: 'The plugin redirect may be blocked: LyrPlay may stop allowing navigation within its server' },
]

// App sources only: tests and the tvOS app could keep a string alive after the iOS app drops it
function swiftSources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return /Tests$|tvOS|^\./.test(entry.name) ? [] : swiftSources(path)
    return entry.name.endsWith('.swift') ? [path] : []
  })
}

const root = process.argv[2]
if (!root) {
  console.error('usage: node scripts/lyrplay-contract.ts <LyrPlay checkout>')
  process.exit(2)
}

const files = swiftSources(root)
if (files.length === 0) {
  console.error(`No Swift sources under ${root}`)
  process.exit(2)
}
const source = files.map((file) => readFileSync(file, 'utf8')).join('\n')
const missing = CONTRACT.filter(({ text }) => !source.includes(text))

if (missing.length === 0) {
  console.log(`All ${CONTRACT.length} items found in ${files.length} Swift files.`)
} else {
  console.log(`These no longer appear in LyrPlay's app sources:\n`)
  for (const { text, breaks } of missing) console.log(`- \`${text}\`: ${breaks}`)
  process.exit(1)
}
