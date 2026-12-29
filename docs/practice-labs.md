# Practice labs: content and sources

Two labs per language. **Sound**: one written form that is read in several ways. **Beat**: the word's
prosody (stress in English, pitch accent in Japanese, spoken tones in Mandarin). A learner reads a short rule, hears the words, answers by tapping, and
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

## Japanese (`src/data/lab/ja.js`)

Japanese has no stress, and its kana are nearly regular, so the two labs ask different questions: which
sound a kana or a kanji takes in this word, and after which mora the pitch drops. Tokyo accent.

| What | Source |
|---|---|
| Accents and kanji readings | kanjium accent list (CC BY-SA 4.0), via `tools/lab-check.py`; アメリカ and ガラス, which it spells differently, against UniDic |
| ん before each kind of consonant; devoiced i and u; rendaku and Lyman's law | Vance (2008), *The Sounds of Japanese*; Labrune (2012), *The Phonology of Japanese* |
| えい and おう as long vowels, は へ を as particles | 現代仮名遣い (Cabinet notice, 1986) |
| Which special morae are hard for Vietnamese learners | A VNU study of 533 learners: geminates are perceived best, then short vowels, then long vowels |
| Loanwords drop after the third mora from the end; four light morae tend to be flat | Kubozono's work on loanword accent, as summarised by Labrune (2012) |
| Compounds: a second part of three or more morae keeps its own drop or takes one on its first mora; short second parts put it before themselves | NINJAL (Giriko 2011); NHK accent dictionary, appendix |
| ます, ました, ません, ましょう | NHK accent dictionary, appendix; checked by rule, since dictionaries list verbs in the plain form |

## Mandarin (`src/data/lab/zh.js`)

Mandarin's counterpart of "one letter, several sounds" is pinyin itself (i, u, e, a, o and the vowels that
iu, ui, un leave out) and characters with two readings. The counterpart of word stress is the tones as
spoken: third-tone sandhi, 不, 一 and the neutral tone. Putonghua.

| What | Source |
|---|---|
| Pinyin of every word | pypinyin's phrase dictionary, via `tools/lab-check.py`, which also applies the sandhi rules to it |
| Values of the pinyin letters | Lin (2007), *The Sounds of Chinese*; Duanmu (2007), *The Phonology of Standard Chinese* |
| Learners drop the vowel that iu, ui, un do not spell | Bassetti (2006), on learners of Mandarin |
| Ordinal 一 keeps its first tone; 电子 and 男子 keep a full 子 | Standard dictionary readings. pypinyin writes a neutral zi for these two, so they are listed as exceptions by the tool |

`python3 tools/lab-check.py accents.txt` prints what disagrees and what the dictionaries do not hold.

## Not checked

No native speaker or teacher has reviewed the articulation hints in Vietnamese, the glosses, or the choice
of words. Vance, Labrune, Lin and Duanmu are cited for the standard rules; their text was not consulted
while writing.
