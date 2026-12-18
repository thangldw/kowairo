# Kowairo design

Kowairo shares the sage look of [thangldw.github.io](https://github.com/thangldw/thangldw.github.io/blob/main/DESIGN.md):
a deep sage brand on a warm off-white canvas, white cards with large radii, thin warm borders, very light
shadows, and soft pastel tones for grouped content. The app keeps its own identity: the name, the icons and
Kowa the mascot are unchanged.

All values live as custom properties at the top of `styles.css` (light in `:root`, dark in the
`prefers-color-scheme` block and `:root[data-theme="dark"]`, which must stay identical). Components use the
tokens; the shared card, button, chip and tone recipes are in the "sage look" section at the end of the file.
After any change to `styles.css`, run `npm run sw` so the offline cache picks it up (`npm test` checks this).

## Colors

| Token | Role | Light | Dark |
| --- | --- | --- | --- |
| `--bg` | Canvas | `#faf8f5` | `#121713` |
| `--surface` | Cards, raised panels | `#ffffff` | `#1a211c` |
| `--track` | Segmented track, hover fill | `#f4f2ee` | `#202923` |
| `--ink` / `--muted` | Text / secondary text | `#1f2a23` / `#5a645d` | `#e7ece8` / `#a9b5ad` |
| `--line` / `--line-strong` | Card border / control border | `#e4e0d8` / `#cfc9bd` | `#2c3730` / `#3d4a41` |
| `--model` | Model melody, primary buttons, today banner | `#4d735b` | `#8cc0a0` |
| `--model-strong` | Hover, streak chip | `#3f604b` | `#a6d0b5` |
| `--on-model` | Text on `--model` | `#ffffff` (5.4:1) | `#0f2418` (7.9:1) |
| `--you` | The learner's voice, errors | `#cf2f66` | `#ff7aa8` |
| `--native` | Native recording line | `#6a5acd` | `#a99cff` |
| `--amber` | Stars, "unclear" sounds | `#8f6512` | `#f0b955` |

Pastel tones (`--tone-{rose,mustard,mint,sky}-{bg,line,ink}`) tint grouped content: the quick-fix card is
rose, earned badges mustard, explanations and the learner's chat turns mint. Each ink meets WCAG AA on its fill.
The pitch chart keeps two clearly separate inks, sage for the model and magenta for the learner, so the
comparison does not rest on red against green; the two lines also differ in shape (a soft band and a thin line).

## Shape and depth

Cards use `--radius` (20px; lesson cards 16px), the today banner 24px, buttons and fields `--radius-control`
(14px), chips stay pill-shaped. Cards carry a 1px `--line` border and `--shadow`; hover lifts to
`--shadow-lift`. Reduced motion removes the lift and transitions.

## Type

System sans for UI text, the Mincho/Songti serif stack (`--display`) for words in the target language and
headings. Text size follows the in-app setting (`data-text`), so sizes are in rem.
