import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFaceGrid } from './lib/avatar.mjs';
import { buildSampleData } from './lib/sampleData.mjs';
import {
  renderHeaderCard,
  renderAboutCard,
  renderStackCard,
  renderStatsCard,
  renderLanguagesCard,
  renderStreakCard,
  renderProjectsHeadingCard,
  renderProjectCard,
  renderLinkCard,
  renderFooterCard,
} from './lib/cards.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const GITHUB_DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT_DIR, 'README.md');

async function loadGitHubData(username) {
  try {
    const raw = await fs.readFile(GITHUB_DATA_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...parsed, isSample: false };
  } catch {
    console.log('profile/data/github.json not found; using sample data with "Sample data" label.');
    return buildSampleData(username);
  }
}

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function pictureTag(name, { width, alt }) {
  return `<picture>
    <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg" />
    <img src="profile/cards/${name}-light.svg" alt="${escAttr(alt)}" width="${width}" />
  </picture>`;
}

function buildReadme(config, data) {
  const projects = config.projects.slice(0, 4);
  const links = config.links.slice(0, 4);

  const projectLink = (idx) => {
    const p = projects[idx];
    return `<a href="${p.url}">${pictureTag(`project-${idx + 1}`, {
      width: '49%',
      alt: `${p.name} (${p.language}) — ${p.description}`,
    })}</a>`;
  };

  const linkButton = (idx) => {
    const l = links[idx];
    return `<a href="${l.url}">${pictureTag(`link-${idx + 1}`, {
      width: '23%',
      alt: `${l.label}: ${l.handle}`,
    })}</a>`;
  };

  const statsAltSuffix = data.isSample ? ' (sample data)' : '';

  return `<div align="center">

<p>
  ${pictureTag('header', {
    width: '100%',
    alt: `${config.shortName} — ${config.role} (${config.location})`,
  })}
</p>

<p>
  ${pictureTag('about', {
    width: '100%',
    alt: 'About me as git log commits',
  })}
</p>

<p>
  ${pictureTag('stack', {
    width: '100%',
    alt: `Tech stack: ${config.stack.map((s) => s.name).join(', ')}`,
  })}
</p>

<p>
  ${pictureTag('stats', {
    width: '49%',
    alt: `GitHub stats: ${data.commits} commits, ${data.pullRequests} PRs, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos${statsAltSuffix}`,
  })}
  ${pictureTag('languages', {
    width: '49%',
    alt: `Top programming languages${statsAltSuffix}`,
  })}
</p>

<p>
  ${pictureTag('streak', {
    width: '100%',
    alt: `Contribution graph and streak: ${data.totalContributions} contributions, longest streak ${data.longestStreak?.count ?? 0} days${statsAltSuffix}`,
  })}
</p>

<p>
  ${pictureTag('projects-heading', {
    width: '100%',
    alt: 'Featured Projects',
  })}
</p>

<p>
  ${projectLink(0)}
  ${projectLink(1)}
</p>

<p>
  ${projectLink(2)}
  ${projectLink(3)}
</p>

<p>
  ${links.map((_, idx) => linkButton(idx)).join('\n  ')}
</p>

<p>
  ${pictureTag('footer', {
    width: '100%',
    alt: 'git push origin main — Everything up-to-date',
  })}
</p>

</div>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGitHubData(config.username);
  const avatarPath = path.resolve(ROOT_DIR, config.avatar);
  const faceData = await buildFaceGrid(avatarPath, { gridSize: 40 });

  await fs.mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const theme of ['light', 'dark']) {
    outputs.push(
      ['header', theme, await renderHeaderCard(config, faceData, theme)],
      ['about', theme, await renderAboutCard(config, theme)],
      ['stack', theme, await renderStackCard(config, theme)],
      ['stats', theme, await renderStatsCard(config, data, theme)],
      ['languages', theme, await renderLanguagesCard(config, data, theme)],
      ['streak', theme, await renderStreakCard(config, data, theme)],
      ['projects-heading', theme, await renderProjectsHeadingCard(config, theme)],
      ['footer', theme, await renderFooterCard(config, theme)]
    );

    for (let i = 0; i < Math.min(4, config.projects.length); i += 1) {
      outputs.push([
        `project-${i + 1}`,
        theme,
        await renderProjectCard(config, config.projects[i], i, theme),
      ]);
    }

    for (let i = 0; i < Math.min(4, config.links.length); i += 1) {
      outputs.push([
        `link-${i + 1}`,
        theme,
        await renderLinkCard(config, config.links[i], i, theme),
      ]);
    }
  }

  await Promise.all(
    outputs.map(([name, theme, svg]) =>
      fs.writeFile(path.join(CARDS_DIR, `${name}-${theme}.svg`), svg, 'utf8')
    )
  );

  const readme = buildReadme(config, data);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(`Rendered ${outputs.length} SVG cards into profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
