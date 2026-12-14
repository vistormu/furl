/// <reference types="vite/client" />

export const categoryHeadings = {
  add: 'added',
  improve: 'improved',
  change: 'changed',
  fix: 'fixed',
} as const;

export type IssueCategory = keyof typeof categoryHeadings;
type ChangelogHeading = typeof categoryHeadings[IssueCategory];

export const changelogHeadings = Object.values(categoryHeadings);
export const releaseVersionPattern = 'v(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)';
const months = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const header = new RegExp(`^# (${releaseVersionPattern}) \\(((?:${months}) \\d{4})\\)$`);

export type Release = {
  version: string;
  date: string;
  summary: string;
  sections: Partial<Record<ChangelogHeading, string[]>>;
};

export function parseChangelog(markdown: string): Release {
  const [title, summary, ...body] = markdown.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const match = title?.match(header);
  if (!match) throw new Error('expected a changelog header like # v1.2.3 (dec 2026)');
  if (!summary || /^[#-]/.test(summary)) throw new Error('expected a changelog summary');

  const sections: Release['sections'] = {};
  let items: string[] | undefined;
  for (const line of body) {
    const heading = changelogHeadings.find(name => line === `## ${name}`);
    if (heading && !sections[heading] && items?.length !== 0) {
      items = sections[heading] = [];
    } else if (items && line.startsWith('- ') && line.length > 2) {
      items.push(line.slice(2));
    } else {
      throw new Error(`invalid changelog section line: ${line}`);
    }
  }
  if (items?.length === 0) throw new Error('empty changelog section');
  return {version: match[1]!, date: match[2]!, summary, sections};
}

export function sortReleases(releases: Release[]): Release[] {
  return releases.toSorted((a, b) => {
    const left = a.version.slice(1).split('.').map(part => BigInt(part));
    const right = b.version.slice(1).split('.').map(part => BigInt(part));
    const index = left.findIndex((part, i) => part !== right[i]);
    return index === -1 ? 0 : left[index]! > right[index]! ? -1 : 1;
  });
}

function readLocalChangelogs(): Record<string, string> {
  const fs: typeof import('node:fs') = import.meta.require('node:fs');
  const dir = `${import.meta.dir}/../../docs/changelog`;
  return Object.fromEntries(fs.readdirSync(dir).filter(name => name.endsWith('.md'))
    .map(name => [name, fs.readFileSync(`${dir}/${name}`, 'utf8')]));
}

export function loadChangelog(): Release[] {
  // Bun reads the same source files directly. Vite embeds them in the offline app.
  const files = import.meta.dir ? readLocalChangelogs() :
    import.meta.glob<string>('../../docs/changelog/*.md', {query: '?raw', import: 'default', eager: true});
  return sortReleases(Object.entries(files).map(([path, markdown]) => {
    try {
      const release = parseChangelog(markdown);
      if (path.split('/').at(-1) !== `${release.version.replaceAll('.', '-')}.md`) {
        throw new Error(`filename does not match ${release.version}`);
      }
      return release;
    } catch (error) {
      throw new Error(`invalid changelog ${path}`, {cause: error});
    }
  }));
}
