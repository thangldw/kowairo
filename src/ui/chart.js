// Draws the target melody and the learner's pitch on a five-line staff (Chao's five levels).

const RANGE_ST = 7.5;
const STAFF = [-4.8, -2.4, 0, 2.4, 4.8];

// model: { target?: Float32Array, edges: [[x0, x1], ...] in 0..1, labels: string[],
//          user?: { st: Float32Array, voiced: Uint8Array },
//          tail?: { from: 0..1, dir: 'rise' | 'fall' } }  sentence-ending zone and its expected direction
export function drawChart(canvas, model) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const css = getComputedStyle(canvas);
  const color = (name) => css.getPropertyValue(name).trim();
  const pad = { l: 12, r: 12, t: 12, b: 34 };
  const X = (f) => pad.l + f * (w - pad.l - pad.r);
  const Y = (st) => pad.t + (1 - (Math.max(-RANGE_ST, Math.min(RANGE_ST, st)) + RANGE_ST) / (2 * RANGE_ST)) * (h - pad.t - pad.b);
  const xi = (i, n) => X((i + 0.5) / n);

  g.lineWidth = 1;
  g.strokeStyle = color('--line');
  for (const st of STAFF) {
    g.beginPath();
    g.moveTo(X(0), Math.round(Y(st)) + 0.5);
    g.lineTo(X(1), Math.round(Y(st)) + 0.5);
    g.stroke();
  }

  g.font = `600 15px ${css.fontFamily}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  model.edges.forEach(([e0, e1], i) => {
    if (i > 0) {
      g.strokeStyle = color('--line-strong');
      g.setLineDash([2, 4]);
      g.beginPath();
      g.moveTo(Math.round(X(e0)) + 0.5, pad.t);
      g.lineTo(Math.round(X(e0)) + 0.5, h - pad.b + 6);
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = color('--muted');
    g.fillText(model.labels[i], X((e0 + e1) / 2), h - 10);
  });

  if (model.tail) {
    const x0 = X(model.tail.from), x1 = X(1);
    g.fillStyle = color('--model-soft');
    g.fillRect(x0, pad.t, x1 - x0, h - pad.t - pad.b);
    if (model.tail.dir) {
      const [a, b] = model.tail.dir === 'rise' ? [-2.4, 4.8] : [2.4, -4.8];
      g.strokeStyle = color('--model');
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(x0 + 10, Y(a));
      g.lineTo(x1 - 10, Y(b));
      g.stroke();
    }
    g.setLineDash([]);
  }

  g.lineJoin = g.lineCap = 'round';
  if (model.target) {
    const n = model.target.length;
    g.strokeStyle = color('--model-soft');
    g.lineWidth = 9;
    g.beginPath();
    for (let i = 0; i < n; i++) (i ? g.lineTo : g.moveTo).call(g, xi(i, n), Y(model.target[i]));
    g.stroke();
    g.strokeStyle = color('--model');
    g.lineWidth = 2;
    g.stroke();
  }

  // A native speaker's own contour for this word, thin and dashed, between the model and the take.
  if (model.native) {
    const { st, voiced } = model.native;
    g.strokeStyle = color('--native');
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    for (let i = 1; i < st.length; i++) {
      if (!(voiced[i - 1] && voiced[i])) continue;
      g.beginPath();
      g.moveTo(xi(i - 1, st.length), Y(st[i - 1]));
      g.lineTo(xi(i, st.length), Y(st[i]));
      g.stroke();
    }
    g.setLineDash([]);
  }

  if (!model.user) return;
  const { st, voiced } = model.user;
  g.strokeStyle = color('--you');
  g.lineWidth = 3;
  // Solid where a pitch was measured, dotted where it was bridged across a consonant.
  for (let i = 1; i < st.length; i++) {
    const solid = voiced[i - 1] && voiced[i];
    g.setLineDash(solid ? [] : [1, 5]);
    g.globalAlpha = solid ? 1 : 0.6;
    g.beginPath();
    g.moveTo(xi(i - 1, st.length), Y(st[i - 1]));
    g.lineTo(xi(i, st.length), Y(st[i]));
    g.stroke();
  }
  g.setLineDash([]);
  g.globalAlpha = 1;
}
