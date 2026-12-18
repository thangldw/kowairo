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
| `--bg` | Canvas | `#faf8f5` | `#121420` |
| `--surface` | Cards, raised panels | `#ffffff` | `#1a1d2b` |
| `--track` | Segmented track, hover fill | `#f4f2ee` | `#222638` |
| `--ink` / `--muted` | Text / secondary text | `#1e2230` / `#5b6070` | `#e8eaf2` / `#aab0c4` |
| `--line` / `--line-strong` | Card border / control border | `#e4e0d8` / `#cfc9bd` | `#2c3145` / `#3d4360` |
| `--model` | Brand: model melody, primary buttons, today banner, progress | `#3f57d1` | `#9aa8f0` |
| `--model-strong` | Hover, streak chip | `#3247b4` | `#b4bff5` |
| `--on-model` | Text on `--model` and `--ok` fills | `#ffffff` (6.0:1) | `#10183d` (7.6:1) |
| `--ok` | Right: match, correct sound, passed test | `#2e7d46` | `#8fd3a5` |
| `--amber` | Unsure: stars, unclear sounds | `#8f6512` | `#f0b955` |
| `--you` | The learner's voice; wrong | `#cf2f66` | `#ff7aa8` |
| `--native` | Native recording line | `#6a5acd` | `#a99cff` |

Pastel tones (`--tone-{rose,mustard,mint,sky}-{bg,line,ink}`) tint grouped content: the quick-fix card is
rose, earned badges mustard, explanations and the learner's chat turns mint. Each ink meets WCAG AA on its fill.
The pitch chart keeps two clearly separate inks, blue for the model and magenta for the learner; they stay
apart under simulated protanopia, deuteranopia and tritanopia, and the two lines also differ in shape
(a soft band and a thin line).

## Shape and depth

Cards use `--radius` (20px; lesson cards 16px), the today banner 24px, buttons and fields `--radius-control`
(14px), chips stay pill-shaped. Cards carry a 1px `--line` border and `--shadow`; hover lifts to
`--shadow-lift`. Reduced motion removes the lift and transitions.

## Type

System sans for UI text, the Mincho/Songti serif stack (`--display`) for words in the target language and
headings. Text size follows the in-app setting (`data-text`), so sizes are in rem.
