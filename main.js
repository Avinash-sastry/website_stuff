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

  /* Contact panel --------------------------------------------------------
     Links on other pages point to index.html#contact, which opens it too. */
  const contact = document.getElementById('contact');

  if (contact) {
    const open = () => {
      if (!contact.open) contact.showModal();
    };
    const openFromAddress = () => {
      if (window.location.hash === '#contact') open();
    };
    document.querySelectorAll('[data-contact]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        open();
      });
    });
    contact.querySelector('.close').addEventListener('click', () => contact.close());
    contact.addEventListener('click', (event) => {
      if (event.target === contact) contact.close(); // a click outside the panel
    });
    contact.addEventListener('close', () => {
      if (window.location.hash === '#contact') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    });
    window.addEventListener('hashchange', openFromAddress);
    openFromAddress();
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
