# Voice audit

## Render the missing clips

```
node scripts/render-audio.mjs --dry-run                       # list + characters, no key, no API call
SARVAM_API_KEY=... node scripts/render-audio.mjs --missing    # renders only missing + stale clips, voice "priya", updates the manifest and web/src/data/clip-index.json
```

Needs ffmpeg. `--langs ta,hi` limits languages; `--budget 60` is the rupee cap (default 60; the job below is about Rs 9.6). After a render: `npm run check`, commit the new mp3 files, `scripts/audio-manifest.json` and `web/src/data/clip-index.json`, then move the keys from `scripts/spoken-keys-new.json` into `scripts/spoken-keys.json`.

## Where the app speaks

All speech goes through `speakStep` (web/src/speak.ts): clip, else browser voice, else silent. Call sites in web/src/main.ts: `say()` (flow prompts), `ask()`/`talk()` (questions, "didn't catch that"), `handsFree()` (cover prompt then go.voice / go.pin), result headline, con.body, np.body, near.body.

| Copy key | Spoken where | Clip en/ta/hi/kn | Fresh |
|---|---|---|---|
| eye.coverLeft, eye.coverRight | cover-an-eye screen | yes x4 | yes |
| eye.how | first eye intro | yes x4 | yes |
| voice.again, voice.tap | after an unclear answer | yes x4 | yes |
| pin.body | pinhole screen | yes x4 | yes |
| near.body | near-point intro | yes x4 | yes |
| flags.sudden/curtain/pain/injury/diabetes | safety questions | yes x4 | yes |
| colour.title | colour plates | yes x4 | yes |
| amsler.qRight/qLeft, dial.qRight/qLeft | grid and dial questions | yes x4 | yes |
| res.green/grid/amber/red/urgent | result headline | yes x4 | yes |
| go.voice, go.pin | "say start / wait / skip" after the prompt | NO | n/a |
| con.body, np.body | contrast and near-point checks | NO | n/a |
| duo.qRight, duo.qLeft | red-green question | NO | n/a |
| acc.head, opt.head | result headline for borderline / capped chart | NO | n/a |
| go.stepBack | "walk back, {d} m" (has a number) | cannot (placeholder) | browser voice |

Stale clips: none. Every existing clip (22 keys x 4 languages = 88) matches the manifest hash of today's copy (tests/audio.test.ts enforces it).

Update, 30 Nov: commit 32f04f7 rendered the 8 missing keys. Now 30 keys x 4 languages = 120 clips, and no clip is missing. The text below records the state before that commit.

Missing clips (before 32f04f7): 8 keys x 4 languages = 32 clips. These currently fall back to the browser voice, which can be a different voice from "priya" in the middle of a session.

| Language | Clips | Characters |
|---|---|---|
| en | 8 | 802 |
| ta | 8 | 947 |
| hi | 8 | 698 |
| kn | 8 | 756 |
| Total | 32 | 3203 (about Rs 9.6 at Rs 30 per 10k) |

go.stepBack stays on the browser voice (it says the distance). If wanted, a clip without the number ("Walk back to your mark") would need a new copy key.

## Changes made (no key needed)

- Stale-clip guard at runtime: `web/src/data/clip-index.json` lists only clips whose recorded text equals today's copy (FNV hash). `speakStep` plays a clip only if listed; otherwise it speaks the text. This also stops a 404 fetch for keys with no clip. Regenerate with `npm run clip-index` (render-audio does it too); tests fail if the index is out of date.
- Fallback voice is picked once per language and kept for the session; a language with no voice no longer waits 0.8 s before every prompt.
- `<html data-speaking>` is now set by `speakStep` and cleared on stop, on error, when the prompt ends, and on `pagehide`. A cut-off prompt cannot clear the flag of the prompt that replaced it.
- Dead time trimmed: 250 ms to 180 ms after each answer (E test); 150 ms to 60 ms between safety questions. Kept: 650 ms after the near-point chime (the chime is about 500 ms long), the 150 ms listener restart (iPhone spin guard).

## Cut-off check

`speakStep` always calls `stopSpeaking()` first, which bumps `gen`, pauses the shared audio element and cancels browser speech. A clip or voice load that finishes after a newer prompt started checks `gen` and stays silent. Two prompts cannot overlap.

Known limit (unchanged): `handsFree` waits at most 6 s for the cover prompt plus "say start" before it opens the mic; on a slow clip the "say start" line can still be playing when listening starts. Not changed: it protects iPhone Safari hangs.
