// Schematic side view of the mouth (speaker facing left) for sounds whose tongue or lip position
// is hard to get from words alone. A simplified drawing, not an anatomical one: it shows where
// the tongue goes, what the lips do and where the sound is made (the marked point).

// tip, top: [x, y] of the tongue tip and of the highest point of the tongue body.
// lips: 'neutral' | 'spread' | 'round' | 'narrow' (nearly closed) | 'teeth' (lower lip on upper teeth).
// at: where the sound is made. jaw: extra opening in px.
export const MOUTH = {
  dental: { tip: [41, 82], top: [112, 76], lips: 'neutral', at: [43, 81], label: 'Đầu lưỡi ló giữa hai hàm răng, hơi thoát qua khe.' },
  alveolar: { tip: [60, 71], top: [116, 78], lips: 'neutral', at: [60, 69], label: 'Đầu lưỡi chạm lợi ngay sau răng trên.' },
  tap: { tip: [62, 72], top: [116, 78], lips: 'neutral', at: [62, 70], label: 'Đầu lưỡi gõ nhẹ một lần vào lợi trên rồi buông ngay.' },
  retroflex: { tip: [76, 60], top: [124, 80], lips: 'neutral', at: [77, 57], label: 'Đầu lưỡi cong lên, hướng về vòm cứng phía sau lợi.' },
  bunched: { tip: [78, 66], top: [122, 70], lips: 'round', at: [80, 60], label: 'Lưỡi rút về sau và nâng lên, đầu lưỡi không chạm vào đâu; môi hơi tròn.' },
  palatal: { tip: [53, 98], top: [92, 50], lips: 'spread', at: [92, 46], label: 'Đầu lưỡi để sau răng dưới, mặt lưỡi nâng sát vòm cứng.' },
  velar: { tip: [56, 102], top: [140, 60], lips: 'neutral', at: [142, 56], label: 'Gốc lưỡi nâng lên ngạc mềm ở phía sau.' },
  lipsNarrow: { tip: [55, 100], top: [116, 76], lips: 'narrow', at: [30, 81], label: 'Hai môi khép hờ, hơi thổi qua khe môi; răng không chạm môi.' },
  lipTeeth: { tip: [55, 100], top: [116, 76], lips: 'teeth', at: [44, 82], label: 'Răng trên chạm nhẹ môi dưới.' },
  roundFront: { tip: [53, 98], top: [90, 54], lips: 'round', at: [24, 81], label: 'Lưỡi ở vị trí "i", môi chu tròn về phía trước.' },
  roundBack: { tip: [58, 104], top: [138, 62], lips: 'round', at: [24, 81], label: 'Môi chu tròn, gốc lưỡi nâng về sau.' },
  backSpread: { tip: [58, 102], top: [132, 60], lips: 'spread', at: [132, 56], label: 'Lưỡi lùi về sau và nâng cao, môi không tròn.' },
  openFront: { tip: [53, 108], top: [100, 98], lips: 'spread', at: [80, 100], jaw: 12, label: 'Hàm mở rộng, lưỡi hạ thấp và đưa về trước, khoé môi kéo sang ngang.' },
};

export function mouthSvg(key) {
  const m = MOUTH[key];
  if (!m) return '';
  const j = m.jaw || 0, [tx, ty] = [m.tip[0], m.tip[1]], [dx, dy] = m.top;
  const tongue = `M72 ${128 + j} C60 ${116 + j}, ${tx + 4} ${ty + 12}, ${tx} ${ty} C${tx + 16} ${ty - 6}, ${dx - 26} ${dy}, ${dx} ${dy} C${dx + 28} ${dy + 4}, 170 ${104 + j}, 166 ${138 + j} Z`;
  const lip = { neutral: [[28, 72], [28, 92 + j]], spread: [[32, 73], [32, 91 + j]], round: [[21, 75], [21, 88 + j]], narrow: [[27, 77], [27, 86]], teeth: [[28, 72], [41, 86]] }[m.lips];
  return `
    <figure class="mouth">
      <svg viewBox="0 0 200 ${160 + j}" role="img" aria-label="Sơ đồ miệng nhìn ngang: ${m.label}">
        <path class="m-wall" d="M34 66 C40 60, 50 62, 58 66 C70 50, 96 38, 120 40 C140 42, 154 52, 160 78" />
        <path class="m-wall" d="M176 36 V${150 + j}" />
        <path class="m-wall" d="M34 ${98 + j} C40 ${112 + j}, 52 ${126 + j}, 72 ${132 + j} H150" />
        <rect class="m-tooth" x="45" y="66" width="5" height="13" rx="1.5" />
        <rect class="m-tooth" x="45" y="${85 + j}" width="5" height="11" rx="1.5" />
        <path class="m-tongue" d="${tongue}" />
        <ellipse class="m-lip" cx="${lip[0][0]}" cy="${lip[0][1]}" rx="7" ry="5.5" />
        <ellipse class="m-lip" cx="${lip[1][0]}" cy="${lip[1][1]}" rx="7" ry="5.5" />
        <circle class="m-at" cx="${m.at[0]}" cy="${m.at[1]}" r="6" />
      </svg>
      <figcaption>${m.label}</figcaption>
    </figure>`;
}
