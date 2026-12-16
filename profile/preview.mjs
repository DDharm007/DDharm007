import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const PORT = Number(process.env.PORT) || 4173;

function renderThemeColumn(config, theme) {
  const isDark = theme === 'dark';
  const bg = isDark ? '#0d1117' : '#ffffff';
  const border = isDark ? '#30363d' : '#d0d7de';
  const text = isDark ? '#e6edf3' : '#1f2328';
  const sub = isDark ? '#8b949e' : '#656d76';

  const card = (name, width, alt) =>
    `<img src="/profile/cards/${name}-${theme}.svg" alt="${alt}" style="width:${width};vertical-align:top;display:inline-block;" />`;

  const projects = config.projects.slice(0, 4);
  const links = config.links;
  const linkPct = links.length <= 4 ? '23.5%' : `${(94 / links.length).toFixed(1)}%`;

  return `
  <section class="pane" style="background:${bg};border:1px solid ${border};color:${text};">
    <div class="pane-head" style="border-bottom:1px solid ${border};color:${sub};">
      <span>README.md — ${theme.toUpperCase()} MODE</span>
      <span>max-width: 896px (GitHub README width)</span>
    </div>
    <div class="readme-body">
      <div class="row">${card('header', '100%', 'Header')}</div>
      <div class="row">${card('about', '100%', 'About')}</div>
      <div class="row">${card('stack', '100%', 'Stack')}</div>
      <div class="row pair">
        ${card('stats', '49%', 'Stats')}
        ${card('languages', '49%', 'Languages')}
      </div>
      <div class="row">${card('streak', '100%', 'Streak')}</div>
      <div class="row">${card('projects-heading', '100%', 'Projects heading')}</div>
      <div class="row pair">
        <a href="${projects[0].url}" target="_blank" rel="noreferrer" style="width:49%">${card('project-1', '100%', projects[0].name)}</a>
        <a href="${projects[1].url}" target="_blank" rel="noreferrer" style="width:49%">${card('project-2', '100%', projects[1].name)}</a>
      </div>
      <div class="row pair">
        <a href="${projects[2].url}" target="_blank" rel="noreferrer" style="width:49%">${card('project-3', '100%', projects[2].name)}</a>
        <a href="${projects[3].url}" target="_blank" rel="noreferrer" style="width:49%">${card('project-4', '100%', projects[3].name)}</a>
      </div>
      <div class="row links">
        ${links
          .map(
            (l, i) =>
              `<a href="${l.url}" target="_blank" rel="noreferrer" style="width:${linkPct}">${card(`link-${i + 1}`, '100%', l.label)}</a>`
          )
          .join('')}
      </div>
      <div class="row">${card('footer', '100%', 'Footer')}</div>
    </div>
  </section>`;
}

async function buildHtml() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.username} — Profile Cards Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px 60px;
      background: #16141c;
      color: #f3effa;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .topbar {
      max-width: 1840px;
      margin: 0 auto 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .topbar h1 { margin: 0; font-size: 16px; }
    .topbar p { margin: 0; font-size: 12px; color: #a79ab8; }
    .grid {
      max-width: 1840px;
      margin: 0 auto;
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(640px, 1fr));
      gap: 24px;
      align-items: start;
    }
    .pane {
      border-radius: 12px;
      overflow: hidden;
    }
    .pane-head {
      display: flex;
      justify-content: space-between;
      padding: 10px 16px;
      font-size: 12px;
    }
    .readme-body {
      max-width: 896px;
      margin: 0 auto;
      padding: 24px 20px;
    }
    .row {
      margin-bottom: 12px;
      text-align: center;
    }
    .row.pair {
      display: flex;
      justify-content: space-between;
      gap: 1.5%;
    }
    .row.links {
      display: flex;
      justify-content: space-between;
      gap: 1.5%;
    }
    a { text-decoration: none; display: inline-block; }
  </style>
</head>
<body>
  <div class="topbar">
    <h1>@${config.username} — Animated Square Profile Cards Preview</h1>
    <p>Cards loaded as &lt;img&gt; elements (identical to GitHub README rendering)</p>
  </div>
  <div class="grid">
    ${renderThemeColumn(config, 'light')}
    ${renderThemeColumn(config, 'dark')}
  </div>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/' || reqPath === '/index.html') {
      const html = await buildHtml();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (reqPath.startsWith('/profile/cards/') && reqPath.endsWith('.svg')) {
      const safeName = path.basename(reqPath);
      const filePath = path.join(__dirname, 'cards', safeName);
      const svg = await fs.readFile(filePath, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(svg);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://localhost:${PORT}`);
});
