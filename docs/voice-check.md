# The 30-second reading

`#/reading` (it used to be `#/voice`): the learner reads one short passage in the language they study. The app shows the share of
sounds it heard as intended, the sounds that most give the accent away, how to make each one, and a
drill for it. Code: `src/voice-check.js` (pure), `src/ui/reading-screen.js`, `src/data/passages.js`.

The idea of a short reading that says something about an accent was prompted by BoldVoice's Accent
Oracle. Nothing was taken from it: the passages, wording, scoring and screens were written for
Kowairo. It deliberately does not guess the speaker's first language.

## How a take is scored

1. The recording must pass the same quality gate as every other take, and last at least 8 seconds.
2. The phoneme model runs on pieces of at most 10 seconds, cut in the quietest place of each piece's
   second half. Its memory grows with the square of the length, which matters on a phone.
3. The frames are joined and the whole passage is aligned once, with the scorers the course already uses.
4. Score = sounds heard as intended / all scored sounds. English counts phonemes, Japanese morae,
   Mandarin initials, finals and tones.
5. The list shows five sounds: most often missed first, with a small preference for the ones
   speakers of the learner's first language usually miss (`src/data/l1.js`).

Two allowances: a pause after a Japanese phrase does not make its last mora too long, and a Mandarin
syllable whose final was heard as another sound does not have its tone judged.

A take is refused, not scored, when fewer than 35% of the sounds match (another text, or noise) or
when an unbroken stretch of 10% of the passage has nothing right (skipped words). Both limits were
chosen by hand, not fitted to recordings.

## What the score is not

- Not a standard scale. The thresholds were set so that about 5% of native sounds fall below them,
  so a native reading does not reach 100% either. No native baseline has been measured for these passages.
- Not a measure of stress, pitch accent or intonation. English also shows the rhythm advice (nPVI).
- The passages have not been reviewed by a teacher.
- Not meant for machine voices. The Japanese model hears nothing for seconds at a time in some of the
  voices of macOS (three of the five tried were refused), while four native clips joined into one long take were heard
  in full, whether cut at 6 or 10 seconds.

## The passages

About 25 seconds each, everyday language, written so that every sound Vietnamese speakers are known
to miss occurs. Readings are written by word: English follows `data/en-lexicon.txt` except for seven
words said in their weak or connected form (*last, friends, a, just, and, for, next*); Japanese is kana as
spoken; Mandarin is pinyin with spoken 一 and 不 and neutral tones.
