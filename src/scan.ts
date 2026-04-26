import { readdir } from 'node:fs/promises';

export const COMMON_IGNORE = [
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.turbo',
  '.cache',
  'out',
] as const;

const COMMON_IGNORE_SET = new Set<string>(COMMON_IGNORE);
const COLLATOR = new Intl.Collator();

export async function scan(cwd: string, opts: { all: boolean }): Promise<string[]> {
  const entries = await readdir(cwd, { withFileTypes: true });
  const out: string[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue; // also skips symlinks-to-dirs
    if (!opts.all) {
      if (entry.name.startsWith('.')) continue;
      if (COMMON_IGNORE_SET.has(entry.name)) continue;
    }
    out.push(entry.name);
  }

  out.sort((a, b) => COLLATOR.compare(a, b));
  return out;
}
