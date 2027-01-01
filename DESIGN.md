# Kowairo design

Kowairo shares the look of [thangldw.github.io](https://github.com/thangldw/thangldw.github.io/blob/master/DESIGN.md):
a blue brand (`#3f57d1`) on a warm cream canvas, white cards with large radii, thin warm borders, very light
shadows, and soft pastel tones for grouped content. Green, amber and magenta are kept for right / unsure / wrong
signals only, so the brand never reads as a signal. The app keeps its own identity: the name, the icons and
Kowa the mascot are unchanged.

All values live as custom properties at the top of `styles.css` (light in `:root`, dark in the
`prefers-color-scheme` block and `:root[data-theme="dark"]`, which must stay identical). Components use the
tokens; the shared card, button, chip and tone recipes are in the "blue look" section at the end of the file.
After any change to `styles.css`, run `npm run sw` so the offline cache picks it up (`npm test` checks this).

## Colors

| Token | Role | Light | Dark |
| --- | --- | --- | --- |
| `--bg` | Canvas | `#faf8f5` | `#12141c` |
| `--surface` | Cards, raised panels | `#ffffff` | `#1a1d28` |
| `--track` | Segmented track, hover fill | `#f4f2ee` | `#212536` |
| `--ink` / `--muted` | Text / secondary text | `#1d2233` / `#4b5162` | `#e6e8f0` / `#b3b8c8` |
| `--line` / `--line-strong` | Card border / control border | `#e4e0d8` / `#cfc9bd` | `#2c3142` / `#3d4360` |
| `--model` | Brand: model melody, primary buttons, progress | `#3f57d1` | `#9aa8f2` |
| `--field` | Hôm nay field, white text | `#3f57d1` | `#2b3b9b` |
| `--model-strong` | Hover | `#3246b2` | `#b6c0f6` |
| `--on-model` | Text on `--model` and `--ok` fills | `#ffffff` (6.0:1) | `#10153a` (7.8:1) |
| `--ok` | Right: match, correct sound, passed test | `#2e7d46` | `#8fd3a5` |
| `--amber` | Unsure: stars, unclear sounds | `#8f6512` | `#f0b955` |
| `--you` | The learner's voice; wrong | `#cf2f66` | `#ff7aa8` |
| `--native` | Native recording line | `#6a5acd` | `#a99cff` |

Pastel tones (`--tone-{rose,mustard,mint,sky}-{bg,line,ink}`) tint grouped content: earned badges mustard, explanations and the learner's chat turns mint. Each ink meets WCAG AA on its fill.
The pitch chart keeps two clearly separate inks, blue for the model and magenta for the learner; they stay
apart under simulated protanopia, deuteranopia and tritanopia, and the two lines also differ in shape
(a soft band and a thin line).

## Shape and depth

Cards use `--radius` (20px; lesson cards 16px), buttons and fields `--radius-control`
(14px), chips stay pill-shaped. Cards carry a 1px `--line` border and `--shadow`; hover lifts to
`--shadow-lift`. Reduced motion removes the lift and transitions.

## Type

Be Vietnam Pro (`src/fonts/`, 400/600/700, latin and vietnamese subsets) for Vietnamese and English text and all
headings. The Mincho/Songti serif stack (`--display`) is only for Japanese and Chinese words: it has no proper
Vietnamese diacritics. `--head` switches between the two by `lang`. Sizes are in rem and follow `data-text`.

## Layout

Three places in a bottom bar, or a side rail from 1000px: Hôm nay (one blue field, `--field`, with one thing to
do), Giọng của bạn (the voice profile, then progress cards) and Thư viện (everything else). Recording screens
(`.say-screen`) drop the bar: the melody fills the space, one message sits under it, and the record button is in
the middle of the bottom row. Touch targets are at least 44px tall.

Japanese has Lộ trình in place of Hôm nay: the blue field lists the parts of the day with one button, and below it the
units hang on a line that swings like a melody turned on its side. Filled with a tick is done, ringed is the current unit.

## The melody

The one loud element (`src/ui/melody.js`). Each word stands as high as the native voice says it and is as large as
it is loud, over the pitch line; long sentences wrap to rows. Blue is the model, magenta the learner, and a
tinted zone marks the one word to change. Nothing else on the screen competes with it.
