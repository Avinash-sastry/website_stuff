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
  const PENCIL = '#4a4560'; // for lines on top of light colours
  const SKIN = '#e9b993';
  const SKIN_FAR = '#d49f79';
  const SHIRT = '#d5dcec';
  const SHIRT_FAR = '#aeb8d0';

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
    draw(limb([150, 382], [262, 384], [252, 446], 18, 17, 12), { fill: '#20232f' });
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

    /* Cassette player, and the earphone cord running to it */
    draw([[258, 324], [286, 327], [326, 311], [352, 312], [369, 322]], { width: 1.8, wobble: 0.6 });
    draw(edges([[367, 295], [392, 294], [392, 328], [368, 328]]), { fill: '#3f6f9f', width: 2.5, wobble: 0.7 });
    draw(edges([[371, 299], [388, 299], [388, 311], [371, 311]]), { fill: '#10231c', width: 0, wobble: 0.3 });
    const digit = {
      2: [[0, 0], [5, 0], [5, 4], [0, 4], [0, 8], [5, 8]],
      5: [[5, 0], [0, 0], [0, 4], [5, 4], [5, 8], [0, 8]],
      6: [[5, 0], [0, 0], [0, 8], [5, 8], [5, 4], [0, 4]]
    };
    [2, t < 0.5 ? 5 : 6].forEach((n, i) => {
      const pts = digit[n].map(([x, y]) => [372.5 + i * 8.5 + x, 301 + y]);
      draw(pts.flatMap((p) => [p, p]), { width: 1.4, colour: '#b3e05c', wobble: 0.15 });
    });
    draw(blob(375, 319, 2.6, 2.6, 6), { width: 1.4, wobble: 0.3 });
    draw(blob(385, 319, 2.6, 2.6, 6), { width: 1.4, wobble: 0.3 });

    /* Notebook */
    draw([[280, 328], [290, 316], [308, 315], [322, 323], [336, 315], [352, 316], [362, 328]], { fill: '#f4efe2', closed: true, width: 2.5 });

    /* The hand writes across the page, then comes back. Twice per loop. */
    const u = (t * 2) % 1;
    const back = Math.min(1, Math.max(0, (u - 0.8) / 0.2));
    const across = u < 0.8 ? u / 0.8 : 1 - back * back * (3 - 2 * back);
    const lifted = u < 0.8 ? 0 : Math.sin(Math.PI * back) * 7;
    const wrist = [294 + across * 22, 313 + wave(24) * 1.4 * (u < 0.8 ? 1 : 0) - lifted];

    // Moves with the head, which rocks gently on the neck
    const head = (pts) => pts.map(([x, y]) => {
      const dx = x - 198;
      const dy = y - 214;
      return [198 + dx * Math.cos(nod) - dy * Math.sin(nod), 214 + dx * Math.sin(nod) + dy * Math.cos(nod) + breath * 0.8];
    });

    /* Far arm, propping up the chin */
    const farShoulder = [206, 264 + breath];
    draw(limb(farShoulder, [284, 322], [262, 238], 12, 12, 9), { fill: SKIN_FAR });
    draw(head([[250, 240], [246, 224], [250, 212], [264, 208], [274, 216], [274, 230], [266, 242]]), { fill: SKIN_FAR });
    draw(limb(farShoulder, [226, 280 + breath], [246, 294], 16, 17, 18), { fill: SHIRT_FAR });

    /* Trousers and shirt */
    draw([[116, 374], [160, 380], [212, 374], [216, 398], [160, 404], [116, 400]], { fill: '#2d3140' });
    draw([[178, 224], [152, 236 - breath], [130, 266 - breath], [116, 310], [112, 350], [116, 380], [160, 386], [208, 380], [217, 350], [222, 312], [226, 272 + breath], [216, 238]], { fill: SHIRT, again: true });
    draw([[214, 256], [216, 300 + breath], [210, 344], [206, 378]], { width: 1.6, colour: PENCIL });
    draw([[126, 352], [138, 360], [156, 362]], { width: 1.6, colour: PENCIL });
    draw([[132, 372], [150, 366], [164, 368]], { width: 1.6, colour: PENCIL });

    /* Near leg, tapping its foot to the music */
    const tap = Math.max(0, wave(8)) * 7;
    draw(limb([146, 386], [284, 384], [280, 446], 21, 19, 13), { fill: '#2d3140', again: true });
    draw([[266, 442], [292, 442], [318, 452 - tap], [320, 461 - tap], [292, 462], [266, 462]], { fill: '#f4efe2' });

    /* Head, seen from the side */
    draw(head([[184, 184], [180, 212], [176, 234], [196, 246], [216, 240], [220, 206]]), { fill: SKIN_FAR });
    draw([[178, 232], [192, 244], [206, 246], [218, 238]], { width: 6, colour: '#3f8fb8' });
    draw([[170, 224], [178, 238], [194, 250], [188, 262], [166, 246], [160, 234]], { fill: SHIRT, colour: PENCIL, width: 2 });
    draw([[204, 250], [204, 250], [219, 238], [226, 246], [218, 264], [218, 264]], { fill: SHIRT, colour: PENCIL, width: 2 });
    draw(head([[246, 128], [252, 144], [252, 156], [258, 168], [263, 177], [255, 182], [257, 189], [253, 194], [254, 201], [245, 213], [228, 215], [208, 206], [192, 186], [190, 150], [214, 124]]), { fill: SKIN });
    const eye = head([[243, 170]])[0];
    draw(blob(eye[0], eye[1], 3.6, 6, 8), { fill: '#2f5f9e', width: 0, wobble: 0.3 });
    draw(blob(eye[0] + 0.6, eye[1] - 1, 1.8, 3.2, 6), { fill: '#1b1c2e', width: 0, wobble: 0.2 });
    draw(head([[231, 171], [238, 164], [249, 160]]), { width: 3, colour: PENCIL, wobble: 0.4 });
    draw(head([[232, 161], [240, 155], [250, 149]]), { width: 2, colour: PENCIL, wobble: 0.4 });
    draw(head([[253, 195], [247, 194], [242, 196]]), { width: 2, colour: PENCIL, wobble: 0.4 });

    /* Short hair, with loose ends that trail behind the head */
    const sway = (n) => 2.4 * wave(2, -0.12 * n);
    const tip = (x, y) => [[x, y], [x, y]];
    draw(head([
      ...tip(260 + sway(0), 151), [258, 130], [248, 110], [231, 96], [209, 90], [187, 95], [169, 110], [159, 133], [157, 158], [161, 180],
      ...tip(164 + sway(3), 204), [175, 194], ...tip(181 + sway(4), 208), [189, 190], [190, 172], [196, 158], [208, 154],
      ...tip(214 + sway(2) * 0.5, 186), [222, 166], [225, 146], ...tip(233 + sway(1) * 0.6, 160), [238, 138], ...tip(247 + sway(0) * 0.8, 157), [250, 138]
    ]), { fill: '#4b2f2a', again: true });
    draw(head([[214, 102], [226, 116], [231, 134]]), { width: 1.4, opacity: 0.7 });
    draw(head([[204, 104], [210, 122], [212, 140]]), { width: 1.4, opacity: 0.7 });
    draw(head([[180, 116], [172, 140], [172, 168]]), { width: 1.4, opacity: 0.7 });

    /* Ear and earphone */
    draw(head(blob(201, 173, 8, 11)), { fill: SKIN, colour: PENCIL, width: 2, wobble: 0.6 });
    const bud = head([[204, 176]])[0];
    draw([bud, [bud[0] + 4, 206], [214 + wave(2) * 2, 238], [220 + wave(2, -0.15) * 2, 276], [236, 306], [258, 324]], { width: 1.8, colour: PENCIL, wobble: 0.6 });
    draw(blob(bud[0], bud[1], 4.6, 4.6, 6), { fill: '#f4efe2', colour: PENCIL, width: 1.6, wobble: 0.4 });

    /* Near arm and pencil */
    const shoulder = [168, 262 + breath];
    const bend = elbow(shoulder, wrist, 90, 86);
    draw([[wrist[0] - 2, wrist[1] - 34], [wrist[0] + 8, wrist[1] - 12], [wrist[0] + 17, wrist[1] + 10]], { width: 6, wobble: 0.6 });
    draw([[wrist[0] - 2, wrist[1] - 34], [wrist[0] + 8, wrist[1] - 12], [wrist[0] + 15, wrist[1] + 6]], { width: 3, colour: '#ffb45e', wobble: 0.6 });
    draw([[-8, -9], [6, -11], [17, -5], [18, 4], [10, 10], [-6, 9]].map(([x, y]) => [wrist[0] + x, wrist[1] + y]), { fill: SKIN });
    const along = (k) => [shoulder[0] + (bend[0] - shoulder[0]) * k, shoulder[1] + (bend[1] - shoulder[1]) * k];
    draw(limb(along(0.45), bend, [wrist[0] - 5, wrist[1]], 14, 13, 9), { fill: SKIN });
    // Short sleeve: no line across the shoulder, so it belongs to the shirt
    const sleeve = limb(shoulder, along(0.35), along(0.68), 15, 19, 21);
    draw(sleeve, { fill: SHIRT, width: 0 });
    draw([sleeve[1], sleeve[2], sleeve[3], sleeve[4], sleeve[4], sleeve[5], sleeve[5], sleeve[6], sleeve[7], sleeve[8]], { colour: PENCIL, width: 2.4 });

    /* Music drifting out of the earphones */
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
