/**
 * Deterministic sample GitHub metrics used ONLY when profile/data/github.json is absent.
 * Cards rendered from this data display a "Sample data" label.
 */
export function buildSampleData(username) {
  const weeks = [];
  const baseDate = new Date('2025-12-21T00:00:00Z');
  let totalContributions = 0;

  for (let w = 0; w < 52; w += 1) {
    const contributionDays = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(baseDate);
      date.setUTCDate(baseDate.getUTCDate() + w * 7 + d);
      const iso = date.toISOString().slice(0, 10);

      // Deterministic activity pattern with a clear 19-day longest streak in weeks 34..36
      const dayIdx = w * 7 + d;
      let count = 0;
      if (dayIdx >= 238 && dayIdx <= 256) {
        count = 4 + ((dayIdx * 3) % 6);
      } else if (dayIdx >= 357 && dayIdx <= 363) {
        count = 3 + (dayIdx % 4);
      } else if ((w * 11 + d * 7) % 5 !== 0) {
        count = (w * 3 + d * 5) % 9;
      }

      totalContributions += count;
      contributionDays.push({ contributionCount: count, date: iso });
    }
    weeks.push({ contributionDays });
  }

  return {
    isSample: true,
    username,
    followers: 42,
    commits: 846,
    pullRequests: 38,
    issues: 24,
    stars: 68,
    repos: 32,
    totalContributions,
    currentStreak: {
      count: 7,
      start: weeks[51].contributionDays[0].date,
      end: weeks[51].contributionDays[6].date,
    },
    longestStreak: {
      count: 19,
      start: weeks[34].contributionDays[0].date,
      end: weeks[36].contributionDays[4].date,
    },
    calendarWeeks: weeks,
    languages: [
      { name: 'TypeScript', color: '#3178C6', percent: 38 },
      { name: 'Python', color: '#3572A5', percent: 29 },
      { name: 'Rust', color: '#DEA584', percent: 14 },
      { name: 'Kotlin', color: '#A97BFF', percent: 11 },
      { name: 'JavaScript', color: '#F1E05A', percent: 8 },
    ],
  };
}
