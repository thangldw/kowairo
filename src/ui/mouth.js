// Side view of the mouth (midsagittal section, speaker facing left) for sounds whose tongue or lip
// position is hard to get from words alone. Simplified, but laid out like the standard phonetics
// diagram: lips, upper and lower front teeth, the gum ridge behind the upper teeth, the hard
// palate, the soft palate with the uvula, the back of the throat, and the tongue. The ring marks
// where the sound is made.

// tip, top: [x, y] of the tongue tip and of the highest point of the tongue body.
// lips: 'neutral' | 'spread' | 'round' | 'narrow' (nearly closed) | 'teeth' (lower lip on upper teeth).
// at: where the sound is made. jaw: extra opening in px.
export const MOUTH = {
  dental: { tip: [43, 83], top: [112, 70], lips: 'neutral', at: [44, 82], label: 'Đầu lưỡi ló giữa hai hàm răng, hơi thoát qua khe.' },
  alveolar: { tip: [58, 64], top: [114, 72], lips: 'neutral', at: [58, 62], label: 'Đầu lưỡi chạm lợi ngay sau răng trên.' },
  tap: { tip: [59, 66], top: [114, 74], lips: 'neutral', at: [59, 63], label: 'Đầu lưỡi gõ nhẹ một lần vào lợi trên rồi buông ngay.' },
  retroflex: { tip: [76, 52], top: [124, 78], lips: 'neutral', at: [77, 48], label: 'Đầu lưỡi cong lên, hướng về vòm cứng phía sau lợi.' },
  bunched: { tip: [68, 74], top: [126, 58], lips: 'round', at: [124, 52], label: 'Lưỡi rút về sau và nâng lên, đầu lưỡi không chạm vào đâu; môi hơi tròn.' },
  palatal: { tip: [52, 97], top: [98, 52], lips: 'spread', at: [98, 46], label: 'Đầu lưỡi để sau răng dưới, mặt lưỡi nâng sát vòm cứng.' },
  velar: { tip: [54, 100], top: [148, 62], lips: 'neutral', at: [150, 56], label: 'Gốc lưỡi nâng lên ngạc mềm ở phía sau.' },
  lipsNarrow: { tip: [54, 100], top: [116, 78], lips: 'narrow', at: [24, 81], label: 'Hai môi khép hờ, hơi thổi qua khe môi; răng không chạm môi.' },
  lipTeeth: { tip: [54, 100], top: [116, 78], lips: 'teeth', at: [42, 84], label: 'Răng trên chạm nhẹ môi dưới.' },
  roundFront: { tip: [52, 97], top: [96, 54], lips: 'round', at: [14, 81], label: 'Lưỡi ở vị trí "i", môi chu tròn về phía trước.' },
  roundBack: { tip: [56, 103], top: [146, 64], lips: 'round', at: [14, 81], label: 'Môi chu tròn, gốc lưỡi nâng về sau.' },
  backSpread: { tip: [56, 102], top: [140, 62], lips: 'spread', at: [140, 56], label: 'Lưỡi lùi về sau và nâng cao, môi không tròn.' },
  openFront: { tip: [53, 106], top: [96, 96], lips: 'spread', at: [80, 98], jaw: 14, label: 'Hàm mở rộng, lưỡi hạ thấp và đưa về trước, khoé môi kéo sang ngang.' },
};

// Lip outlines: [upper, lower] as [x of the front edge, y of the meeting line, thickness].
const LIPS = {
  neutral: [[24, 74, 9], [24, 90, 9]],
  spread: [[30, 75, 6], [30, 89, 6]],
  round: [[12, 76, 10], [12, 87, 10]],
  narrow: [[22, 79, 9], [22, 84, 9]],
  teeth: [[24, 74, 9], [38, 86, 9]],
};

function lipPath([x, y, t], upper) {
  // A rounded lip shape that attaches to the face behind it (x + 18).
  const s = upper ? -1 : 1;
  return `M${x + 20} ${y + s * (t + 6)} C${x + 8} ${y + s * (t + 4)}, ${x} ${y + s * t}, ${x} ${y + s * 2} C${x} ${y}, ${x + 4} ${y}, ${x + 10} ${y} L${x + 22} ${y}`;
}

