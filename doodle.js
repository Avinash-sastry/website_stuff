/* Hand-drawn desk scene for the home page.

   Works like a flipbook: 12 drawings a second, each one redrawn as SVG paths
   with slightly different, wobbly lines. Every movement is a wave that fits
   a whole number of times into LOOP, so the last drawing leads into the first.
   The lines wobble by a pixel or so and nothing flashes. */
(function () {
  'use strict';

  const figure = document.querySelector('.doodle');
  if (!figure) return;

  const FPS = 12;
  const LOOP = 96; // drawings in one loop (8 seconds)
  const WOBBLE = 1.3; // how unsteady the hand is, in pixels
  const INK = '#f6f1e7';

  const svg = figure.querySelector('svg');
  const button = figure.querySelector('button');

  /* ---- The pen ---------------------------------------------------------- */
  const pool = [];
  let used = 0;
  let boil = 0; // which of four versions of the wobble is showing

  const noise = (a, b) => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return (n - Math.floor(n)) * 2 - 1;
  };

  const nextPath = () => {
    if (!pool[used]) pool[used] = svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
    used += 1;
    return pool[used - 1];
  };

  // A smooth curve through every point
  const curve = (pts, closed) => {
    const at = (i) => (closed ? pts[(i + pts.length) % pts.length] : pts[Math.max(0, Math.min(pts.length - 1, i))]);
    const f = (v) => v.toFixed(1);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i += 1) {
      const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
    }
    return closed ? `${d}Z` : d;
  };

  const shake = (pts, seed, amount) =>
    pts.map(([x, y], i) => [x + noise(seed + i, boil) * amount, y + noise(seed + i + 50, boil + 9) * amount]);

  const put = (d, attributes) => {
    const path = nextPath();
    path.setAttribute('d', d);
    Object.entries(attributes).forEach(([k, v]) => path.setAttribute(k, v));
  };

  /* fill: colour, laid down slightly off the line, as if coloured in a hurry
     width: line width, 0 for none      again: go over the line a second time */
  const draw = (pts, { fill, closed = Boolean(fill), width = 3, colour = INK, opacity = 1, again = false, wobble = WOBBLE } = {}) => {
    const seed = used * 17;
    if (fill) put(curve(shake(pts, seed, wobble * 0.6).map(([x, y]) => [x + 1.5, y + 1.5]), closed), { fill, stroke: 'none', opacity });
    if (width) put(curve(shake(pts, seed, wobble), closed), { fill: 'none', stroke: colour, 'stroke-width': width, opacity });
    if (again) put(curve(shake(pts, seed + 400, wobble * 2), closed), { fill: 'none', stroke: colour, 'stroke-width': 1.2, opacity: 0.55 });
  };

  // Straight edges: extra points along each side give the wobble something to bend
  const edges = (corners, closed = true) => {
    const out = [];
    corners.forEach((p, i) => {
      const q = corners[i + 1] || (closed ? corners[0] : null);
      out.push(p, p);
      if (!q) return;
      const n = Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / 45);
      for (let k = 1; k <= n; k += 1) out.push([p[0] + ((q[0] - p[0]) * k) / (n + 1), p[1] + ((q[1] - p[1]) * k) / (n + 1)]);
    });
    return out;
  };

  const blob = (x, y, rx, ry = rx, n = 8) =>
    Array.from({ length: n }, (_, i) => [x + rx * Math.cos((i / n) * 2 * Math.PI), y + ry * Math.sin((i / n) * 2 * Math.PI)]);

  // Outline of a bent tube: arms and legs
  const limb = (a, b, c, wa, wb, wc) => {
    const normal = (p, q) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(p[1] - q[1]) / l, (q[0] - p[0]) / l];
    };
    const n1 = normal(a, b);
    const n2 = normal(b, c);
    const m = [n1[0] + n2[0], n1[1] + n2[1]];
    const l = Math.hypot(m[0], m[1]) || 1;
    const nb = [m[0] / l, m[1] / l];
    const off = (p, n, w) => [p[0] + n[0] * w, p[1] + n[1] * w];
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    return [
      off(a, n1, wa), off(mid(a, b), n1, (wa + wb) / 2), off(b, nb, wb), off(mid(b, c), n2, (wb + wc) / 2), off(c, n2, wc),
      off(c, n2, -wc), off(mid(b, c), n2, -(wb + wc) / 2), off(b, nb, -wb), off(mid(a, b), n1, -(wa + wb) / 2), off(a, n1, -wa)
    ];
  };

  // Where the elbow goes, given the shoulder and wrist
  const elbow = (s, w, upper, lower) => {
    const dx = w[0] - s[0];
    const dy = w[1] - s[1];
    const d = Math.min(Math.hypot(dx, dy), upper + lower - 1);
    const a = (upper * upper - lower * lower + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, upper * upper - a * a));
    return [s[0] + (dx * a - dy * h) / d, s[1] + (dy * a + dx * h) / d];
  };

  /* ---- The scene -------------------------------------------------------- */
  const scene = (t) => {
    // A wave that completes `times` cycles per loop
    const wave = (times, phase = 0) => Math.sin(2 * Math.PI * (times * t + phase));

    const breath = wave(2);
    const nod = wave(4) * 0.03 + 0.07;

    /* Window, with curtains in the breeze */
    draw(edges([[338, 40], [520, 38], [522, 188], [337, 190]]), { fill: '#1b2752', again: true });
    draw([[474, 62], [460, 66], [452, 78], [455, 93], [467, 101], [482, 98], [482, 98], [471, 91], [466, 80], [468, 69], [474, 62]], { fill: '#f3e3b3', width: 0 });
    draw(edges([[340, 188], [340, 158], [364, 158], [364, 138], [388, 138], [388, 166], [410, 166], [410, 122], [434, 122], [434, 160], [462, 160], [462, 146], [486, 146], [486, 170], [520, 170]], false), { width: 1.8, wobble: 0.8 });
    [[372, 150], [420, 136], [420, 150], [472, 158], [350, 172]].forEach(([x, y]) => draw(blob(x, y, 2.6, 3.2, 5), { fill: '#ffb45e', width: 0, wobble: 0.5 }));
    draw(edges([[430, 39], [429, 189]], false), { width: 2.5 });

    const curtain = (left, right, phase, reach) => {
      const side = (x, amount) => Array.from({ length: 7 }, (_, i) => {
        const k = i / 6;
        return [x + reach * k * k + amount * k * wave(2, phase - k * 0.7), 30 + 178 * k];
      });
      const a = side(left, 18);
      const b = side(right, 22);
      draw([...a, ...b.slice().reverse()], { fill: '#5d4d99' });
      draw(side((left * 2 + right) / 3, 19).slice(0, 6), { width: 1.6 });
      draw(side((left + right * 2) / 3, 21).slice(0, 6), { width: 1.6 });
    };
    curtain(322, 362, 0, -22);
    curtain(504, 536, 0.35, 8);
    draw(edges([[308, 29], [548, 27]], false), { width: 4 });

    /* Floor and chair */
    draw(edges([[36, 463], [545, 462]], false), { width: 2, again: true });
    draw([[96, 398], [90, 350], [84, 300], [88, 268], [100, 268], [104, 310], [108, 350], [112, 398]], { fill: '#8d3f3a' });
    draw(edges([[160, 412], [160, 444]], false), { width: 5 });
    draw(edges([[104, 402], [214, 402], [212, 414], [106, 414]]), { fill: '#8d3f3a' });
    draw([[112, 460], [134, 446], [160, 442], [186, 446], [208, 460]], { width: 4 });

    /* Far leg */
    draw(limb([150, 382], [262, 384], [252, 446], 18, 17, 12), { fill: '#27335e' });
    draw([[240, 444], [266, 442], [290, 454], [288, 462], [242, 462]], { fill: '#d8d2c4' });

    /* Desk */
    draw(edges([[368, 342], [356, 461]], false), { width: 5 });
    draw(edges([[508, 342], [520, 461]], false), { width: 5 });
    draw(edges([[232, 330], [546, 329], [547, 343], [233, 344]]), { fill: '#7a4a35', again: true });

    /* Lamp and its light */
    const lamp = wave(1) * 1.5;
    draw([[396, 226 + lamp], [434, 236 + lamp], [420, 329], [276, 330]], { fill: '#ffb45e', width: 0, opacity: 0.16, wobble: 0.6 });
    draw([[462, 324], [478, 276], [462, 226], [430, 210 + lamp]], { width: 4.5 });
    draw([[438, 329], [446, 321], [464, 318], [482, 321], [488, 329]], { fill: '#f08a2c' });
    draw([[388, 224 + lamp], [402, 204 + lamp], [426, 197 + lamp], [442, 208 + lamp], [440, 238 + lamp], [414, 234 + lamp]], { fill: '#f08a2c' });

    /* Mug, with steam that curls as it rises */
    draw([[424, 300], [436, 299], [438, 314], [424, 318]], { width: 2.5 });
    draw(edges([[396, 293], [425, 292], [422, 328], [400, 328]]), { fill: '#e9e4f3' });
    [0, 0.5].forEach((offset, n) => {
      const age = (t * 2 + offset) % 1;
      const strand = Array.from({ length: 8 }, (_, i) => {
        const k = i / 7;
        return [406 + n * 8 - 34 * k * k + Math.sin(k * 6 + age * 2 * Math.PI) * (2 + 8 * k), 288 - age * 14 - k * 46];
      });
      draw(strand, { width: 2, opacity: +(Math.sin(Math.PI * age) * 0.8).toFixed(2), wobble: 0.7 });
    });

    /* Cat, asleep on the end of the desk */
    const puff = wave(2, 0.2) * 1.6;
    const tail = Array.from({ length: 7 }, (_, i) => {
      const k = i / 6;
      return [538 + 8 * Math.sin(k * 2.4) + 15 * k * wave(2, -k * 0.45), 318 + 72 * k];
    });
    draw(tail, { width: 12 });
    draw(tail, { width: 7.5, colour: '#c9783f' });
    draw([[494, 328], [490, 312], [494, 300], [495, 288], [504, 295], [512, 295], [521, 287], [523, 299], [534, 296 - puff], [548, 304 - puff], [552, 318], [548, 328]], { fill: '#c9783f' });
    draw([[499, 308], [502, 311], [506, 308]], { width: 1.8, wobble: 0.5 });
    draw([[512, 308], [515, 311], [519, 308]], { width: 1.8, wobble: 0.5 });
    draw([[536, 300 - puff], [539, 307 - puff]], { width: 1.8, wobble: 0.5 });
    draw([[542, 303 - puff], [545, 310 - puff]], { width: 1.8, wobble: 0.5 });

    /* Notebook */
    draw([[284, 328], [296, 316], [318, 315], [336, 323], [352, 315], [374, 316], [386, 328]], { fill: '#f4efe2', closed: true, width: 2.5 });

    /* The hand writes across the page, then comes back. Twice per loop. */
    const u = (t * 2) % 1;
    const back = Math.min(1, Math.max(0, (u - 0.8) / 0.2));
    const across = u < 0.8 ? u / 0.8 : 1 - back * back * (3 - 2 * back);
    const lifted = u < 0.8 ? 0 : Math.sin(Math.PI * back) * 7;
    const wrist = [298 + across * 24, 313 + wave(24) * 1.4 * (u < 0.8 ? 1 : 0) - lifted];

    // Moves with the head, which rocks gently on the neck
    const head = (pts) => pts.map(([x, y]) => {
      const dx = x - 198;
      const dy = y - 214;
      return [198 + dx * Math.cos(nod) - dy * Math.sin(nod), 214 + dx * Math.sin(nod) + dy * Math.cos(nod) + breath * 0.8];
    });

    /* Far arm, propping up the chin */
    draw(limb([206, 262 + breath], [286, 322], [262, 238], 15, 15, 11), { fill: '#5a3fa0' });
    draw(head([[250, 240], [246, 224], [250, 212], [264, 208], [274, 216], [274, 230], [266, 242]]), { fill: '#b97f58' });

    /* Body */
    draw([[178, 222], [150, 236 - breath], [126, 268 - breath], [112, 312], [110, 356], [118, 396], [160, 402], [206, 396], [216, 356], [222, 312], [226, 272 + breath], [216, 238]], { fill: '#7354bd', again: true });
    draw([[128, 372], [160, 378], [204, 374]], { width: 1.8 });

    /* Near leg, tapping its foot to the music */
    const tap = Math.max(0, wave(8)) * 7;
    draw(limb([146, 386], [284, 384], [280, 446], 21, 19, 13), { fill: '#33437a', again: true });
    draw([[266, 442], [292, 442], [318, 452 - tap], [320, 461 - tap], [292, 462], [266, 462]], { fill: '#f4efe2' });

    /* Head, seen from the side */
    draw(head([[182, 184], [178, 212], [172, 234], [196, 246], [220, 240], [222, 206]]), { fill: '#b97f58' });
    draw([[168, 232], [184, 244], [204, 246], [222, 238]], { width: 5, colour: '#7354bd' });
    draw([[168, 232], [184, 246], [204, 249], [224, 240]], { width: 2.5 });
    draw(head([[246, 128], [252, 144], [251, 154], [260, 168], [266, 176], [256, 182], [258, 189], [254, 194], [256, 201], [248, 213], [230, 217], [208, 208], [192, 186], [190, 150], [214, 124]]), { fill: '#c98f66' });
    draw(head(blob(243, 167, 3.2, 3.8, 6)), { fill: '#2a1c33', width: 0, wobble: 0.4 });
    draw(head([[230, 163], [238, 160], [249, 163]]), { width: 3, wobble: 0.6 });
    draw(head([[229, 150], [238, 146], [249, 150]]), { width: 2.5, wobble: 0.6 });
    draw(head([[254, 194], [247, 195], [242, 192]]), { width: 2, wobble: 0.6 });

    /* Hair, with loose ends that trail behind the head */
    const sway = (n) => 4 * wave(2, -0.12 * n);
    draw(head([
      [258 + sway(0) * 0.8, 146], [252, 130], [256 + sway(1) * 0.5, 112], [240, 100], [226, 88 + sway(1) * 0.6], [212, 96], [194, 90 + sway(2) * 0.6], [184, 104],
      [162 + sway(2), 108], [166, 126], [150 + sway(3), 142], [160, 158], [152 + sway(4) * 1.4, 184], [168, 190], [172 + sway(5), 208], [186, 200],
      [194, 180], [198, 160], [212, 146], [226, 136], [238, 142], [244, 134]
    ]), { fill: '#33213f', again: true });
    draw(head([[214, 104], [200, 118], [192, 138]]), { width: 1.6 });
    draw(head([[232, 108], [224, 118], [214, 126]]), { width: 1.6 });
    draw(head([[178, 126], [172, 146], [172, 166]]), { width: 1.6 });

    /* Headphones */
    draw(head([[200, 166], [190, 136], [192, 108], [208, 88]]), { width: 9 });
    draw(head([[200, 166], [190, 136], [192, 108], [208, 88]]), { width: 5, colour: '#f08a2c' });
    draw(head(blob(202, 170, 15, 19)), { fill: '#f08a2c', again: true });
    draw(head(blob(203, 171, 6, 9, 6)), { width: 1.8, wobble: 0.7 });

    /* Hood string */
    draw([[212, 248], [216 + wave(2) * 2, 264], [214 + wave(2, -0.15) * 5, 282]], { width: 2.2 });

    /* Near arm and pencil */
    const shoulder = [168, 262 + breath];
    const bend = elbow(shoulder, wrist, 90, 86);
    draw([[wrist[0] - 2, wrist[1] - 34], [wrist[0] + 8, wrist[1] - 12], [wrist[0] + 17, wrist[1] + 10]], { width: 6, wobble: 0.6 });
    draw([[wrist[0] - 2, wrist[1] - 34], [wrist[0] + 8, wrist[1] - 12], [wrist[0] + 15, wrist[1] + 6]], { width: 3, colour: '#ffb45e', wobble: 0.6 });
    draw([[-8, -9], [6, -11], [17, -5], [18, 4], [10, 10], [-6, 9]].map(([x, y]) => [wrist[0] + x, wrist[1] + y]), { fill: '#c98f66' });
    draw(limb(shoulder, bend, [wrist[0] - 5, wrist[1]], 20, 18, 11), { fill: '#8f70d6', again: true });

    /* Music drifting out of the headphones */
    const stream = (k, lane) => [176 - 138 * k, 128 - 74 * k + lane + 15 * k * Math.sin(k * 5 - 4 * Math.PI * t)];
    [-7, 0, 7].forEach((lane) => {
      draw(Array.from({ length: 9 }, (_, i) => stream(0.08 + (i / 8) * 0.92, lane * (0.4 + i / 8))), { width: 1.4, opacity: 0.6, wobble: 0.7 });
    });
    [0, 0.34, 0.67].forEach((offset, n) => {
      const k = (t + offset) % 1;
      const [x, y] = stream(0.1 + k * 0.85, 0);
      const opacity = +Math.min(1, Math.sin(Math.PI * k) * 1.8).toFixed(2);
      draw(blob(x, y, 5.5, 4.2, 6), { fill: INK, width: 0, opacity, wobble: 0.6 });
      draw(n === 1
        ? [[x + 5, y], [x + 6, y - 22], [x + 6, y - 22], [x + 14, y - 14], [x + 12, y - 8]]
        : [[x + 5, y], [x + 6, y - 23]], { width: 2.2, opacity, wobble: 0.6 });
    });
  };

  const show = (drawing) => {
    used = 0;
    boil = Math.floor(drawing / 2) % 4;
    scene((drawing % LOOP) / LOOP);
  };

  /* ---- Playback ---------------------------------------------------------- */
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let drawing = 0;
  let last = null;
  let request = null;

  const tick = (now) => {
    if (last === null) last = now;
    const steps = Math.floor(((now - last) * FPS) / 1000);
    if (steps > 0) {
      drawing = (drawing + Math.min(steps, 3)) % LOOP;
      last = now;
      show(drawing);
    }
    request = requestAnimationFrame(tick);
  };

  const play = (on) => {
    cancelAnimationFrame(request);
    request = on ? requestAnimationFrame(tick) : null;
    last = null;
    button.textContent = on ? 'Pause animation' : 'Play animation';
  };

  button.hidden = false;
  button.addEventListener('click', () => play(request === null));
  reduced.addEventListener('change', () => play(!reduced.matches));
  show(drawing);
  play(!reduced.matches);
})();
