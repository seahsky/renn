import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan, COMMON_IGNORE } from '../src/scan.js';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'renn-scan-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function setup(entries: Array<{ name: string; kind: 'dir' | 'file' | 'symlink-to-dir' }>) {
  // Create a real target dir outside `dir` for symlinks-to-dirs.
  const target = await mkdtemp(join(tmpdir(), 'renn-scan-symtarget-'));
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.kind === 'dir') await mkdir(p);
    else if (e.kind === 'file') await writeFile(p, '');
    else await symlink(target, p, 'dir');
  }
  return () => rm(target, { recursive: true, force: true });
}

describe('scan: filters and shape', () => {
  test('returns only directories, not files', async () => {
    await setup([
      { name: 'alpha', kind: 'dir' },
      { name: 'beta.txt', kind: 'file' },
      { name: 'gamma', kind: 'dir' },
    ]);
    const result = await scan(dir, { all: false });
    expect(result).toEqual(['alpha', 'gamma']);
  });

  test('skips symlinks-to-dirs by default', async () => {
    const cleanup = await setup([
      { name: 'real', kind: 'dir' },
      { name: 'link', kind: 'symlink-to-dir' },
    ]);
    try {
      const result = await scan(dir, { all: false });
      expect(result).toEqual(['real']);
    } finally {
      await cleanup();
    }
  });

  test('empty dir → empty array', async () => {
    const result = await scan(dir, { all: false });
    expect(result).toEqual([]);
  });
});

describe('scan: hidden folders', () => {
  test('hidden folders are skipped by default', async () => {
    await setup([
      { name: '.git', kind: 'dir' },
      { name: '.vscode', kind: 'dir' },
      { name: 'visible', kind: 'dir' },
    ]);
    const result = await scan(dir, { all: false });
    expect(result).toEqual(['visible']);
  });

  test('--all includes hidden folders', async () => {
    await setup([
      { name: '.git', kind: 'dir' },
      { name: 'visible', kind: 'dir' },
    ]);
    const result = await scan(dir, { all: true });
    expect(result).toEqual(['.git', 'visible']);
  });
});

describe('scan: common-ignore list', () => {
  test('common-ignore folders are skipped by default', async () => {
    const ignoreSample = ['node_modules', 'dist', 'build'];
    await setup([
      ...ignoreSample.map((name) => ({ name, kind: 'dir' as const })),
      { name: 'src', kind: 'dir' },
    ]);
    const result = await scan(dir, { all: false });
    expect(result).toEqual(['src']);
  });

  test('--all includes common-ignore folders', async () => {
    await setup([
      { name: 'node_modules', kind: 'dir' },
      { name: 'src', kind: 'dir' },
    ]);
    const result = await scan(dir, { all: true });
    expect(result).toEqual(['node_modules', 'src']);
  });

  test('COMMON_IGNORE list contains the documented entries', () => {
    expect(COMMON_IGNORE).toEqual([
      'node_modules', 'dist', 'build', 'coverage',
      '.next', '.turbo', '.cache', 'out',
    ]);
  });
});

describe('scan: stable sort', () => {
  test('returns results sorted by Intl.Collator (alphabetical, locale-aware)', async () => {
    await setup([
      { name: 'banana', kind: 'dir' },
      { name: 'apple', kind: 'dir' },
      { name: 'Cherry', kind: 'dir' },
    ]);
    const result = await scan(dir, { all: false });
    const expected = ['apple', 'banana', 'Cherry'].sort((a, b) =>
      new Intl.Collator().compare(a, b),
    );
    expect(result).toEqual(expected);
  });
});
