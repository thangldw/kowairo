# Mandarin v2 for learners whose first language is Vietnamese, Japanese or English

Run 2026-12-29 on Kaggle (notebook `kowairo-zh-l1-sim`, CPU, 277 s) at kowairo commit `32d3457`,
model `thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc` revision `5b57f98`, on the FLEURS Mandarin
log-probabilities from the `kowairo-zh-train` notebook (dev 292 clips, test 646 clips after
`../l2/fleurs.py labels`). Everything is scored by the app's own `scoreMandarin`.

Reproduce: run `../kowairo-zh-l1-sim.ipynb` on Kaggle with the `kowairo-zh-train` output attached,
or `python3 run.py <work> <out>` anywhere with those two zips. Outputs: `l1sim.md`, `l1sim.json`,
`l1-pairs.json`.

## Why simulated

No public recording of Vietnamese, Japanese or English speakers reading Mandarin with per-sound
error labels was found (searched again 2026-12-29). Seen and not usable: OMPAL (French L1, used in
`../l2/`), LATIC (Russian, Korean, French, Arabic; IEEE DataPort login), SAIT-EMA (Zenodo, six L2
speakers including Vietnamese, no error labels), the Japanese-learner database of Cao et al.
(Interspeech 2010, not released), iCALL (not public).

So each typical confusion is imitated on native speech: a learner asked for X who says Y is a
FLEURS syllable where the native said Y, scored against a target with X in its place (only when the
result is a syllable that occurs in the corpus; third-tone sandhi contexts skipped). The lists in
`confusions.json` come from teaching literature and studies of learner errors:

- Vietnamese: tones 1 and 4 (Tu 2023, Vietnamese speakers' disyllabic tones: tone 4 hardest, a
  second tone 4 produced as tone 1), tones 2 and 3, retroflex against dental and palatal initials,
  unaspirated q and ch, ü (as in `src/data/vi-errors.js`).
- Japanese: tone 3 produced as tone 2 and tones 2/3 (NTNU study of 25 Japanese learners' disyllabic
  tones), -n against -ng, retroflex initials, r as l, aspirated initials said unaspirated, ü.
