# Practice labs: content and sources

Two labs per language. **Sound**: one written form that is read in several ways. **Beat**: the word's
prosody (stress in English). A learner reads a short rule, hears the words, answers by tapping, and
the words they missed go to speaking practice, where the app records and scores them.

The labs were prompted by two web apps for Vietnamese learners of English, Sound Lab and Stress Lab
(Star Edu). Neither publishes a licence, so nothing was taken from them: no code, text, word lists,
images or audio. The groups, rules, words and Vietnamese glosses here were written for Kowairo.

## English (`src/data/lab/en.js`, `en-pron.js`)

| What | Source |
|---|---|
| Every transcription, stress position and phoneme string | CMU Pronouncing Dictionary (General American), via `tools/lab-pron.py` |
| Letter-to-sound rules and how far they reach | Checked by hand against the dictionary entries of the words listed; rules say "usually" where there are exceptions, and the common exceptions are listed |
| Nouns stress the first syllable, verbs the second: 94% of two-syllable nouns, 69% of verbs | Kelly & Bock (1988), *Stress in time*, J. Exp. Psychol. HPP 14, as reported in PMC4666842 |
| Weak vowels get their own advice ("only /ə/", "short but keeps its vowel") | Vietnamese learners mark stress with pitch, while longer duration and vowel reduction are often missing: Nguyen & Ingram (2005), Nguyen, Ingram & Pensalfini (2008), as reported in PMC5503100 |

`python3 tools/lab-pron.py --check` fails when a word is missing from the dictionary, when its marked
letters are not read as the group says, when the stress differs, or when `en-pron.js` is out of date.
The accent is General American throughout, the same as the rest of the English course; a British
voice reads some of these words differently (*water*, *watch*).

Not checked by a native speaker or a teacher: the articulation hints in Vietnamese and the glosses.
