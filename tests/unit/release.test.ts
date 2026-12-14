import {describe, expect, test} from 'bun:test';
import {chmodSync, copyFileSync, mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bumpPackageVersion, parseVersion, pinFurlVersion, scaffoldChangelog, validateRelease} from '../../scripts/release.ts';
import {parseChangelog} from '../../src/domain/changelog.ts';

const version = 'v0.7.0';
const notes = '# v0.7.0 (dec 2026)\n\na short summary.\n\n## added\n- a feature\n';
const pin = 'other_version: v1.2.3\nfurl_version: "v0.6.3"  # furl image\n';

describe('release file helpers', () => {
  test('validates canonical version tags', () => {
    expect(parseVersion(version)).toBe('0.7.0');
    for (const invalid of ['', '0.7.0', 'v0.7', 'v00.7.0', 'v0.7.0-beta', 'v0.7.0\n', 'v0.7.0/elsewhere']) {
      expect(() => parseVersion(invalid)).toThrow('expected a version');
    }
  });

  test('scaffolds done issues by category and candidate', () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'furl-release-issues-'));
    const issue = (name: string, category: string, status = 'done', candidate = version) =>
      writeFileSync(join(dir.path, name + '.md'),
        `# ${name}\n\nstatus: ${status}\ncategory: ${category}\n\nwanted: an improvement\n\ncandidate: ${candidate}\n`);
    issue('0051-change', 'change');
    issue('0052-add', 'add', 'done in v0.7.0');
    issue('0053-fix', 'fix');
    issue('0054-improve', 'improve');
    issue('0055-add', 'add');
    issue('0056-open', 'fix', 'open');
    issue('0057-other', 'fix', 'done', 'v0.7.1');
    const scaffold = scaffoldChangelog(dir.path, version, new Date('2026-12-01T00:00:00Z'));
    const release = parseChangelog(scaffold);
    expect(release.date).toBe('dec 2026');
    expect(Object.keys(release.sections)).toEqual(['added', 'improved', 'changed', 'fixed']);
    expect(release.sections).toEqual({
      added: ['0052-add', '0055-add'],
      improved: ['0054-improve'],
      changed: ['0051-change'],
      fixed: ['0053-fix'],
    });
    writeFileSync(join(dir.path, '0058-missing.md'), `# missing category\n\nstatus: done\n\ncandidate: ${version}\n`);
    expect(() => scaffoldChangelog(dir.path, version)).toThrow('0058-missing.md needs a category');
    expect(parseChangelog(scaffoldChangelog(dir.path, 'v0.7.1')).sections).toEqual({fixed: ['0057-other']});
  });

  test('bumps only the package version field', () => {
    const source = '{\n  "version": "0.6.3",\n  "nested": {"version": "1.2.3"}\n}\n';
    const bumped = bumpPackageVersion(source, version);
    expect(JSON.parse(bumped)).toEqual({version: '0.7.0', nested: {version: '1.2.3'}});
    expect(bumped.endsWith('\n')).toBe(true);
    expect(() => bumpPackageVersion('{}', version)).toThrow('version string');
  });

  test('pins the top-level YAML scalar and preserves comments and line endings', () => {
    expect(pinFurlVersion(pin, version)).toBe(pin.replace('v0.6.3', version));
    expect(pinFurlVersion("furl_version: 'v0.6.3'\r\nother: x\r\n", version))
      .toBe('furl_version: "v0.7.0"\r\nother: x\r\n');
    expect(() => pinFurlVersion('other:\n  furl_version: "v0.6.3"\n', version)).toThrow('top-level');
    expect(() => pinFurlVersion(pin + 'furl_version:\n', version)).toThrow('top-level');
  });
});

function git(repo: string, ...args: string[]): string {
  const result = Bun.spawnSync(['git', ...args], {cwd: repo});
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  return result.stdout.toString().trim();
}

function fixture(dir: string) {
  const repo = join(dir, 'furl');
  const remote = join(dir, 'origin.git');
  const homelab = join(dir, 'homelab test');
  mkdirSync(join(repo, 'docs/changelog'), {recursive: true});
  mkdirSync(join(homelab, 'ansible/group_vars'), {recursive: true});
  const pinPath = join(homelab, 'ansible/group_vars/all.yml');
  writeFileSync(pinPath, pin);
  const pkg = join(repo, 'package.json');
  writeFileSync(pkg, '{"version":"0.6.3"}\n');
  git(dir, 'init', '--bare', remote);
  git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Release Test');
  git(repo, 'config', 'user.email', 'release@example.test');
  git(repo, 'config', 'commit.gpgsign', 'false');
  git(repo, 'config', 'tag.gpgsign', 'false');
  git(repo, 'config', 'core.hooksPath', '/dev/null');
  git(repo, 'remote', 'add', 'origin', remote);
  return {repo, remote, homelab, pinPath, pkg, notePath: join(repo, 'docs/changelog/v0-7-0.md')};
}

function publishBase(repo: string) {
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'base');
  git(repo, 'push', '-u', 'origin', 'main');
}