// The mouth at rest: tongue low and flat, lips neutral, jaw closed. The animation moves from here
// to the sound's position and back. It is an interpolation between two drawn poses, to show the
// direction of the movement; it is not traced from articulatory recordings.
const REST = { tip: [54, 100], top: [116, 78], lips: 'neutral' };

// The paths that move, for a pose drawn with jaw opening j.
function moving(m, j) {
  const [tx, ty] = m.tip, [dx, dy] = m.top, lips = LIPS[m.lips], low = (y) => y + j;
  return {
    back: `M186 44 C188 80, 188 120, 186 ${low(160)}`,
    floor: `M44 ${low(100)} C46 ${low(112)}, 56 ${low(120)}, 66 ${low(124)} C96 ${low(138)}, 140 ${low(146)}, 176 ${low(156)}`,
    tongue: `M176 ${low(150)} C186 ${low(118)}, ${dx + 34} ${dy - 2}, ${dx} ${dy} C${dx - 26} ${dy + 1}, ${tx + 18} ${ty - 8}, ${tx} ${ty} C${tx - 3} ${ty + 7}, ${tx + 4} ${ty + 15}, 64 ${low(116)} C90 ${low(130)}, 140 ${low(140)}, 176 ${low(150)} Z`,
    tooth: `M42 ${low(101)} C44 ${low(103)}, 49 ${low(103)}, 50 ${low(100)} L49 ${low(87)} C48 ${low(85)}, 45 ${low(85)}, 44 ${low(87)} Z`,
    upper: lipPath(lips[0], true),
    lower: lipPath([lips[1][0], low(lips[1][1]), lips[1][2]], false),
  };
}

const CLASS = { back: 'm-wall', floor: 'm-wall', tongue: 'm-tongue', tooth: 'm-tooth', upper: 'm-lip', lower: 'm-lip' };

export function mouthSvg(key) {
  const m = MOUTH[key];
  if (!m) return '';
  const j = m.jaw || 0, to = moving(m, j), from = moving(REST, 0);
  // Starts when asked (begin="indefinite"): rest, move to the sound, hold, back to rest, twice.
  const path = (k) => `<path class="${CLASS[k]}" d="${to[k]}">${from[k] === to[k] ? '' : `<animate attributeName="d" begin="indefinite" dur="2.6s" repeatCount="2" keyTimes="0;0.15;0.45;0.85;1" values="${from[k]};${from[k]};${to[k]};${to[k]};${from[k]}" />`}</path>`;
  return `
    <figure class="mouth">
      <svg viewBox="0 0 200 ${172 + j}" role="img" aria-label="Sơ đồ miệng nhìn ngang: ${m.label}">
        <path class="m-wall" d="M40 62 C46 56, 52 56, 58 60 C62 52, 74 46, 96 42 C114 40, 128 42, 138 46 C150 52, 158 62, 162 72 C163 78, 158 80, 156 74" />
        ${path('back')}${path('floor')}${path('tongue')}
        <path class="m-tooth" d="M40 62 C42 60, 48 60, 50 63 L48 81 C47 83, 44 83, 43 81 Z" />
        ${path('tooth')}${path('upper')}${path('lower')}
        <circle class="m-at" cx="${m.at[0]}" cy="${m.at[1]}" r="6"><animate attributeName="opacity" begin="indefinite" dur="2.6s" repeatCount="2" keyTimes="0;0.4;0.5;0.85;1" values="0;0;1;1;0" /></circle>
      </svg>
      <figcaption>${m.label} <button type="button" class="linkish mouth-play">Xem chuyển động</button></figcaption>
    </figure>`;
}

// Plays the movement of the diagram the button belongs to.
export function playMouth(button) {
  button.closest('.mouth')?.querySelectorAll('animate').forEach((a) => a.beginElement());
}
