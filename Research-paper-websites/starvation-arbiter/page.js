(function () {
  'use strict';

  const { QuadArbiter, recommend, jain, random, LIMIT } = window.Quad;
  const $ = (id) => document.getElementById(id);
  const css = getComputedStyle(document.documentElement);
  // For canvases, which need the present value. Everything else uses var() and follows the theme by itself.
  const color = (name) => css.getPropertyValue(`--${name}`).trim();
  const SIGN = css.getPropertyValue('--sign');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const fmt = (x) => x.toLocaleString('en-US');

  // Highest priority first. The weights are examples chosen for this page.
  const MASTERS = [
    { name: 'CPU', weight: 4, key: 'cpu', fill: 'var(--cpu)' },
    { name: 'DSP', weight: 3, key: 'dsp', fill: 'var(--dsp)' },
    { name: 'DMA', weight: 2, key: 'dma', fill: 'var(--dma)' },
    { name: 'I/O', weight: 1, key: 'io', fill: 'var(--io)' }
  ];
  const WEIGHTS = MASTERS.map((m) => m.weight);
  const MODES = {
    fp: { name: 'Fixed priority', short: 'FP' },
    rr: { name: 'Round robin', short: 'RR' },
    wrr: { name: 'Weighted round robin', short: 'WRR' },
    lottery: { name: 'Lottery', short: 'Lottery' }
  };

  /* A canvas sized for the screen's pixels. */
  const paint = (canvas) => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const c = canvas.getContext('2d');
    c.scale(ratio, ratio);
    return { c, w, h };
  };

  /* Calls fn(value, start, end) for each run of equal values. */
  const runs = (list, fn) => {
    for (let k = 0; k < list.length;) {
      let e = k + 1;
      while (e < list.length && list[e] === list[k]) e += 1;
      fn(list[k], k, e);
      k = e;
    }
  };

  /* The mode ribbon. The label says which mode it is, the shade only helps. */
  const SHADE = { fp: 'page', rr: 'tint', wrr: 'rule', lottery: 'yellow' };
  const ribbon = (c, modes, x0, step, y, h) => {
    c.font = `600 14px ${SIGN}`;
    c.textBaseline = 'middle';
    runs(modes, (mode, a, b) => {
      const w = (b - a) * step - 1.5;
      c.fillStyle = color(SHADE[mode]);
      c.fillRect(x0 + a * step, y, w, h);
      c.strokeStyle = color('ink');
      c.lineWidth = 1;
      if (w > 4) c.strokeRect(x0 + a * step + 0.5, y + 0.5, w - 1, h - 1);
      if (c.measureText(MODES[mode].short).width + 8 < w) {
        c.fillStyle = color(mode === 'lottery' ? 'navy' : 'ink');
        c.fillText(MODES[mode].short, x0 + a * step + 5, y + h / 2 + 1);
      }
    });
  };

  /* A chip on legs. The origin is the ground between its feet. */
  const chip = (m, i, mood = 'glad') => `
    <g class="chip" data-chip="${i}" data-mood="${mood}">
      <g stroke="var(--outline)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
        <path d="M-20 -24V-3H-28M20 -24V-3H28" fill="none" stroke-width="7"/>
        <path d="M-44 -80h-10M-44 -62h-10M44 -80h10M44 -62h10" fill="none" stroke-width="6"/>
        <rect x="-44" y="-106" width="88" height="82" rx="9" fill="${m.fill}"/>
        <path d="M-10 -106a10 9 0 0 0 20 0" fill="var(--outline)" stroke="none"/>
      </g>
      <g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round">
        <g class="mood glad"><path d="M-16 -78v1M16 -78v1" stroke-width="9"/><path d="M-10 -64q10 9 20 0"/></g>
        <g class="mood bored"><path d="M-16 -78v1M16 -78v1" stroke-width="9"/><path d="M-9 -61h18"/></g>
        <g class="mood worried"><path d="M-16 -76v1M16 -76v1" stroke-width="9"/><path d="M-24 -86l12 -5M24 -86l-12 -5" stroke-width="3"/><path d="M-9 -58q9 -9 18 0"/></g>
        <g class="mood starved"><path d="M-22 -77h12M10 -77h12"/><path d="M-12 -60q4 -5 8 0t8 0t8 0"/></g>
        <g class="mood asleep"><path d="M-22 -78q6 5 12 0M10 -78q6 5 12 0"/><path d="M-3 -62h6"/></g>
      </g>
      <g class="mood starved" fill="none" stroke="var(--outline)" stroke-width="1.6">
        <path d="M-54 -62L-78 0M-54 -62L-62 0M-54 -62L-44 0M-72 -16q6 4 12 0q6 5 12 0M-66 -32q4 3 8 0q4 4 7 0"/>
      </g>
      <text y="-34" text-anchor="middle" fill="#fff" font-size="18" font-weight="700">${m.name}</text>
    </g>`;

  /* ------------------------------------------------------------------ Hero */
  const hero = (function () {
    const LAYOUT = {
      wide: { box: '0 0 1240 400', slots: [90, 215, 340, 465], queueY: 352, bus: [0, 0] },
      tall: { box: '0 0 586 584', slots: [72, 219, 366, 513], queueY: 554, bus: [-640, -65] }
    };
    const STARVING = 60;
    const scene = $('scene');
    const readout = $('hero-readout');
    const canvas = $('hero-trace');
    const play = $('hero-play');
    const policies = [...$('hero-policy').querySelectorAll('button')];
    const traffics = [...$('hero-traffic').querySelectorAll('button')];
    const small = matchMedia('(max-width: 44rem)');
    const arb = new QuadArbiter({ weights: WEIGHTS, seed: 4 });
    const history = [];
    let longest = { who: -1, cycles: 0 };
    let since = 0; // when the visitor last changed something
    let rider = { who: -1, beat: 0, of: 0 };
    let timer = null;
    let layout;

    const tick = () => {
      const mode = arb.mode;
      arb.step();
      const on = arb.rider;
      rider = on < 0 ? { who: -1 } : { who: on, beat: arb.size[on] - arb.left[on], of: arb.size[on] };
      // Only the part of a wait that fell after the last change counts.
      arb.wait.forEach((all, i) => {
        const w = Math.min(all, arb.time - since);
        if (w > longest.cycles) longest = { who: i, cycles: w };
      });
      history.push({ mode, state: MASTERS.map((_, i) => (i === on ? 3 : arb.left[i] > 0 ? (arb.wait[i] > LIMIT ? 2 : 1) : 0)) });
      if (history.length > 400) history.shift();
    };

    const build = () => {
      layout = LAYOUT[small.matches ? 'tall' : 'wide'];
      const wide = !small.matches;
      const dots = Array.from({ length: 8 }, (_, k) =>
        `<circle data-beat cx="${692 + k * 34}" cy="291" r="7" fill="var(--dot)" stroke="var(--navy)" stroke-width="3"/>`).join('');
      const pane = (x, w) => `<rect x="${x}" y="156" width="${w}" height="92" rx="8" fill="var(--glass)" stroke="var(--navy)" stroke-width="4"/>`;
      scene.innerHTML = `
        <svg viewBox="${layout.box}" role="img" aria-label="Four chips with faces, named CPU, DSP, DMA and I/O, wait at a bus stop.${wide ? ' Its sign says Potheri in Tamil and shows the present mode.' : ''} One chip rides the bus at a time.">
          ${wide ? `<rect x="-2000" y="352" width="5240" height="60" fill="var(--road)"/>` : `<rect x="-20" y="554" width="640" height="40" fill="var(--road)"/><path d="M-20 287H620" stroke="var(--outline)" stroke-width="6"/>`}
          ${wide ? `<g class="night" fill="#eef1fb"><circle cx="118" cy="62" r="2.5"/><circle cx="262" cy="24" r="2"/><circle cx="398" cy="84" r="2.5"/><circle cx="455" cy="18" r="2"/><circle cx="700" cy="38" r="2"/><circle cx="842" cy="58" r="2.5"/><circle cx="975" cy="20" r="2"/>
            <path d="M1140 14a30 30 0 1 0 32 40a25 25 0 0 1 -32 -40Z" fill="var(--yellow)"/></g>` : ''}
          ${wide ? `<g><path d="M562 352V100" stroke="var(--outline)" stroke-width="8"/>
            <rect x="498" y="40" width="128" height="92" rx="10" fill="var(--post)"/>
            <text x="562" y="76" text-anchor="middle" fill="var(--post-name)" font-size="17" font-weight="700" lang="ta" style="font-family:'Anek Tamil',sans-serif">பொத்தேரி</text>
            <text x="562" y="112" text-anchor="middle" fill="var(--post-mode)" font-size="28" font-weight="750" data-sign></text></g>` : ''}
          <g transform="translate(${layout.bus})">
            <rect x="684" y="150" width="140" height="150" fill="var(--inside)"/>
          </g>
          ${MASTERS.map((m, i) => chip(m, i)).join('')}
          <g transform="translate(${layout.bus})">
            <path fill-rule="evenodd" fill="var(--bus)" stroke="var(--navy)" stroke-width="5" stroke-linejoin="round"
              d="M672 88H1170q22 0 27 24l13 118v96q0 10 -10 10H662q-10 0 -10 -10V108q0 -20 20 -20ZM692 152q-8 0 -8 8v104q0 8 8 8h124q8 0 8 -8V160q0 -8 -8 -8Z"/>
            <rect x="684" y="100" width="380" height="42" rx="6" fill="var(--navy)"/>
            <text x="700" y="129" fill="var(--yellow)" font-size="25" font-weight="650" data-board></text>
            ${pane(842, 92)}${pane(950, 92)}
            <path d="M1062 156h104q10 0 12 10l10 82h-126Z" fill="var(--glass)" stroke="var(--navy)" stroke-width="4" stroke-linejoin="round"/>
            ${dots}
            <g fill="var(--wheel)"><circle cx="770" cy="338" r="27"/><circle cx="1090" cy="338" r="27"/></g>
            <g fill="#fff"><circle cx="770" cy="338" r="10"/><circle cx="1090" cy="338" r="10"/></g>
          </g>
          ${MASTERS.map((m, i) => `<g data-label="${i}" text-anchor="middle" fill="var(--sun-ink)">
            <text class="count" x="${layout.slots[i]}" y="${layout.queueY - 146}" font-size="42" font-weight="750"></text>
            <text x="${layout.slots[i]}" y="${layout.queueY - 122}" font-size="19" font-weight="600" data-state></text></g>`).join('')}
        </svg>`;
    };

    const draw = () => {
      const on = rider.who;
      MASTERS.forEach((m, i) => {
        const el = scene.querySelector(`[data-chip="${i}"]`);
        const label = scene.querySelector(`[data-label="${i}"]`);
        const aboard = i === on;
        const [x, y] = aboard ? [754 + layout.bus[0], 296 + layout.bus[1]] : [layout.slots[i], layout.queueY];
        el.style.transform = `translate(${x}px, ${y}px)`;
        const w = arb.wait[i];
        const asking = arb.left[i] > 0;
        let mood = 'glad';
        let state = '';
        if (!aboard) {
          if (!asking) { mood = 'asleep'; state = 'idle'; }
          else if (w > STARVING) { mood = 'starved'; state = 'starving'; }
          else if (w > LIMIT) { mood = 'worried'; state = 'too long'; }
          else { mood = w > 6 ? 'bored' : 'glad'; state = 'waiting'; }
        }
        el.dataset.mood = mood;
        label.firstElementChild.textContent = aboard || !asking ? '' : fmt(w);
        label.querySelector('[data-state]').textContent = state;
      });
      const mode = MODES[arb.mode];
      const sign = scene.querySelector('[data-sign]');
      if (sign) { sign.textContent = mode.short; sign.setAttribute('font-size', mode.short.length > 3 ? 24 : 32); }
      scene.querySelector('[data-board]').textContent = on < 0 ? 'Waiting for riders' : `${MASTERS[on].name}, ${rider.beat} of ${rider.of}`;
      scene.querySelectorAll('[data-beat]').forEach((dot, k) => {
        dot.setAttribute('fill', on >= 0 && k < rider.beat ? MASTERS[on].fill : 'var(--dot)');
        dot.setAttribute('opacity', on >= 0 && k >= rider.of ? 0.25 : 1);
      });
      const who = arb.policy === 'adaptive' ? 'The controller recommends' : 'Set by hand to';
      readout.textContent = `${who} ${mode.name.toLowerCase()}. ${longest.who < 0 ? '' : `Longest wait so far: ${MASTERS[longest.who].name}, ${fmt(longest.cycles)} cycles.`}`;
      trace();
    };

    const trace = () => {
      const { c, w, h } = paint(canvas);
      const x0 = 52;
      const step = w < 600 ? 3 : 5;
      const shown = history.slice(-Math.floor((w - x0) / step));
      const top = 30;
      const row = (h - top) / 4;
      ribbon(c, shown.map((s) => s.mode), x0, step, 0, 22);
      c.font = `600 16px ${SIGN}`;
      c.fillStyle = color('ink');
      c.fillText('Mode', 0, 12);
      MASTERS.forEach((m, i) => {
        const y = top + row * (i + 0.5);
        c.fillStyle = color('ink');
        c.fillText(m.name, 0, y + 1);
        c.fillStyle = color(m.key);
        runs(shown.map((s) => s.state[i]), (s, a, b) => {
          const t = [0, 2, 6, row * 0.7][s];
          if (t) c.fillRect(x0 + a * step, y - t / 2, (b - a) * step - (s === 3 ? 1 : 0), t);
        });
      });
    };

    const run = (on) => {
      clearInterval(timer);
      timer = on ? setInterval(() => { tick(); draw(); }, 190) : null;
      play.textContent = on ? 'Pause' : 'Play';
    };

    const changed = () => {
      longest = { who: -1, cycles: 0 };
      since = arb.time;
      if (arb.policy !== 'adaptive') arb.mode = arb.policy;
      policies.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.policy === arb.policy)));
      traffics.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.traffic === arb.traffic)));
      draw();
    };

    let wanted = !calm.matches;
    policies.forEach((b) => b.addEventListener('click', () => { arb.policy = b.dataset.policy; changed(); }));
    traffics.forEach((b) => b.addEventListener('click', () => { arb.traffic = b.dataset.traffic; changed(); }));
    play.addEventListener('click', () => { run(!timer); wanted = !!timer; });
    $('hero-step').addEventListener('click', () => { run(false); wanted = false; tick(); draw(); });
    $('hero-skip').addEventListener('click', () => { for (let k = 0; k < 200; k += 1) tick(); draw(); });
    small.addEventListener('change', () => { build(); draw(); });
    window.addEventListener('resize', trace);

    // Rest while the scene is off screen or the tab is hidden.
    let visible = true;
    const settle = () => {
      const on = wanted && visible && !document.hidden;
      if (on !== !!timer) { run(on); if (!on && wanted) play.textContent = 'Pause'; }
    };
    new IntersectionObserver((e) => { visible = e[0].isIntersecting; settle(); }).observe($('stop'));
    document.addEventListener('visibilitychange', settle);

    build();
    for (let k = 0; k < 280; k += 1) tick();
    draw();
    run(wanted);
    return { redraw: trace };
  })();

  /* -------------------------------------------------------------- Policies */
  const drawStrips = (function () {
    const LIST = [
      ['fp', 'Fixed priority', 'The fastest answer for the most urgent master. The others can starve.'],
      ['rr', 'Round robin', 'Everyone in turn. Nobody starves, and nobody is urgent.'],
      ['wrr', 'Weighted round robin', 'Everyone in turn, with more rides for heavier masters. The weights need tuning.'],
      ['lottery', 'Lottery', 'A random draw, with more tickets for heavier masters. The wait is hard to predict.'],
      ['adaptive', 'Adaptive', 'Picks one of the four as the traffic changes.']
    ];
    const cache = {};
    const measure = (policy, traffic) => {
      const key = policy + traffic;
      if (cache[key]) return cache[key];
      const arb = new QuadArbiter({ weights: WEIGHTS, policy, traffic, seed: 3 });
      const longest = [0, 0, 0, 0];
      const owners = [];
      const modes = [];
      let rides = 0;
      for (let t = 0; t < 20000; t += 1) {
        const mode = arb.mode;
        arb.step();
        if (arb.granted) rides += 1;
        if (t < 440) {
          // Two rides in a row by one master get different numbers, so a gap shows between them.
          owners.push(arb.rider < 0 ? -1 : arb.rider + 4 * (rides % 2));
          modes.push(mode);
        }
        arb.wait.forEach((w, i) => { longest[i] = Math.max(longest[i], w); });
      }
      const total = arb.grants.reduce((a, b) => a + b, 0);
      cache[key] = { owners, modes, longest, share: arb.grants.map((x) => Math.round((100 * x) / total)) };
      return cache[key];
    };

    $('master-key').innerHTML = MASTERS.map((m) => `<li><i style="background:${m.fill}"></i>${m.name}, weight ${m.weight}</li>`).join('');
    $('strips').innerHTML = LIST.map(([id, name, text]) => `
      <div class="strip"><div><h3>${name}</h3><p>${text}</p></div>
        <div class="lane"><canvas data-strip="${id}" class="${id}" role="img"></canvas><dl data-facts="${id}"></dl></div>
        <p class="longest" data-longest="${id}"></p></div>`).join('');

    let traffic = 'changing';
    const draw = () => {
      LIST.forEach(([id, name]) => {
        const r = measure(id, traffic);
        const canvas = document.querySelector(`[data-strip="${id}"]`);
        const { c, w, h } = paint(canvas);
        const show = w < 600 ? 220 : 440;
        const step = w / show;
        const top = id === 'adaptive' ? 28 : 0;
        if (top) ribbon(c, r.modes.slice(0, show), 0, step, 0, 22);
        c.fillStyle = color('tint');
        c.fillRect(0, top, w, h - top);
        runs(r.owners.slice(0, show), (o, a, b) => {
          if (o < 0) return;
          c.fillStyle = color(MASTERS[o % 4].key);
          c.fillRect(a * step, top, Math.max(1, (b - a) * step - 1.5), h - top);
        });
        canvas.setAttribute('aria-label', `${name}: who held the bus over ${show} cycles. Shares are listed next.`);
        const never = r.share.map((s, i) => (r.longest[i] >= 19000 ? MASTERS[i].name : '')).filter(Boolean);
        const worst = Math.max(...r.longest);
        document.querySelector(`[data-facts="${id}"]`).innerHTML =
          MASTERS.map((m, i) => `<div><dt>${m.name}</dt><dd>${r.share[i]}%</dd></div>`).join('');
        document.querySelector(`[data-longest="${id}"]`).innerHTML = never.length
          ? `<strong>Never</strong> ${never.join(', ').replace(/, ([^,]*)$/, ' and $1')} get no ride`
          : `<strong>${fmt(worst)}</strong> cycles, longest wait`;
      });
      $('strip-note').textContent = `${traffic === 'rush'
        ? 'Everyone asks all the time. Fixed priority serves only the CPU. The adaptive arbiter sees four masters asking and stays with weighted round robin.'
        : 'Traffic swings between quiet and rush hour. The adaptive arbiter rests in fixed priority, moves to weighted round robin when everyone asks, and draws lots when someone has waited too long. In its top bar, yellow is the lottery.'} Shares are of rides, over 20,000 simulated cycles on this page, and are not results from the paper.`;
    };
    $('strip-traffic').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      traffic = b.dataset.traffic;
      $('strip-traffic').querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      draw();
    });
    return draw;
  })();

  /* -------------------------------------------------------------- The rule */
  (function () {
    const asking = [true, true, false, false];
    const slider = $('rule-wait');
    const draw = random(7);
    const PARTS = [['fp', 20], ['rr', 66], ['wrr', 112], ['lottery', 158]];
    let picks = {};

    // The CPU rode last and has had one ride of its four, as the text says.
    const choose = () => {
      const waiting = MASTERS.map((_, i) => i).filter((i) => asking[i]);
      const arb = new QuadArbiter({ weights: WEIGHTS });
      arb.turns = 1;
      arb.draw = draw;
      picks = {};
      PARTS.forEach(([mode]) => { arb.mode = mode; picks[mode] = waiting.length ? arb.choose(waiting) : -1; });
    };

    const machine = (mode, active, wait) => {
      const who = picks[mode];
      const wire = (on) => `fill="none" stroke="var(--${on ? 'ink' : 'rule'})" stroke-width="${on ? 5 : 2.5}" stroke-linejoin="round"`;
      const wires = (on) => PARTS.filter(([m]) => (m === mode) === on).map(([, y]) =>
        `<path d="M88 107H106V${y + 18}H124" ${wire(on)}/><path d="M308 ${y + 18}H328V107H346" ${wire(on)}/>`).join('');
      const name = (m) => (m === 'wrr' ? 'Weighted RR' : MODES[m].name);
      const label = (x, y, text, more = '') => `<text x="${x}" y="${y}" ${more}>${text}</text>`;
      $('machine').innerHTML = `<svg viewBox="2 14 516 246" role="img" aria-label="Inside the arbiter. Requests go to all four policies at once. ${who < 0 ? 'Nobody is asking, so nobody gets the bus.' : `The controller recommends ${MODES[mode].name.toLowerCase()}, so the bus goes to ${MASTERS[who].name}.`}">
        ${wires(false)}${wires(true)}
        <path d="M46 160V232H124" ${wire(false)}/><path d="M308 232H377V160" ${wire(true)}/><path d="M408 107H436" ${wire(true)}/>
        <rect x="4" y="54" width="84" height="106" rx="8" fill="var(--panel)" stroke="var(--ink)" stroke-width="2"/>
        ${label(46, 76, 'Requests', 'text-anchor="middle"')}
        ${MASTERS.map((m, i) => `<rect x="${18 + (i % 2) * 30}" y="${86 + Math.floor(i / 2) * 32}" width="26" height="26" rx="4" fill="${asking[i] ? m.fill : 'var(--rule)'}"/>`).join('')}
        ${PARTS.map(([m, y]) => `<rect x="124" y="${y}" width="184" height="37" rx="8" fill="var(--${m === mode ? 'yellow' : 'panel'})" stroke="var(--ink)" stroke-width="2"/>
          <g fill="var(--${m === mode ? 'navy' : 'ink'})">${label(135, y + 24, name(m))}</g>
          ${picks[m] < 0 ? '' : `<rect x="250" y="${y + 6}" width="50" height="25" rx="4" fill="${MASTERS[picks[m]].fill}"/><text x="275" y="${y + 24}" text-anchor="middle" fill="#fff">${MASTERS[picks[m]].name}</text>`}`).join('')}
        <path d="M346 54L408 76V138L346 160Z" fill="var(--panel)" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
        ${label(377, 112, 'Selector', 'text-anchor="middle" font-size="15"')}
        <rect x="124" y="208" width="184" height="50" rx="8" fill="var(--panel)" stroke="var(--ink)" stroke-width="2"/>
        ${label(135, 229, 'Traffic controller')}${label(135, 248, `${active} asking, waited ${wait}`, 'font-weight="450"')}
        ${label(388, 226, 'Recommends', 'font-weight="450"')}${label(388, 246, name(mode))}
        <rect x="436" y="74" width="80" height="66" rx="8" fill="${who < 0 ? 'var(--rule)' : MASTERS[who].fill}" stroke="var(--ink)" stroke-width="2"/>
        <g fill="${who < 0 ? 'var(--ink)' : '#fff'}" text-anchor="middle">${label(476, 101, 'Bus', 'font-weight="450"')}${label(476, 124, who < 0 ? 'free' : MASTERS[who].name, 'font-size="20"')}</g>
      </svg>`;
    };
    $('rule-queue').innerHTML = MASTERS.map((m, i) =>
      `<button type="button" data-ask="${i}"><svg viewBox="-62 -114 124 118" aria-hidden="true">${chip(m, i)}</svg><span></span></button>`).join('');
    const update = () => {
      const active = asking.filter(Boolean).length;
      slider.disabled = !active;
      const wait = active ? Number(slider.value) : 0;
      $('rule-wait-out').textContent = `${wait} ${wait === 1 ? 'cycle' : 'cycles'}`;
      const mode = recommend(active, wait);
      machine(mode, active, wait);
      const mood = wait > LIMIT ? 'worried' : wait > 6 ? 'bored' : 'glad';
      $('rule-queue').querySelectorAll('button').forEach((b, i) => {
        b.setAttribute('aria-pressed', String(asking[i]));
        b.setAttribute('aria-label', `${MASTERS[i].name} is asking for the bus`);
        b.querySelector('span').textContent = asking[i] ? 'asking' : 'idle';
        b.querySelector('.chip').dataset.mood = asking[i] ? mood : 'asleep';
      });
      $('rules').querySelectorAll('li').forEach((li) => {
        if (li.dataset.rule === mode) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
      });
    };
    $('rule-queue').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      asking[b.dataset.ask] = !asking[b.dataset.ask];
      choose();
      update();
    });
    slider.addEventListener('input', update);
    choose();
    update();
  })();

  /* -------------------------------------------------------------- The game */
  (function () {
    const RIDES = 24;
    const EQUAL = [1, 1, 1, 1];
    const board = $('game-board');
    let seed = 12;
    let arb;
    let log;
    let longest;

    const total = (a) => a.grants.reduce((x, y) => x + y, 0);

    /* Runs until the bus is free with somebody waiting, or all rides are done. */
    const advance = () => {
      for (;;) {
        const over = total(arb) >= RIDES && arb.owner < 0;
        if (over || (arb.owner < 0 && arb.waiting().length)) return over;
        arb.step(true);
        longest = Math.max(longest, ...arb.wait);
      }
    };

    const automatic = (policy) => {
      const a = new QuadArbiter({ weights: EQUAL, policy, traffic: 'busy', seed });
      let most = 0;
      while (total(a) < RIDES || a.owner >= 0) {
        a.step();
        most = Math.max(most, ...a.wait);
      }
      return { longest: most, fair: jain(a.grants) };
    };

    const draw = (over) => {
      const per = window.innerWidth < 700 ? 8 : 12;
      const size = 42;
      const cells = Array.from({ length: RIDES }, (_, k) => {
        const x = (k % per) * (size + 4);
        const y = Math.floor(k / per) * (size + 4);
        const m = MASTERS[log[k]];
        return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="5" fill="${m ? m.fill : 'var(--cell)'}"/>` +
          (m ? `<text x="${x + size / 2}" y="${y + 27}" text-anchor="middle" fill="#fff" font-size="16" font-weight="700">${m.name}</text>` : '');
      }).join('');
      board.innerHTML = `<svg viewBox="0 0 ${per * (size + 4) - 4} ${(RIDES / per) * (size + 4) - 4}" role="img" aria-label="${log.length} of ${RIDES} rides given.">${cells}</svg>`;

      const waiting = arb.waiting();
      $('game-riders').hidden = over;
      $('game-score').hidden = !over;
      if (over) {
        const mine = { longest, fair: jain(arb.grants) };
        const rule = automatic('adaptive');
        const fp = automatic('fp');
        const lead = mine.longest < rule.longest ? 'You beat the controller.' : mine.longest === rule.longest ? 'A tie with the controller.' : 'The controller wins this one.';
        $('game-verdict').textContent = `${lead} Your fairness index is ${mine.fair.toFixed(3)}, the controller’s ${rule.fair.toFixed(3)}. Longest waits, in cycles:`;
        const scores = [['You', mine.longest], ['Controller', rule.longest], ['Fixed priority', fp.longest]];
        const most = Math.max(...scores.map((x) => x[1]));
        $('game-score').innerHTML = scores.map(([name, w]) => `<div><dt>${name}</dt><dd class="bar" style="--part:${(w / most).toFixed(3)}">${w}</dd></div>`).join('');
      } else {
        $('game-verdict').textContent = log.length
          ? `${RIDES - log.length} ${RIDES - log.length === 1 ? 'ride' : 'rides'} left. Longest wait so far: ${longest} cycles. Who goes next?`
          : 'The bus is free. Who goes first?';
        $('game-riders').innerHTML = MASTERS.map((m, i) =>
          `<button type="button" data-rider="${i}" ${waiting.includes(i) ? '' : 'disabled'}><i style="background:${m.fill}"></i>${m.name}<small>${waiting.includes(i) ? `waited ${arb.wait[i]}` : 'not asking'}</small></button>`).join('');
      }
    };

    const start = () => {
      arb = new QuadArbiter({ weights: EQUAL, traffic: 'busy', seed });
      log = [];
      longest = 0;
      draw(advance());
    };

    $('game-riders').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rider]');
      if (!b || b.disabled) return;
      const i = Number(b.dataset.rider);
      arb.grant(i);
      log.push(i);
      const over = advance();
      draw(over);
      const same = $('game-riders').querySelector(`[data-rider="${i}"]`);
      (over ? $('game-again') : same.disabled ? $('game-riders').querySelector('button:not(:disabled)') : same).focus({ preventScroll: true });
    });
    $('game-again').addEventListener('click', start);
    $('game-new').addEventListener('click', () => { seed += 1; start(); });
    window.addEventListener('resize', () => draw(total(arb) >= RIDES && arb.owner < 0));
    start();
  })();

  /* -------------------------------------------------------------- The FPGA */
  $('fpga').innerHTML = `<svg viewBox="0 0 276 276" role="img" aria-label="A ten by ten grid standing for the whole FPGA. Nine cells are filled.">${Array.from({ length: 100 }, (_, k) => {
    const x = k % 10;
    const y = Math.floor(k / 10);
    return `<rect x="${x * 28}" y="${y * 28}" width="24" height="24" rx="3" fill="var(--${x < 3 && y > 6 ? 'yellow' : 'rule'})"/>`;
  }).join('')}</svg>`;

  /* ------------------------------------------------------------- The route */
  (function () {
    const stops = [...document.querySelectorAll('[data-stop]')];
    const links = stops.map((s) => document.querySelector(`.route a[href="#${s.id}"]`));
    const bus = document.querySelector('.route .line i');
    const move = () => {
      const line = 140;
      const tops = stops.map((s) => s.getBoundingClientRect().top - line);
      let k = 0;
      while (k < stops.length - 1 && tops[k + 1] <= 0) k += 1;
      let along = k;
      if (k < stops.length - 1) along += Math.max(0, -tops[k]) / (tops[k + 1] - tops[k]);
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (end) { k = stops.length - 1; along = k; }
      bus.style.left = `${(100 * along) / (stops.length - 1)}%`;
      links.forEach((a, i) => { if (i === k) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    };
    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; move(); });
    }, { passive: true });
    window.addEventListener('resize', move);
    move();
  })();

  /* ---------------------------------------------------------- The terminus */
  $('terminus').innerHTML = `<svg viewBox="0 0 560 130" role="img" aria-label="CPU, DSP, DMA and I/O, all asleep.">${MASTERS.map((m, i) => `<g transform="translate(${66 + i * 140} 122)">${chip(m, i, 'asleep')}</g>`).join('')}</svg>`;

  /* ------------------------------------------------------------- The theme */
  (function () {
    const root = document.documentElement;
    const box = $('theme');
    box.checked = root.dataset.theme === 'dark';
    box.addEventListener('change', () => {
      root.dataset.theme = box.checked ? 'dark' : 'light';
      try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* Private browsing: the choice lasts for this visit. */ }
      hero.redraw();
      drawStrips();
    });
  })();

  drawStrips();
  window.addEventListener('resize', drawStrips);
  // Canvas text needs the web font.
  if (document.fonts) document.fonts.ready.then(() => hero.redraw());
})();
