// days: [{ date, count }], oldest first, ending today (UTC).
export function streaks(days) {
  let run = [], longest = [];
  for (const d of days) {
    run = d.count ? [...run, d] : [];
    if (run.length > longest.length) longest = run;
  }
  // Today may still be empty without the streak being broken.
  const past = days.at(-1)?.count ? days : days.slice(0, -1);
  const current = past.slice(past.findLastIndex((d) => !d.count) + 1);
  return { longest, current };
}

// Whole percentages that add up to exactly 100: top five languages plus "Other".
export function percents(languages) {
  const sorted = [...languages].sort((a, b) => b.size - a.size);
  const rest = sorted.slice(5).reduce((n, l) => n + l.size, 0);
  const top = sorted.slice(0, 5);
  if (rest) top.push({ name: "Other", color: "#8b8b8b", size: rest });
  const total = top.reduce((n, l) => n + l.size, 0);
  if (!total) return [];
  const out = top.map((l) => ({ ...l, exact: (l.size / total) * 100 }));
  for (const l of out) l.pct = Math.floor(l.exact);
  const missing = 100 - out.reduce((n, l) => n + l.pct, 0);
  [...out].sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, missing).forEach((l) => l.pct++);
  return out.filter((l) => l.pct);
}

export function shape(user, contributions) {
  const repos = user.repositories.nodes;
  const languages = {};
  for (const { size, node } of repos.flatMap((r) => r.languages.edges)) {
    languages[node.name] ??= { name: node.name, color: node.color ?? "#8b8b8b", size: 0 };
    languages[node.name].size += size;
  }
  const calendar = user.contributionsCollection.contributionCalendar;
  return {
    contributions,
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
    languages: Object.values(languages),
    total: calendar.totalContributions,
    days: calendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"].indexOf(d.contributionLevel),
    })),
  };
}
