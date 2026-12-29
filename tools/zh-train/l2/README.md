# Mandarin v2 on learner speech, and a higher calibration ceiling

Run 2026-12-28 on Kaggle (notebook `kowairo-zh-l2-eval`, CPU, 3 h 16 min) at kowairo commit
`4be2031`, model `thangldw/wav2vec2-large-chinese-pinyin-tone-phoneme-ctc` revision `5b57f98`, against the
current model (`snu-nia-12/wav2vec2-large-xlsr-53_nia12_phone-pinyin_chinese`, rebuilt locally by
`tools/zh-model/make_zh_model.py`, not redistributed). Both are scored by the app's own
`scoreMandarin` (`score.mjs`), with the app's preprocessing (`infer.py`).

Reproduce: run `../kowairo-zh-l2-eval.ipynb` on Kaggle with the `kowairo-zh-train` notebook output
attached as input (FLEURS log-probabilities). `run.py` does everything; outputs land in
`/kaggle/working/l2` (`ompal-report.md`, `calib/caps-summary.json`, `fleurs-test-v2-natives.json`).

## Decision: keep the ceiling at 0.5 (`../calib-v2.json` unchanged)

`tools/phoneme-calibrate-zh.py` now takes the ceiling as a fourth argument (default 0.5, as before).
Every threshold is the 5th percentile of native per-segment probability on FLEURS dev, clipped to
`[0.05, cap]`:

| cap | segments at the cap | min | held-out FLEURS dev natives below threshold |
|---|---|---|---|
| 0.5 | 69/69 | 0.500 | 1.5% |
| 0.65 | 66/69 | 0.525 | 1.6% |
| 0.8 | 65/69 | 0.525 | 1.9% |
| 0.9 | 61/69 | 0.525 | 2.5% |
| 0.95 | 53/69 | 0.525 | 3.2% |

v2 is confident on native speech: the 5th percentile is above 0.95 for most segments, so any ceiling
still saturates. A higher ceiling cannot change what the app calls wrong: `verdict()` says wrong only
when another phone holds at least `win` = 0.5, which already puts the target below 0.5. It only moves
syllables from ok to unclear. Tones do not depend on the ceiling at all (`toneOk 0.3`, `toneWin 0.5`).

What the extra unclear verdicts buy, initials and finals together:

| cap | FLEURS test natives (646 clips), initials unclear or wrong | finals | OMPAL learner consonant F1 (+unclear) | false alarm | vowel F1 | false alarm |
|---|---|---|---|---|---|---|
| 0.5 | 1.3% | 1.9% | 30.4% | 6.7% | 24.7% | 7.9% |
| 0.65 | 1.5% | 2.1% | 28.2% | 7.7% | 22.4% | 9.2% |
| 0.8 | 2.0% | 2.5% | 24.9% | 9.7% | 19.4% | 11.5% |
| 0.9 | 2.7% | 3.2% | 21.1% | 12.5% | 16.4% | 14.7% |
| 0.95 | 3.6% | 4.1% | 17.6% | 16.2% | 14.2% | 18.2% |

Recall on learner errors rises a little (consonants 78% to 84% at 0.8) while false alarms rise
faster, so F1 falls at every step. 0.5 is the best of the five.

## OMPAL: app verdicts against human raters

[OMPAL](https://github.com/phantomhsieh/OMPAL-corpus) (CC BY 4.0): 46 French L1 learners and 3
natives reading Mandarin, each character marked for tone, consonant and vowel by three raters. 1749
learner and 80 native utterances after dropping two unusable sentences (`ompal-pinyin.tsv`). A
syllable counts as mispronounced when two of three raters say so. Pinyin, neutral tones and sandhi
were checked by hand; 592 of 20,389 syllables with two common readings are left out of the tone
score. 95% intervals come from a bootstrap over speakers.

Verdict wrong only (cap 0.5 for v2; the app's current thresholds for the old model):

| | learner errors | v2 F1 | old F1 | v2 false alarm | old false alarm | raters F1 | raters false alarm |
|---|---|---|---|---|---|---|---|
| tone | 2480/18932 (13.1%) | 47.8% (43.3–51.6) | 45.3% (39.7–50.4) | 11.1% | 18.6% | 55.6% | 4.4% |
| consonant | 342/17556 (1.9%) | 29.9% (24.8–34.2) | 26.4% (20.6–31.2) | 5.0% | 6.9% | 48.2% | 1.0% |
| vowel | 347/19499 (1.8%) | 25.1% (21.6–28.9) | 19.0% (15.6–22.1) | 5.1% | 7.9% | 50.7% | 0.8% |

Natives in OMPAL flagged wrong: tone 3.5% v2 against 9.6% old, consonants 0.2% against 3.4%, vowels
0.6% against 4.3%. "Raters" is each rater scored against the agreement of the other two.

Tone rule, chosen on even-numbered learners and checked on odd-numbered ones (wrong or unclear): v2
keeps the app rule (`toneOk 0.3`): F1 46.7%, false alarm 11.2%. The old model does best with
`toneOk 0.2`: F1 46.1%, false alarm 16.7%.

## What this shows and what it does not

Shows: on real learner speech v2 is more precise than the old model, not more sensitive. Its false
alarms on learners drop by a quarter to 40% (tone 11.1% against 18.6%) and on natives by a factor of
3 to 17, while it catches fewer errors (tone recall 55% against 65%; consonants 62% against 68%;
vowels 55% against 56%). F1 is higher in all three, clearly only for vowels; the intervals overlap
for tone and consonants. That matches the FLEURS result, now on speech the model was not trained on.
The higher ceiling is not worth it.

Does not show: that the app is as good as a teacher. Rater agreement is itself modest (tone F1 56%),
and the model still raises false alarms at 2.5 to 6 times the raters' rate (tone 11.1% against 4.4%); for consonants and vowels
only about one flag in five or six matches a rater majority, because real errors are rare (about 2%).
It is one L1 (French), read speech, 46 speakers; learners with other first languages (Vietnamese,
Japanese, English) may make different errors. OMPAL's consonant and vowel marks are compared with the
app's initial and final verdicts, which is close but not the same unit.

## Credits

OMPAL corpus, CC BY 4.0: Hsieh et al., Interspeech 2025, doi:10.21437/Interspeech.2025-983. Only
pinyin readings derived from its texts are kept here (`ompal-pinyin.tsv`); audio and labels are
fetched from the original repository at run time.
