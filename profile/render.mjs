import crypto from 'node:crypto';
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

function pictureTag(name, hashes, { width, alt }) {
  const darkV = hashes.get(`${name}-dark`) || '1';
  const lightV = hashes.get(`${name}-light`) || '1';
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg?v=${darkV}" /><source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg?v=${lightV}" /><img src="profile/cards/${name}-light.svg?v=${lightV}" alt="${escAttr(alt)}" width="${width}" /></picture>`;
}

/**
 * Merge configured tiered projects (top-level -> low-level) with any newly discovered public repos.
 */
function buildProjectBatches(config, data) {
  const configured = [...(config.projects || [])];
  const seenUrls = new Set(configured.map((p) => p.url.toLowerCase()));
  const seenNames = new Set(configured.map((p) => p.name.toLowerCase()));

  if (Array.isArray(data.repositories)) {
    for (const repo of data.repositories) {
      if (repo.name.toLowerCase() === config.username.toLowerCase()) continue;
      if (seenUrls.has((repo.url || '').toLowerCase()) || seenNames.has(repo.name.toLowerCase())) {
        continue;
      }
      if (!repo.description) continue;
      const lang = (repo.language || '').toLowerCase();
      const tier =
        lang === 'rust' || lang === 'c' || lang === 'c++' || lang === 'kotlin'
          ? 'LOW-LEVEL · NATIVE & SYSTEMS'
          : 'REPOS · ADDITIONAL';
      configured.push({
        name: repo.name,
        tier,
        url: repo.url,
        description: repo.description,
        language: repo.language || 'Code',
        tags: repo.tags?.length ? repo.tags : [lang || 'repo'],
      });
    }
  }

  // Pad to multiple of 4 so all 4 project slots stay populated on every synchronized batch
  const usable = configured.slice(0, Math.floor(configured.length / 4) * 4 || Math.min(4, configured.length));
  const batches = [];
  for (let i = 0; i < usable.length; i += 4) {
    batches.push(usable.slice(i, i + 4));
  }
  return batches;
}

function buildReadme(config, data, batches, hashes) {
  const links = config.links;
  const linkWidth = links.length <= 4 ? '23%' : `${Math.floor(95 / links.length)}%`;
  const repoTabUrl = `https://github.com/${config.username}?tab=repositories`;

  const projectSlot = (slotIdx) => {
    const slotItems = batches.map((b) => b[slotIdx]).filter(Boolean);
    const names = slotItems.map((p) => p.name).join(' / ');
    return `<a href="${repoTabUrl}">${pictureTag(`project-${slotIdx + 1}`, hashes, {
      width: '49%',
      alt: `Projects: ${names}`,
    })}</a>`;
  };

  const linkButton = (idx) => {
    const l = links[idx];
    return `<a href="${l.url}">${pictureTag(`link-${idx + 1}`, hashes, {
      width: linkWidth,
      alt: `${l.label}: ${l.handle}`,
    })}</a>`;
  };

  const statsAltSuffix = data.isSample ? ' (sample data)' : '';
  const totalRepos = batches.reduce((s, b) => s + b.length, 0);

  return `<div align="center">

<p>${pictureTag('header', hashes, {
    width: '100%',
    alt: `${config.shortName} — ${config.role} (${config.location})`,
  })}</p>

<p>${pictureTag('about', hashes, {
    width: '100%',
    alt: config.bio || 'About me as git log commits',
  })}</p>

<p>${pictureTag('stack', hashes, {
    width: '100%',
    alt: `Tech stack: ${config.stack.map((s) => s.name).join(', ')}`,
  })}</p>

<p>${pictureTag('stats', hashes, {
    width: '49%',
    alt: `GitHub stats: ${data.commits} commits, ${data.pullRequests} PRs, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos${statsAltSuffix}`,
  })} ${pictureTag('languages', hashes, {
    width: '49%',
    alt: `Top programming languages${statsAltSuffix}`,
  })}</p>

<p>${pictureTag('streak', hashes, {
    width: '100%',
    alt: `Contribution graph and streak: ${data.totalContributions} contributions, longest streak ${data.longestStreak?.count ?? 0} days${statsAltSuffix}`,
  })}</p>

<p>${pictureTag('projects-heading', hashes, {
    width: '100%',
    alt: `All Projects (${totalRepos} repositories, top-level to low-level)`,
  })}</p>

<p>${projectSlot(0)} ${projectSlot(1)}</p>

<p>${projectSlot(2)} ${projectSlot(3)}</p>

<p>${links.map((_, idx) => linkButton(idx)).join(' ')}</p>

<p>${pictureTag('footer', hashes, {
    width: '100%',
    alt: 'git push origin main — Everything up-to-date',
  })}</p>

</div>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const data = await loadGitHubData(config.username);
  const avatarPath = path.resolve(ROOT_DIR, config.avatar);
  const faceData = await buildFaceGrid(avatarPath, { gridSize: 40 });
  const batches = buildProjectBatches(config, data);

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
      ['projects-heading', theme, await renderProjectsHeadingCard(config, batches, theme)],
      ['footer', theme, await renderFooterCard(config, theme)]
    );

    for (let slot = 0; slot < 4; slot += 1) {
      const slotProjects = batches.map((b) => b[slot]).filter(Boolean);
      outputs.push([
        `project-${slot + 1}`,
        theme,
        await renderProjectCard(config, slotProjects, slot, theme),
      ]);
    }

    for (let i = 0; i < config.links.length; i += 1) {
      outputs.push([
        `link-${i + 1}`,
        theme,
        await renderLinkCard(config, config.links[i], i, theme),
      ]);
    }
  }

  const hashes = new Map();
  await Promise.all(
    outputs.map(([name, theme, svg]) => {
      const key = `${name}-${theme}`;
      const hash = crypto.createHash('sha1').update(svg).digest('hex').slice(0, 8);
      hashes.set(key, hash);
      return fs.writeFile(path.join(CARDS_DIR, `${key}.svg`), svg, 'utf8');
    })
  );

  const readme = buildReadme(config, data, batches, hashes);
  await fs.writeFile(README_PATH, readme, 'utf8');

  console.log(`Rendered ${outputs.length} SVG cards (${batches.length} project tiers) into profile/cards/ and updated README.md`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
