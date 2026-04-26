import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Entry } from './plan.js';

const TMP_PREFIX = '.renn-tmp-';

function tmpName(): string {
  return TMP_PREFIX + randomBytes(4).toString('hex');
}

export interface ApplyError extends Error {
  failedFrom: string;
  failedTo: string;
  succeeded: Array<{ from: string; to: string }>;
}

export async function apply(
  cwd: string,
  entries: Entry[],
  onRenamed?: (from: string, to: string) => void,
): Promise<void> {
  // Phase 1: from → tmp. Tracks (originalFrom, tmpName, finalTo).
  const staged: Array<{ from: string; tmp: string; to: string }> = [];

  for (const entry of entries) {
    const tmp = tmpName();
    try {
      await rename(join(cwd, entry.from), join(cwd, tmp));
      staged.push({ from: entry.from, tmp, to: entry.to });
    } catch (cause) {
      const err = new Error(
        `Failed to stage '${entry.from}' → tmp during phase 1: ${(cause as Error).message}`,
      ) as ApplyError;
      err.failedFrom = entry.from;
      err.failedTo = entry.to;
      err.succeeded = staged.map((s) => ({ from: s.from, to: s.tmp }));
      throw err;
    }
  }

  // Phase 2: tmp → to.
  const committed: Array<{ from: string; to: string }> = [];
  for (const s of staged) {
    try {
      await rename(join(cwd, s.tmp), join(cwd, s.to));
      committed.push({ from: s.from, to: s.to });
      onRenamed?.(s.from, s.to);
    } catch (cause) {
      const err = new Error(
        `Failed to commit '${s.from}' → '${s.to}' during phase 2: ${(cause as Error).message}`,
      ) as ApplyError;
      err.failedFrom = s.from;
      err.failedTo = s.to;
      err.succeeded = committed;
      throw err;
    }
  }
}