- English: tones 2/3 and 1/4 (Ling and Schafer, English listeners' hardest tone pairs), j q x
  against zh ch sh and s, pinyin c read as s or k, ü.

## Result

When the wrong sound is said clearly, the app catches nearly all of each group's typical confusions,
and its note names the right sound:

| L1 | confusions | caught (wrong) | wrong or unclear | note names the sound said | natives saying X flagged |
|---|---|---|---|---|---|
| Vietnamese | 11 | 97.9% | 98.6% | 96.7% | 1.5% |
| Japanese | 22 | 97.8% | 98.5% | 96.6% | 1.6% |
| English | 12 | 98.1% | 98.9% | 96.8% | 1.5% |

Weakest (test): `ing` said as `in` (Japanese) caught 86.0%, named 83.8%; tone 4 said as tone 1
(Vietnamese, English) 95.5%. Natives saying `in` are flagged 10.5% of the time (408 syllables),
several times any other sound; worth a look (accent, label noise from pypinyin, or the `in`
threshold) before trusting -in/-ing feedback.

Extra per-L1 checks ("wrong when Y takes more than tau of P(X) + P(Y)", tau at the 99th percentile
of dev natives) stayed below the 10-point gain asked for on dev for every confusion, and on test
they caught at most 2 points more (zh>j, tone 4>1) while flagging up to 1.7 points more natives. None was kept, so the app scores every L1 the same way. What changes with the
first language is the language of the notes, the fix tips and the hard-sounds list
(`src/data/l1.js`).

Per confusion, test (X>Y: asked for X, said Y; "natives" = natives saying X, flagged wrong):

| confusion | L1 | n | caught | wrong or unclear | named | natives (n) |
|---|---|---|---|---|---|---|
| tone 1>4 | vi en | 400 | 97.5% | 97.8% | 96.8% | 2.7% (4239) |
| tone 4>1 | vi en | 400 | 95.5% | 95.8% | 94.3% | 1.7% (7571) |
| tone 3>2 | vi ja en | 400 | 97.5% | 98.0% | 96.3% | 2.2% (3033) |
| tone 2>3 | vi ja en | 400 | 97.8% | 98.3% | 95.5% | 2.6% (4903) |
| zh>z | vi ja | 400 | 98.0% | 98.3% | 96.3% | 1.0% (1250) |
| zh>j | vi ja en | 400 | 97.8% | 98.3% | 96.3% | 1.0% (1250) |
| ch>zh | vi ja | 400 | 97.8% | 98.5% | 96.0% | 1.3% (677) |
| q>j | vi ja | 400 | 99.5% | 100.0% | 98.5% | 0.4% (712) |
| x>sh | vi en | 400 | 99.3% | 100.0% | 98.5% | 1.1% (1309) |
| c>s | vi en | 280 | 98.9% | 99.6% | 98.2% | 2.0% (204) |
| ü>u | vi ja en | 41 | 97.6% | 100.0% | 97.6% | 0.0% (29) |
| an>ang | ja | 400 | 99.3% | 99.8% | 98.3% | 0.9% (755) |
| ang>an | ja | 400 | 98.0% | 99.3% | 97.0% | 0.6% (667) |
| en>eng | ja | 400 | 99.0% | 99.0% | 97.0% | 2.9% (794) |
| eng>en | ja | 400 | 96.8% | 97.3% | 95.3% | 2.0% (696) |
| in>ing | ja | 400 | 97.5% | 99.0% | 97.3% | 10.5% (408) |
| ing>in | ja | 400 | 86.0% | 86.5% | 83.8% | 1.5% (796) |
| ch>c | ja | 168 | 97.6% | 99.4% | 95.8% | 1.3% (677) |
| sh>s | ja | 258 | 98.1% | 98.8% | 97.7% | 0.7% (1592) |
| ch>q | ja | 400 | 99.3% | 99.8% | 98.0% | 1.3% (677) |
| sh>x | ja | 255 | 99.6% | 99.6% | 96.5% | 0.7% (1592) |
| r>l | ja | 400 | 98.5% | 99.5% | 97.8% | 0.8% (477) |
| p>b | ja | 400 | 98.5% | 98.8% | 98.5% | 1.1% (178) |
| t>d | ja | 400 | 98.8% | 99.3% | 98.8% | 0.6% (821) |
| k>g | ja | 400 | 99.5% | 100.0% | 99.3% | 0.6% (480) |
| c>z | ja | 400 | 99.8% | 100.0% | 98.0% | 2.0% (204) |
| x>s | en | 105 | 98.1% | 99.0% | 97.1% | 1.1% (1309) |
| q>ch | en | 220 | 98.6% | 99.5% | 95.0% | 0.4% (712) |
| j>zh | en | 400 | 99.5% | 100.0% | 98.5% | 0.6% (1392) |
| c>k | en | 400 | 98.8% | 100.0% | 98.0% | 2.0% (204) |

## What this shows and what it does not

Shows: v2 tells apart every contrast these three groups typically get wrong, when the other sound is
produced the way a native produces it, and the app's note names that sound about 97% of the time.

Does not show: how well it does on real learners. A learner's error is usually in between the two
sounds, not a clean native production of the other one, so these numbers are an upper bound. On real
French learners (OMPAL, `../l2/`) v2 caught 55% of the tone errors the raters marked. A small set
of recordings by Vietnamese, Japanese and English speakers, marked by a teacher, is what would
measure that; it needs the speakers' consent.

## Sources

- Tu, J.-Y. (2023). Analysis of errors in Mandarin disyllabic tones produced by Vietnamese speakers.
  Global Chinese. doi:10.1515/glochi-2023-0017
- Error patterns of Mandarin disyllabic tones by Japanese learners (National Taiwan Normal
  University).
- Ling, W., and Schafer, A. J. Tone pair similarity and the perception of Mandarin tones by Mandarin
  and English listeners (University of Hawaii).
- Cao, W. et al. (2010). Developing a Chinese L2 speech database of Japanese learners with
  narrow-phonetic labels for computer assisted pronunciation training. Interspeech 2010.
- FLEURS (Conneau et al., 2022), CC BY 4.0: native Mandarin speech; only scores derived from it are
  kept here.
