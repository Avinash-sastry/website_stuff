(function () {
  'use strict';

  /* Theme ----------------------------------------------------------------
     The saved or system theme is applied by a small inline script in <head>
     so the page never flashes the wrong colours. This only handles the button. */
  const root = document.documentElement;
  const themeToggle = document.querySelector('.theme-toggle');

  if (themeToggle) {
    const label = () => {
      themeToggle.textContent = root.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode';
    };
    label();
    themeToggle.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('theme', root.dataset.theme);
      } catch (e) { /* private browsing: the choice just isn't remembered */ }
      label();
    });
  }

  /* Bus arbiter ----------------------------------------------------------
     A small teaching model, not the published RTL. Four masters share one
     bus. Each cycle, one waiting master is granted. "Fixed" always picks the
     highest priority. "Adaptive" does the same until somebody has waited
     AGE_LIMIT cycles, then serves whoever has waited longest. */
  const arbiter = document.querySelector('.arbiter');

  if (arbiter) {
    const AGE_LIMIT = 5;
    const STARVED_AT = 12;
    const CYCLE_MS = 650;

    // Highest priority first. `load` is the chance of a new request each cycle.
    const masters = [
      { id: 'cpu', load: 0.8 },
      { id: 'gpu', load: 0.65 },
      { id: 'dma', load: 0.45 },
      { id: 'audio', load: 0.4 }
    ].map((m) => {
      const el = arbiter.querySelector(`[data-master="${m.id}"]`);
      return {
        ...m,
        el,
        count: el.querySelector('.count'),
        note: el.querySelector('.note'),
        waiting: false,
        wait: 0
      };
    });

    const cycleText = arbiter.querySelector('[data-cycle]');
    const caption = arbiter.querySelector('[data-caption]');
    const policyButtons = arbiter.querySelectorAll('[data-policy]');
    const pauseButton = arbiter.querySelector('.pause');

    const captions = {
      fixed: 'Fixed priority: the CPU always goes first, so DMA and audio can wait forever.',
      adaptive: 'Adaptive: once a master has waited too long it jumps the queue, so nobody starves.'
    };

    let policy = 'fixed';
    let cycle = 0;
    let timer = null;

    const pick = () => {
      const waiting = masters.filter((m) => m.waiting);
      if (!waiting.length) return null;
      if (policy === 'adaptive') {
        const oldest = waiting.reduce((a, b) => (b.wait > a.wait ? b : a));
        if (oldest.wait >= AGE_LIMIT) return oldest;
      }
      return waiting[0];
    };

    const step = () => {
      cycle += 1;
      masters.forEach((m) => {
        if (!m.waiting && Math.random() < m.load) m.waiting = true;
      });

      const winner = pick();

      masters.forEach((m) => {
        let state = 'idle';
        let note = 'idle';
        if (m === winner) {
          m.waiting = false;
          m.wait = 0;
          state = 'granted';
          note = 'has the bus';
        } else if (m.waiting) {
          m.wait += 1;
          state = m.wait >= STARVED_AT ? 'starved' : 'waiting';
          note = state === 'starved' ? 'starved' : 'waiting';
        }
        m.el.dataset.state = state;
        m.count.textContent = m.wait;
        m.note.textContent = note;
      });

      cycleText.textContent = cycle;
    };

    const setRunning = (run) => {
      clearInterval(timer);
      timer = run ? setInterval(step, CYCLE_MS) : null;
      pauseButton.textContent = run ? 'Pause' : 'Run';
    };

    policyButtons.forEach((button) => {
      button.addEventListener('click', () => {
        policy = button.dataset.policy;
        policyButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
        caption.textContent = captions[policy];
        step();
      });
    });

    pauseButton.addEventListener('click', () => setRunning(!timer));

    // Start partway in, so the first frame already shows a bus under load.
    for (let i = 0; i < 9; i += 1) step();
    setRunning(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* Contact form --------------------------------------------------------- */
  const form = document.getElementById('contact-form');

  if (form) {
    const status = form.querySelector('.form-status');
    const button = form.querySelector('button');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      button.disabled = true;
      button.textContent = 'Sending…';
      status.textContent = '';

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' }
        });
        if (response.ok) {
          window.location.href = 'thank-you.html';
          return;
        }
        const data = await response.json().catch(() => ({}));
        status.textContent = data.errors
          ? data.errors.map((e) => e.message).join(', ')
          : 'The message was not sent. Try again, or email me directly.';
      } catch (e) {
        status.textContent = 'The message was not sent. Check your connection, or email me directly.';
      }
      button.disabled = false;
      button.textContent = 'Send message';
    });
  }

  /* Konami code ---------------------------------------------------------- */
  const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let position = 0;

  document.addEventListener('keydown', (event) => {
    position = event.key === code[position] ? position + 1 : Number(event.key === code[0]);
    if (position < code.length) return;
    position = 0;

    const card = document.createElement('dialog');
    card.className = 'finale';
    card.setAttribute('aria-label', 'Congratulations');
    card.innerHTML = '<p class="kana" lang="ja">おめでとう</p><button type="button">Thank you, everyone</button>';
    card.querySelector('button').addEventListener('click', () => card.close());
    card.addEventListener('close', () => card.remove());
    document.body.append(card);
    card.showModal();
  });
})();
