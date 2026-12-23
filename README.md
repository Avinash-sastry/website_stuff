# avinash-sastry-007.netlify.app

My portfolio: research, projects and background. Plain HTML, CSS and JavaScript with no build step.

**[Visit the site](https://avinash-sastry-007.netlify.app/)**

## Files

| File | What it is |
| --- | --- |
| `index.html` | Home page, with the bus arbiter demo and contact form |
| `research.html` | Papers and the security audit |
| `projects.html` | Milan ticketing platform, side project, coursework |
| `background.html` | Education, experience, skills, certificates |
| `thank-you.html` | Shown after the contact form is sent |
| `style.css`, `main.js` | All styles and scripts |
| `resume.pdf` | The résumé linked from every page |
| `reports/`, `credentials/` | Coursework reports and certificates |
| `_redirects` | Netlify redirects for pages that no longer exist |

## Run it locally

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Design notes

The look borrows from 90s mecha anime without using any of its artwork: black title cards set in stretched heavy mincho, and a control-room panel for the arbiter demo. Orange and red appear only on black cards. Light mode uses violet links on pale grey, and dark mode uses green links on deep violet. All the colours are variables at the top of `style.css`.

The arbiter on the home page is a simplified teaching model, not the RTL from the paper. Its settings are at the top of that section in `main.js`.

## Keeping it up to date

- **Double-blind papers:** `research.html` uses the neutral titles from the public résumé and leaves out artifact links. Add the real titles, venues and links once the reviews are over.
- **Résumé:** replace `resume.pdf` and keep the same file name.
- **Shared header and footer:** these are repeated in each HTML file, so change them in all five.
- **Contact form:** it posts to the Formspree address in the form's `action` in `index.html`.

## Services

[Formspree](https://formspree.io/) handles the contact form, [Netlify](https://www.netlify.com/) hosts the site, and the fonts (Noto Serif, Noto Serif JP, Zen Kaku Gothic New) come from Google Fonts.
