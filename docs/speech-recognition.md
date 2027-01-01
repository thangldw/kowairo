# Speech recognition: TinyASR in place of Whisper small

Free speaking, conversation, stories, interpreting and imported shadowing clips turn speech into text on the
device. Up to 1.0.0-rc.5 that was Whisper small (int8, 240 MB, through Transformers.js). It is now
[TinyASR](https://github.com/dkaraush/tinyasr) by Telegram, one pack per language.

Measured on 2027-01-01 in headless Chromium on a 4-core x86 server, one thread (the web app is not
cross-origin isolated), with the app's own code and the exact pinned Whisper files. TinyASR: engine commit
388ffb2, beam 4, packs at Hugging Face revision 0b8ad96, relaxed-SIMD build. The plain build, for browsers without
relaxed SIMD, gives the same error within 0.1 points on the three FLEURS sets and takes 30 to 50% longer.

## Accuracy

Error in %, lower is better. "Text" is word error for English (Whisper's English normaliser) and character error
for Japanese and Mandarin (punctuation removed, traditional characters mapped to simplified). "App" is the error in
the unit the screens compare: words, morae or syllables with tone. The interval is a 95% bootstrap interval of
TinyASR minus Whisper on the text error; an interval that contains 0 is no clear difference.

| Clips | n | Whisper text | TinyASR text | Interval | Whisper app | TinyASR app |
|---|---|---|---|---|---|---|
| Japanese, native (FLEURS test) | 100 | 15.0 | **8.4** | -8.2 to -5.1 | 9.4 | **5.3** |
| Mandarin, native (FLEURS test) | 100 | 14.3 | **11.3** | -4.3 to -1.6 | 6.7 | **4.7** |
| Mandarin, native short sentences (OMPAL) | 40 | 6.4 | 4.0 | -5.0 to 0.0 | 4.0 | 3.3 |
| Mandarin, French learners (OMPAL) | 200 | **25.1** | 29.3 | +1.6 to +6.7 | **22.7** | 26.7 |
| English, native (FLEURS test) | 100 | 11.3 | 11.4 | -2.5 to +2.2 | 8.1 | 8.4 |
| English, Mandarin-speaking learners (speechocean762) | 200 | **21.1** | 24.4 | +0.3 to +6.0 | 21.7 | 21.3 |
| English, single words (`audio/en/`) | 22 | **0.0** | 22.7 | +4.5 to +45.5 | 4.5 | 13.6 |

Recordings over 30 s, made by joining the clips above with short pauses:

| Takes | n | Whisper text | TinyASR text |
|---|---|---|---|
| 40 to 50 s, English learners / Mandarin learners / Japanese natives | 6 each | 43.4 / 30.2 / 38.0 | **26.9 / 20.4 / 5.6** |
| 99 to 117 s, native English / Mandarin / Japanese | 4 each | 40.1 / 33.0 / 55.0 | **8.4 / 10.7 / 8.9** |

Whisper loses whole sentences where its 30 s windows join. The 40 to 50 s Mandarin difference is not certain
(6 takes, interval -30.0 to +9.4).

Silence, hiss, room noise, hum, clicks and breath (8 clips of 5 s per language): TinyASR wrote nothing for all 24.
Whisper wrote something for all 24 ("you", "ん", "我爱你"), which the screens would have shown as the learner's words.

**Mispronounced words written as if they were right.** In the learner sets, raters marked each word or syllable.
Of those marked wrong, TinyASR still wrote the target for 45% in Mandarin (159 of 357; Whisper 50%) and 21% in
English (22 of 104; Whisper 26%). Of those marked right, both wrote the target equally often: 87% and 87% in Mandarin, 85%
and 86% in English. So a transcript is a hint about pronunciation with either model, not a score.

## Cost

| | Whisper small | TinyASR |
|---|---|---|
| Download | 240 MB, all languages | 35 MB English, 41 MB Japanese, 39 MB Mandarin |
| Time for one sentence of 8 to 20 s (median) | 14.5 to 17.3 s | 1.0 s English, 2.2 s Mandarin, 3.2 s Japanese |
| Page memory | about 1.2 GB | 350 to 410 MB |
| Library | Transformers.js from a CDN | 1.8 MB in `vendor/` |

## Decision

TinyASR for all three languages. Japanese is better on everything measured. In English and Mandarin short
sentences by learners are where Whisper is more accurate, by 3 to 4 points; against that stand the long takes, the invented
words on silence, and an answer in one to three seconds instead of fifteen.

A short answer cut tight to the voice can come back empty. `transcribe` then tries once more with half a second of
silence on each side; that recovered 3 of the 7 empty results and wrote nothing on the noise clips.

## Not measured

- Japanese learners: no openly licensed set was found. Vietnamese learners in any language.
- Phones, Safari and Firefox, and the packaged desktop app.