test('release validation rejects invalid repo states and missing notes', () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'furl-release-validation-'));
  const {repo, remote, notePath} = fixture(dir.path);
  publishBase(repo);

  expect(() => validateRelease(repo, version)).toThrow('just release-notes v0.7.0');
  writeFileSync(notePath, notes);
  expect(() => validateRelease(repo, version)).toThrow('working tree has changes');
  git(repo, 'add', '.');
  git(repo, 'commit', '-m', 'notes');
  expect(() => validateRelease(repo, version)).toThrow('HEAD must match origin/main');
  git(repo, 'push', 'origin', 'main');
  const head = git(repo, 'rev-parse', 'HEAD');
  const oldHead = git(repo, 'rev-parse', 'HEAD^');
  git(remote, 'update-ref', 'refs/heads/main', oldHead);
  expect(() => validateRelease(repo, version)).toThrow('HEAD must match main on origin');
  git(remote, 'update-ref', 'refs/heads/main', head);

  git(repo, 'switch', '-c', 'work');
  expect(() => validateRelease(repo, version)).toThrow('release from main');
  git(repo, 'switch', 'main');
  git(remote, 'update-ref', `refs/tags/${version}`, head);
  expect(() => validateRelease(repo, version)).toThrow('already exists on origin');
  git(remote, 'update-ref', '-d', `refs/tags/${version}`);
  expect(validateRelease(repo, version)).toBe(notePath);
  git(repo, 'tag', version);
  expect(() => validateRelease(repo, version)).toThrow('already exists');
});

test('release validation rejects a committed scaffold summary', () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'furl-release-summary-'));
  const {repo, notePath} = fixture(dir.path);
  const issues = join(repo, 'docs/issues');
  mkdirSync(issues);
  writeFileSync(notePath, scaffoldChangelog(issues, version));
  publishBase(repo);
  expect(() => validateRelease(repo, version)).toThrow('replace the placeholder summary in docs/changelog/v0-7-0.md');
});

test('dry run preserves state and release publishes and pins in isolated repositories', () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'furl-release-cli-'));
  const {repo, remote, homelab, pinPath, pkg, notePath} = fixture(dir.path);
  for (const file of ['scripts/release.ts', 'src/domain/changelog.ts']) {
    mkdirSync(join(repo, file, '..'), {recursive: true});
    copyFileSync(join(import.meta.dir, '../..', file), join(repo, file));
  }
  writeFileSync(notePath, notes);
  const checkFile = join(repo, 'justfile');
  const failedChecks = 'typecheck:\n    @exit 1\ntest:\n    @true\nbuild:\n    @true\n';
  const passingChecks = failedChecks.replace('exit 1', 'true');
  writeFileSync(checkFile, failedChecks);
  const binDir = join(dir.path, 'bin');
  mkdirSync(binDir);
  const stubJust = join(binDir, 'just');
  writeFileSync(stubJust, '#!/bin/sh\nif [ "$1" = "typecheck" ] && grep -q "exit 1" justfile; then exit 1; fi\nexit 0\n');
  chmodSync(stubJust, 0o755);
  publishBase(repo);
  const head = git(repo, 'rev-parse', 'HEAD');
  const originalPackage = readFileSync(pkg, 'utf8');
  const run = (...args: string[]) => Bun.spawnSync([
    process.execPath, 'scripts/release.ts', version, '--homelab-dir', homelab, ...args,
  ], {cwd: repo, env: {...process.env, PATH: `${binDir}:${process.env.PATH ?? ''}`}});

  const dryRun = run('--dry-run');
  expect(dryRun.stderr.toString()).toBe('');
  expect(dryRun.exitCode).toBe(0);
  expect(dryRun.stdout.toString()).toContain('run just typecheck');
  expect(readFileSync(pkg, 'utf8')).toBe(originalPackage);
  expect(readFileSync(pinPath, 'utf8')).toBe(pin);
  expect(git(repo, 'rev-parse', 'HEAD')).toBe(head);
  expect(git(repo, 'tag', '--list')).toBe('');

  const failed = run();
  expect(failed.exitCode).toBe(1);
  expect(failed.stderr.toString()).toContain('just typecheck failed');
  expect(git(repo, 'status', '--porcelain')).toBe('');
  expect(git(repo, 'rev-parse', 'HEAD')).toBe(head);
  expect(readFileSync(pinPath, 'utf8')).toBe(pin);

  writeFileSync(checkFile, passingChecks);
  git(repo, 'add', 'justfile');
  git(repo, 'commit', '-m', 'make checks pass');
  git(repo, 'push', 'origin', 'main');
  const published = run();
  expect(published.stderr.toString()).toBe('');
  expect(published.exitCode).toBe(0);
  expect(published.stdout.toString()).toContain('commit and deploy homelab');
  expect(JSON.parse(readFileSync(pkg, 'utf8')).version).toBe('0.7.0');
  expect(readFileSync(pinPath, 'utf8')).toBe(pin.replace('v0.6.3', version));
  expect(git(remote, 'cat-file', '-t', version)).toBe('tag');
  expect(git(remote, 'rev-parse', `${version}^{}`)).toBe(git(remote, 'rev-parse', 'main'));
  expect(git(repo, 'log', '-1', '--format=%s')).toBe(`chore: release ${version}`);
  expect(git(repo, 'status', '--porcelain')).toBe('');
}, 15_000);
