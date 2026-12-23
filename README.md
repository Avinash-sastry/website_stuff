# avinash-sastry-007.netlify.app

My portfolio: research, projects and background. Plain HTML, CSS and JavaScript with no build step.

**[Visit the site](https://avinash-sastry-007.netlify.app/)**

## Files

| File | What it is |
| --- | --- |
| `index.html` | Home page, with the desk doodle and the contact panel |
| `research.html` | Papers and the security audits |
| `projects.html` | Milan ticketing platform, side project, coursework |
| `background.html` | Education, experience, skills, certificates |
| `thank-you.html` | Shown after the contact form is sent |
| `style.css`, `main.js` | Styles, theme button and contact form |
| `doodle.js` | The hand-drawn animation on the home page |
| `resume.pdf` | The résumé linked from every page |
| `reports/`, `credentials/` | Coursework reports and certificates |
| `_redirects` | Netlify redirects for pages that no longer exist |

## Run it locally

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Design notes

The look borrows from 90s mecha anime without using any of its artwork: black title cards set in stretched heavy mincho on every page. The site should read as a professional portfolio first, so keep the references quiet. As an accent, orange appears only on black cards, and the Japanese title words are red. Light mode uses violet links on pale grey, and dark mode uses green links on violet. The colours were checked with simulated colour blindness, so recheck the contrast if you change them. All the colours are variables at the top of `style.css`.

The desk doodle is drawn by `doodle.js`, which works like a flipbook: 12 slightly wobbly SVG drawings a second, in an 8 second loop. The speed, loop length and wobble are constants at the top of the file. Nothing in it flashes, it has a pause button, and it starts paused for visitors whose device asks for reduced motion. Please keep it that way.

## Keeping it up to date

- **PyTorch Concepts audit:** the page leaves out file names and exploit details. Add a link to the full audit once the maintainers have been told and the problems are fixed.
- **Double-blind papers:** `research.html` uses the neutral titles from the public résumé and leaves out artifact links, and so does `resume.pdf`. A note under the "Under review" heading says so. Add the real titles, venues and links, and remove the note, once the reviews are over.
- **Résumé:** replace `resume.pdf` and keep the same file name.
- **Shared header and footer:** these are repeated in each HTML file, so change them in all five.
- **Contact form:** it posts to the Formspree address in the form's `action` in `index.html`.

## Services

[Formspree](https://formspree.io/) handles the contact form, [Netlify](https://www.netlify.com/) hosts the site, and the fonts (Noto Serif, Noto Serif JP, Zen Kaku Gothic New) come from Google Fonts.
