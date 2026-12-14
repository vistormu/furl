import {accessSync, constants, existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {
  categoryHeadings, changelogHeadings, parseChangelog, releaseVersionPattern, type IssueCategory,
} from '../src/domain/changelog.ts';

const versionPattern = new RegExp(`^${releaseVersionPattern}$`);
const defaultHomelab = '/Users/vistor/piwa/hall/homelab';
const summaryPlaceholder = 'replace this line with a one-sentence release summary.';

export function parseVersion(version: string): string {
  if (version !== version.trim() || !versionPattern.test(version)) {
    throw new Error(`expected a version like v0.7.0 (got ${JSON.stringify(version)})`);
  }
  return version.slice(1);
}

function changelogPath(repo: string, version: string): string {
  parseVersion(version);
  return join(repo, 'docs', 'changelog', `${version.replaceAll('.', '-')}.md`);
}

export function scaffoldChangelog(issuesDir: string, version: string, date = new Date()): string {
  parseVersion(version);
  const stamp = new Intl.DateTimeFormat('en', {month: 'short', year: 'numeric', timeZone: 'UTC'})
    .format(date).toLowerCase();
  const lines = [`# ${version} (${stamp})`, '', summaryPlaceholder];
  const groups = new Map<string, string[]>();
  for (const name of readdirSync(issuesDir).filter(name => /^\d{4}-.+\.md$/.test(name)).sort()) {
    const [title, status, ...body] = readFileSync(join(issuesDir, name), 'utf8')
      .split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (!/^status: done(?:$| in )/.test(status ?? '') || body.at(-1) !== `candidate: ${version}`) continue;

    const issueCategory = body[0]?.match(/^category: (add|improve|change|fix)$/)?.[1] as IssueCategory | undefined;
    if (!issueCategory) throw new Error(`${name} needs a category: add, improve, change or fix`);
    if (!title?.startsWith('# ')) throw new Error(`${name} needs a title`);
    const heading = categoryHeadings[issueCategory];
    const entries = groups.get(heading) ?? [];
    entries.push(`- ${title.slice(2)}`);
    groups.set(heading, entries);
  }
  for (const heading of changelogHeadings) {
    const entries = groups.get(heading);
    if (entries) lines.push('', `## ${heading}`, ...entries);
  }
  return lines.join('\n') + '\n';
}

export function bumpPackageVersion(source: string, version: string): string {
  const numericVersion = parseVersion(version);
  const pkg = JSON.parse(source);
  if (typeof pkg?.version !== 'string') throw new Error('package.json must have a version string');
  pkg.version = numericVersion;
  const indent = source.match(/\r?\n([ \t]+)"/)?.[1];
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const trailingNewline = source.endsWith('\n') ? newline : '';
  return JSON.stringify(pkg, null, indent).replaceAll('\n', newline) + trailingNewline;
}

export function pinFurlVersion(source: string, version: string): string {
  parseVersion(version);
  const pin = /^(furl_version:[ \t]*)(?:"[^"\r\n]+"|'[^'\r\n]+'|v[\d.]+)([ \t]*(?:#[^\r\n]*)?)$/m;
  if ([...source.matchAll(/^furl_version:/gm)].length !== 1 || !pin.test(source)) {
    throw new Error('expected one top-level furl_version scalar in ansible/group_vars/all.yml');
  }
  return source.replace(pin, (_line, key, comment) => `${key}"${version}"${comment}`);
}

function git(repo: string, args: string[], allowedExitCodes = [0]): string {
  const result = Bun.spawnSync(['git', ...args], {cwd: repo});
  if (!allowedExitCodes.includes(result.exitCode)) {
    throw new Error(`git ${args[0]} failed: ${result.stderr.toString().trim() || result.stdout.toString().trim()}`);
  }
  return result.stdout.toString().trim();
}

export function validateRelease(repo: string, version: string): string {
  const notes = changelogPath(repo, version);
  if (git(repo, ['branch', '--show-current']) !== 'main') throw new Error('release from main');
  if (git(repo, ['status', '--porcelain'])) throw new Error('the working tree has changes: commit them first');
  const head = git(repo, ['rev-parse', 'HEAD']);
  if (head !== git(repo, ['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main'], [0, 1])) {
    throw new Error('HEAD must match origin/main: sync main with origin first');
  }
  const tag = `refs/tags/${version}`;
  if (git(repo, ['rev-parse', '--verify', '--quiet', tag], [0, 1])) throw new Error(`tag ${version} already exists`);
  if (!existsSync(notes)) throw new Error(`missing ${relative(repo, notes)}. run just release-notes ${version}, then edit and commit it`);
  const release = parseChangelog(readFileSync(notes, 'utf8'));
  if (release.version !== version) throw new Error(`expected ${version} in ${relative(repo, notes)}`);
  if (release.summary === summaryPlaceholder) {
    throw new Error(`replace the placeholder summary in ${relative(repo, notes)}, then commit the edit`);
  }

  // A read-only remote check keeps dry runs from fetching refs into this repository.
  const refs = new Map(git(repo, ['ls-remote', '--refs', 'origin', 'refs/heads/main', tag])
    .split('\n').map(line => {
      const [oid, ref] = line.split('\t');
      return [ref, oid];
    }));
  if (refs.has(tag)) throw new Error(`tag ${version} already exists on origin`);
  if (refs.get('refs/heads/main') !== head) throw new Error('HEAD must match main on origin: sync main with origin first');
  return notes;
}

function release(repo: string, version: string, homelabDir: string, dryRun: boolean) {
  const notes = validateRelease(repo, version);
  const packagePath = join(repo, 'package.json');
  const originalPackage = readFileSync(packagePath, 'utf8');
  const bumpedPackage = bumpPackageVersion(originalPackage, version);
  const pinPath = resolve(homelabDir, 'ansible/group_vars/all.yml');
  pinFurlVersion(readFileSync(pinPath, 'utf8'), version);
  accessSync(pinPath, constants.W_OK);
  const checks = ['typecheck', 'test', 'build'];

  if (dryRun) {
    console.log([
      `dry run for ${version}`,
      `bump package.json to ${parseVersion(version)}`,
      ...checks.map(check => `run just ${check}`),
      `commit chore: release ${version} and create annotated tag ${version}`,
      `push main and ${version} to origin`,
      `pin furl_version in ${pinPath}`,
    ].join('\n'));
    return;
  }

  writeFileSync(packagePath, bumpedPackage);
  try {
    for (const check of checks) {
      const result = Bun.spawnSync(['just', check], {cwd: repo, stdout: 'inherit', stderr: 'inherit'});
      if (result.exitCode !== 0) throw new Error(`just ${check} failed`);
    }
  } catch (error) {
    if (readFileSync(packagePath, 'utf8') === bumpedPackage) writeFileSync(packagePath, originalPackage);
    throw error;
  }

  git(repo, ['add', '--', 'package.json', relative(repo, notes)]);
  git(repo, ['commit', '-m', `chore: release ${version}`, '--', 'package.json', relative(repo, notes)]);
  git(repo, ['tag', '-a', version, '-m', `furl ${version}`]);
  try {
    git(repo, ['push', '--atomic', 'origin', 'refs/heads/main', `refs/tags/${version}`]);
  } catch (error) {
    console.error([
      'if origin still has the previous main and no release tag, undo the local release and keep the bump staged:',
      `  git tag -d ${version}`,
      '  git reset --soft HEAD~1',
    ].join('\n'));
    throw error;
  }
  try {
    writeFileSync(pinPath, pinFurlVersion(readFileSync(pinPath, 'utf8'), version));
  } catch (error) {
    throw new Error(`${version} was pushed. set furl_version in ${pinPath} manually: ${(error as Error).message}`);
  }
  console.log(`pushed ${version} and pinned ${pinPath}`);
  console.log('commit and deploy homelab once GitHub Actions finishes building the image.');
}

function main(args: string[]) {
  const repo = resolve(import.meta.dir, '..');
  if (args[0] === '--notes') {
    const version = args[1] ?? '';
    if (args.length > 2) throw new Error('usage: just release-notes vX.Y.Z');
    const notes = changelogPath(repo, version);
    writeFileSync(notes, scaffoldChangelog(join(repo, 'docs/issues'), version), {flag: 'wx'});
    console.log(`wrote ${relative(repo, notes)}. edit the summary and entries, then commit the file.`);
    return;
  }
  let version = '';
  let dryRun = false;
  let homelabDir = process.env.HOMELAB_DIR || defaultHomelab;
  const options = args.values();
  for (const arg of options) {
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--homelab-dir') {
      const path = options.next().value;
      if (!path || path.startsWith('--')) throw new Error('--homelab-dir needs a path');
      homelabDir = path;
    } else if (arg) {
      if (version || arg.startsWith('--')) throw new Error(`unexpected argument: ${arg}`);
      version = arg;
    }
  }
  if (!version) {
    const last = git(repo, ['describe', '--tags', '--abbrev=0', '--match', 'v*'], [0, 128]) || 'none';
    console.log(`last release: ${last}. release one with: just release vX.Y.Z`);
    return;
  }
  release(repo, version, homelabDir, dryRun);
}

if (import.meta.main) {
  try {
    main(Bun.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
