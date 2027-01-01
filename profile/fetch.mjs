import { mkdir, readFile, writeFile } from "node:fs/promises";
import { shape } from "./calc.mjs";

// shortcut: reads the first 100 public repos, add paging beyond that.
export const PROFILE = `query($login: String!) { user(login: $login) {
  followers { totalCount }
  pullRequests { totalCount }
  issues { totalCount }
  repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
    totalCount
    nodes { stargazerCount languages(first: 20) { edges { size node { name color } } } }
  }
  contributionsCollection {
    contributionYears
    contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
  }
} }`;

// GitHub only counts a span of up to one year, so ask year by year. This total includes private work
// when the profile shows private contributions; commit counts would not, as the workflow token can't see them.
export const yearsQuery = (years) => `query($login: String!) { user(login: $login) {
  ${years.map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { totalContributions } }`).join("\n")}
} }`;

export async function collect(login, query) {
  const user = await query(PROFILE, login);
  const years = user.contributionsCollection.contributionYears;
  const perYear = years.length ? await query(yearsQuery(years), login) : {};
  return shape(user, Object.values(perYear).reduce((n, y) => n + y.contributionCalendar.totalContributions, 0));
}

async function api(query, login) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "user-agent": "profile-cards" },
    body: JSON.stringify({ query, variables: { login } }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(`GitHub API ${res.status}: ${JSON.stringify(body.errors ?? body)}`);
  return body.data.user;
}

if (import.meta.main ?? process.argv[1]?.endsWith("fetch.mjs")) {
  if (!process.env.GITHUB_TOKEN) {
    console.log("No GITHUB_TOKEN set, so nothing was fetched. Cards will use sample data.");
  } else {
    const { username } = JSON.parse(await readFile(new URL("config.json", import.meta.url)));
    const data = await collect(username, api);
    await mkdir(new URL("data/", import.meta.url), { recursive: true });
    await writeFile(new URL("data/github.json", import.meta.url), JSON.stringify(data, null, 2));
    console.log(`Fetched ${data.total} contributions for ${username}.`);
  }
}
