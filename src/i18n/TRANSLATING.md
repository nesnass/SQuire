# Translating Squire

Each language is one JSON file in this folder. You can add or improve one entirely on GitHub.

## Add a language

1. Copy `en.json` to a file named after your language's code: `de.json`, `fr.json`, `pt-br.json`.
2. Translate the text on the right of each colon. Leave the names on the left as they are.
3. Remove any lines you don't translate. Squire shows those in English.
4. Open a pull request. The language appears in Squire's settings by itself, with no code to change.

## Rules

- Keep `{words}` in braces exactly as they are. They are filled in while Squire runs, and you can move them to suit the sentence.
- Entries with `one` and `other` depend on a number. Use the forms your language has: Russian uses `one`, `few`, `many` and `other`, Japanese only `other`.
- Keep the tab names (`tabs.`) and buttons short. They have to fit a phone.
- `LMS` is the music server. Leave it, `LyrPlay` and `Squire` untranslated.

Every pull request is checked for broken JSON, wrong names and missing `{words}`. If the check fails, its message names the entry to fix.

`pnpm test` runs the same check on your computer.
