import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUTPUT_PATH = path.join(DATA_DIR, 'github.json');

const USER_QUERY = `
  query ProfileSummary($login: String!) {
    user(login: $login) {
      followers {
        totalCount
      }
      pullRequests {
        totalCount
      }
      issues {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              contributionCount
              date
            }
          }
        }
      }
    }
  }
`;

const REPOS_QUERY = `
  query ProfileRepos($login: String!, $cursor: String) {
    user(login: $login) {
      repositories(
        first: 100
        ownerAffiliations: OWNER
        isFork: false
        privacy: PUBLIC
        orderBy: { field: STARGAZERS, direction: DESC }
        after: $cursor
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          url
          description
          pushedAt
          stargazerCount
          primaryLanguage {
            name
          }
          repositoryTopics(first: 5) {
            nodes {
              topic {
                name
              }
            }
          }
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphql(query, variables, token, userAgent) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': userAgent,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }
  return json.data;
}

function computeStreaks(weeks) {
  const days = weeks.flatMap((w) => w.contributionDays);
  if (!days.length) {
    return {
      currentStreak: { count: 0, start: null, end: null },
      longestStreak: { count: 0, start: null, end: null },
    };
  }

  let longest = { count: 0, start: null, end: null };
  let runCount = 0;
  let runStart = null;

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runCount === 0) runStart = day.date;
      runCount += 1;
      if (runCount >= longest.count) {
        longest = { count: runCount, start: runStart, end: day.date };
      }
    } else {
      runCount = 0;
      runStart = null;
    }
  }

  // Current streak: allow today (last entry) to still have 0 if yesterday had contributions
  let endIdx = days.length - 1;
  if (days[endIdx].contributionCount === 0 && endIdx > 0 && days[endIdx - 1].contributionCount > 0) {
    endIdx -= 1;
  }

  let currCount = 0;
  let currStart = null;
  const currEnd = days[endIdx].contributionCount > 0 ? days[endIdx].date : null;

  for (let i = endIdx; i >= 0; i -= 1) {
    if (days[i].contributionCount > 0) {
      currCount += 1;
      currStart = days[i].date;
    } else {
      break;
    }
  }

  return {
    currentStreak: { count: currCount, start: currStart, end: currEnd },
    longestStreak: longest,
  };
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('No GITHUB_TOKEN found; skipping GitHub API fetch (sample data will be used).');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;
  const userAgent = `${username}-profile-cards`;

  const summaryData = await graphql(USER_QUERY, { login: username }, token, userAgent);
  const user = summaryData?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const langMap = new Map();
  const repoList = [];
  let stars = 0;
  let repoTotalCount = 0;
  let cursor = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const repoData = await graphql(REPOS_QUERY, { login: username, cursor }, token, userAgent);
    const repos = repoData.user.repositories;
    repoTotalCount = repos.totalCount;

    for (const repo of repos.nodes) {
      stars += repo.stargazerCount;
      repoList.push({
        name: repo.name,
        url: repo.url,
        description: repo.description || '',
        pushedAt: repo.pushedAt,
        stars: repo.stargazerCount,
        language: repo.primaryLanguage?.name || 'Markdown',
        tags: (repo.repositoryTopics?.nodes || []).map((n) => n.topic.name).slice(0, 3),
      });
      for (const edge of repo.languages.edges) {
        const prev = langMap.get(edge.node.name) || {
          name: edge.node.name,
          color: edge.node.color || '#A855F7',
          size: 0,
        };
        prev.size += edge.size;
        langMap.set(edge.node.name, prev);
      }
    }

    hasNextPage = repos.pageInfo.hasNextPage;
    cursor = repos.pageInfo.endCursor;
  }

  const totalLangBytes = Array.from(langMap.values()).reduce((acc, l) => acc + l.size, 0);
  const languages = Array.from(langMap.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      ...l,
      percent: totalLangBytes > 0 ? Number(((l.size / totalLangBytes) * 100).toFixed(2)) : 0,
    }));

  const calendar = user.contributionsCollection.contributionCalendar;
  const streaks = computeStreaks(calendar.weeks);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username,
    followers: user.followers.totalCount,
    commits: user.contributionsCollection.totalCommitContributions,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: repoTotalCount,
    totalContributions: calendar.totalContributions,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    calendarWeeks: calendar.weeks,
    languages,
    repositories: repoList,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`Saved GitHub data for ${username} to ${path.relative(ROOT_DIR, OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
