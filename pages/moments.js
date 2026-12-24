// 순간 포착의 피사체. draw(g, p)는 가운데 (0, 0), 반지름 약 190 안에 그림
// p는 0(너무 이름) → 0.5(절정) → 1(너무 늦음). 외부 파일 없이 선과 도형만 사용

import { clamp } from './dial.js?v=12-24-0951';

const TAU = 2 * Math.PI;
const rgb = (c, alpha = 1) => `rgba(${c.map(Math.round).join()},${alpha.toFixed(3)})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const before = (p) => clamp(p / 0.5, 0, 1);       // 절정까지 0 → 1
const after = (p) => clamp((p - 0.5) / 0.5, 0, 1); // 절정 뒤 0 → 1
const peak = (p) => clamp(1 - Math.abs(p - 0.5) / 0.1, 0, 1); // 절정 근처에서만 0보다 큼

function dot(g, x, y, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, Math.max(r, 0), 0, TAU);
  g.fill();
}

function oval(g, x, y, rx, ry, turn, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, Math.max(rx, 0), Math.max(ry, 0), turn, 0, TAU);
  g.fill();
}

function line(g, width, stroke, ...points) {
  g.lineWidth = width;
  g.strokeStyle = stroke;
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
}

function smoke(g, x, y, t) {
  for (let i = 0; i < 4; i++) dot(g, x + Math.sin(i * 1.7 + t * 3) * 16, y - i * 30 * t, 7 + i * 4, rgb([150, 155, 165], 0.45 * t));
}

function flower(g, p) {
  const [a, b] = [before(p), after(p)];
  const [x, y] = [80 * b * b, 185 - 215 * a + 110 * b * b];
  g.lineWidth = 9;
  g.strokeStyle = rgb(mix([90, 200, 110], [125, 95, 55], b));
  g.beginPath();
  g.moveTo(0, 190);
  g.quadraticCurveTo(-14, y - 20 * b, x, y);
  g.stroke();
  oval(g, 30 * a, 120, 34 * a, 13 * a, -0.5 + b, g.strokeStyle);
  const petals = 9;
  const open = a ** 4;
  const long = 22 + 68 * a * a - 28 * b;
  for (let i = 0; i < petals; i++) {
    const fill = rgb(mix(mix([120, 200, 120], [255, 120, 170], a * a), [130, 85, 60], b));
    if (i < b * petals * 1.1 - 1) {
      oval(g, -110 + i * 28, 184, 20, 7, 0.2 * i, fill);
      continue;
    }
    const turn = -Math.PI / 2 + (i - (petals - 1) / 2) * (TAU / petals) * open + b * 0.9;
    oval(g, x + Math.cos(turn) * long * 0.6, y + Math.sin(turn) * long * 0.6, long * 0.6, 9 + 14 * open, turn, fill);
  }
  dot(g, x, y, 24 * open, rgb(mix([255, 214, 80], [120, 90, 50], b)));
}

function moon(g, p) {
  const r = 145;
  if (peak(p)) dot(g, 0, 0, r + 30 * peak(p), rgb([255, 240, 180], 0.25));
  dot(g, 0, 0, r, 'rgb(34,40,56)');
  const c = Math.cos(clamp(p, 0, 1) * TAU);
  g.save();
  if (p > 0.5) g.scale(-1, 1);
  g.fillStyle = 'rgb(255,240,190)';
  g.beginPath();
  g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  g.ellipse(0, 0, Math.abs(c) * r, r, 0, Math.PI / 2, -Math.PI / 2, c > 0);
  g.fill();
  g.restore();
  if (peak(p)) for (const [x, y, s] of [[-50, -40, 26], [40, 30, 34], [-30, 70, 18], [60, -60, 14]]) dot(g, x, y, s, rgb([214, 192, 130], peak(p)));
}

function firework(g, p) {
  const b = after(p);
  const up = clamp(p / 0.38, 0, 1);
  if (p < 0.4) {
    const y = 190 - 210 * up;
    line(g, 6, 'rgb(255,190,90)', [0, Math.min(190, y + 60)], [0, y]);
    dot(g, 0, y, 9, '#fff');
    return;
  }
  const size = clamp((p - 0.38) / 0.12, 0, 1);
  const colors = [[255, 240, 180], [255, 120, 150], [110, 200, 255]];
  colors.forEach((color, ring) => {
    const n = 10 + ring * 6;
    for (let i = 0; i < n; i++) {
      const turn = (i / n) * TAU + ring * 0.2;
      const r = size * (58 + ring * 52) * (1 + 0.1 * b);
      const [x, y] = [Math.cos(turn) * r, Math.sin(turn) * r - 20 + 150 * b * b];
      if (!b) line(g, 4, rgb(color, 0.6), [x * 0.7, (y + 20) * 0.7 - 20], [x, y]);
      dot(g, x, y, (5 + 5 * peak(p)) * (1 - 0.6 * b), rgb(color, 1 - b * 0.85));
    }
  });
}

function splash(g, p) {
  const floor = 110;
  const fall = clamp(p / 0.4, 0, 1);
  oval(g, 0, floor + 12, 170, 34, 0, 'rgb(20,70,105)');
  if (p < 0.4) {
    const y = -165 + (floor + 150) * fall * fall;
    dot(g, 0, y, 20, 'rgb(120,210,255)');
    g.beginPath();
    g.moveTo(-17, y - 10);
    g.lineTo(0, y - 48);
    g.lineTo(17, y - 10);
    g.fill();
    return;
  }
  const high = p < 0.5 ? (p - 0.4) / 0.1 : clamp(1 - (p - 0.5) / 0.22, 0, 1);
  const wide = 70 + 60 * clamp((p - 0.4) / 0.3, 0, 1);
  const spikes = 7;
  g.fillStyle = 'rgb(120,210,255)';
  g.beginPath();
  g.moveTo(-wide * 0.8, floor + 18);
  for (let i = 0; i < spikes; i++) {
    const x = (i / (spikes - 1)) * 2 - 1;
    g.lineTo(x * wide * 1.25, floor - high * (150 - 45 * Math.abs(x)));
    if (i < spikes - 1) g.lineTo((x + 1 / (spikes - 1)) * wide, floor - high * 55);
  }
  g.lineTo(wide * 0.8, floor + 18);
  g.fill();
  if (high > 0.55) for (let i = 0; i < spikes; i++) {
    const x = (i / (spikes - 1)) * 2 - 1;
    dot(g, x * wide * 1.3, floor - high * (178 - 45 * Math.abs(x)), 9 * high, '#fff');
  }
  if (p > 0.55) {
    g.lineWidth = 5;
    g.strokeStyle = rgb([120, 210, 255], 1 - after(p) * 0.6);
    for (const k of [0.5, 1]) {
      g.beginPath();
      g.ellipse(0, floor + 12, 60 + 125 * after(p) * k, 12 + 26 * after(p) * k, 0, 0, TAU);
      g.stroke();
    }
  }
}

function bubble(g, p) {
  if (p > 0.6) { // 좋음 범위를 넘으면 터짐
    const t = clamp((p - 0.6) / 0.4, 0, 1);
    for (let i = 0; i < 14; i++) {
      const r = 150 + 40 * t;
      dot(g, Math.cos((i / 14) * TAU) * r, Math.sin((i / 14) * TAU) * r + 60 * t * t, 8 * (1 - t) + 2, rgb([170, 225, 255], 1 - 0.7 * t));
    }
    return;
  }
  const r = 18 + 142 * before(p) ** 1.5;
  const wobble = 1 + 0.9 * Math.max(0, p - 0.5); // 절정을 지나면 찌그러짐
  [[120, 220, 255], [255, 150, 210], [255, 230, 140]].forEach((color, i) => {
    g.lineWidth = 5;
    g.strokeStyle = rgb(color);
    g.beginPath();
    g.ellipse(0, 0, (r - i * 7) * wobble, Math.max((r - i * 7) / wobble, 1), 0, 0, TAU);
    g.stroke();
  });
  oval(g, -r * 0.45, -r * 0.45, r * 0.2, r * 0.1, -0.8, '#fff');
}

function match(g, p) {
  const [a, b] = [before(p), after(p)];
  const top = -10 + 90 * b;
  line(g, 13, 'rgb(205,165,110)', [0, 190], [0, top]);
  if (b) line(g, 9, 'rgb(75,65,62)', [0, top], [22 * b, top - 80 * b]);
  dot(g, b ? 22 * b : 0, top - 80 * b, 14, b > 0.3 ? 'rgb(75,65,62)' : 'rgb(230,80,60)');
  const size = b ? clamp(1 - b * 2, 0, 1) : clamp((a - 0.35) / 0.65, 0, 1) ** 1.6;
  if (a > 0.1 && a < 0.5) for (let i = 0; i < 6; i++) dot(g, Math.cos(i * 2.4) * 34 * a * 2, -12 + Math.sin(i * 2.4) * 34 * a * 2, 4, 'rgb(255,220,120)');
  [[1, [255, 130, 50]], [0.68, [255, 205, 80]], [0.36, [255, 250, 220]]].forEach(([k, color]) => {
    const [w, h] = [62 * k * size, 175 * k * size];
    if (h < 2) return;
    g.fillStyle = rgb(color);
    g.beginPath();
    g.moveTo(0, top - h);
    g.bezierCurveTo(w * 0.5, top - h * 0.5, w * 1.5, top + 16, 0, top + 18);
    g.bezierCurveTo(-w * 1.5, top + 16, -w * 0.5, top - h * 0.5, 0, top - h);
    g.fill();
  });
  if (b > 0.3) smoke(g, 22 * b, top - 90 * b, b);
}

function toast(g, p) {
  const [a, b] = [before(p), after(p)];
  const y = 60 - 110 * Math.sin(clamp(p, 0, 1) * Math.PI);
  const face = b ? mix([232, 160, 62], [66, 46, 40], clamp(b * 1.6, 0, 1)) : mix([250, 240, 215], [232, 160, 62], a ** 2);
  g.fillStyle = rgb(mix(face, [90, 50, 25], 0.45));
  g.beginPath();
  g.roundRect(-92, y - 92, 184, 190, [60, 60, 14, 14]);
  g.fill();
  g.fillStyle = rgb(face);
  g.beginPath();
  g.roundRect(-78, y - 78, 156, 164, [48, 48, 8, 8]);
  g.fill();
  if (peak(p)) {
    g.fillStyle = rgb([255, 240, 130], peak(p));
    g.fillRect(-26, y - 24, 52, 46);
  }
  if (b > 0.25) smoke(g, 0, y - 105, b);
  g.fillStyle = 'rgb(120,140,155)';
  g.beginPath();
  g.roundRect(-130, 95, 260, 95, 22);
  g.fill();
}

function eclipse(g, p) {
  const k = peak(p);
  if (k) for (let i = 0; i < 24; i++) {
    const [c, s] = [Math.cos((i / 24) * TAU), Math.sin((i / 24) * TAU)];
    const r = 112 + (i % 2 ? 40 : 72) * k;
    line(g, 6, rgb([255, 236, 190], k), [c * 112, s * 112], [c * r, s * r]);
  }
  dot(g, 0, 0, 112, 'rgb(255,200,70)');
  const x = (clamp(p, 0, 1) - 0.5) * 460;
  dot(g, x, 0, 108, '#000');
  g.lineWidth = 2;
  g.strokeStyle = 'rgb(70,80,100)';
  g.beginPath();
  g.arc(x, 0, 108, 0, TAU);
  g.stroke();
}

// name은 찍어야 하는 순간
export const MOMENTS = [
  { name: '활짝 핀 꽃', draw: flower },
  { name: '보름달', draw: moon },
  { name: '가장 큰 불꽃', draw: firework },
  { name: '물방울 왕관', draw: splash },
  { name: '터지기 직전', draw: bubble },
  { name: '활활 타는 성냥', draw: match },
  { name: '노릇한 토스트', draw: toast },
  { name: '개기일식', draw: eclipse },
];
