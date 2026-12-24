# Research paper websites

One folder per paper or project. Each is plain HTML, CSS and JavaScript with no build step.

| Folder | What it is |
| --- | --- |
| `starvation-arbiter/` | Quad-Mode Adaptive Bus Arbiter, VEDAS 2026 |

## starvation-arbiter

The published VEDAS 2026 paper is the only source for the results on this page.

| File | What it does |
| --- | --- |
| `index.html` | All the text, tables and paper details |
| `style.css` | Styles. The colors are variables at the top |
| `quad.js` | Teaching model of the paper's switching rule, equation (1). It is not the Verilog |
| `page.js` | The bus stop, policy strips, rule demo, game, FPGA drawing and dark mode slider |

The paper gives no values for the thresholds, weights or tickets. The ones in `quad.js` and `page.js` were chosen for the page, and the page says so.

The dark mode slider uses the same saved setting (`theme` in local storage) as the rest of the site, so a visitor's choice carries over.
