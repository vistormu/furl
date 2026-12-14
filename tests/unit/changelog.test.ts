import {describe, expect, test} from 'bun:test';
import {categoryHeadings, loadChangelog, parseChangelog, sortReleases} from '../../src/domain/changelog.ts';

const note = (version: string, sections = '## fixed\n- repaired playback.\n') =>
  `# ${version} (dec 2026)\n\na short summary.\n\n${sections}`;

describe('changelog', () => {
  test('parses release metadata and only includes present categories', () => {
    const source = note('v1.2.3', '## added\n\n- one item\n- another item\n\n## fixed\n- a fix\n');
    expect(parseChangelog(source.replaceAll('\n', '\r\n'))).toEqual({
      version: 'v1.2.3',
      date: 'dec 2026',
      summary: 'a short summary.',
      sections: {added: ['one item', 'another item'], fixed: ['a fix']},
    });
  });

  test('rejects invalid headers, missing summaries, and malformed categories', () => {
    expect(() => parseChangelog(note('v01.2.3'))).toThrow('header');
    expect(() => parseChangelog(note('v1.2.3').replace('dec 2026', 'foo 2026'))).toThrow('header');
    expect(() => parseChangelog('# v1.2.3 (dec 2026)\n\n## fixed\n- an item')).toThrow('summary');
    expect(() => parseChangelog(note('v1.2.3', '## fix\n- an item'))).toThrow('section');
    expect(() => parseChangelog(note('v1.2.3', '## fixed\n'))).toThrow('section');
    expect(() => parseChangelog(note('v1.2.3', '## fixed\n- one\n\n## fixed\n- two'))).toThrow('section');
  });

  test('maps issue categories to display headings', () => {
    expect(categoryHeadings).toEqual({add: 'added', improve: 'improved', change: 'changed', fix: 'fixed'});
  });

  test('sorts numerically within each semver component', () => {
    const versions = ['v1.9.4', 'v1.9.10', 'v2.0.0', 'v1.10.0', 'v0.30.0'];
    expect(sortReleases(versions.map(v => parseChangelog(note(v)))).map(r => r.version))
      .toEqual(['v2.0.0', 'v1.10.0', 'v1.9.10', 'v1.9.4', 'v0.30.0']);
  });

  test('all backfilled release notes load in newest-first order', () => {
    const backfilled = [
      'v0.6.3', 'v0.6.2', 'v0.6.1', 'v0.6.0', 'v0.5.1', 'v0.5.0',
      'v0.4.1', 'v0.4.0', 'v0.3.1', 'v0.3.0', 'v0.2.1',
    ];
    expect(loadChangelog().map(r => r.version).filter(version => backfilled.includes(version))).toEqual(backfilled);
  });
});
