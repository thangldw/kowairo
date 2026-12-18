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
| `--model` | Brand: model melody, primary buttons, today banner, progress | `#3f57d1` | `#9aa8f2` |
| `--model-strong` | Hover, streak chip | `#3246b2` | `#b6c0f6` |
| `--on-model` | Text on `--model` and `--ok` fills | `#ffffff` (6.0:1) | `#10153a` (7.8:1) |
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

## Layout

Home leads with the daily session: masthead, Kowa, "Luyện buổi hôm nay" and "Sửa lỗi nhanh". From 1000px the
progress cards (goal, stats, badges, profile, sounds) sit in a sticky side column; below that width they follow
the course, rendered in that order in the DOM so focus order matches what is seen (the home redraws when the
width crosses 1000px). Settings live on their own screen (`#/settings`), opened from the masthead, so the home
stays a list of things to practise. Touch targets (menu, Cài đặt, chips, rating buttons, settings rows) are at
least 44px tall.
