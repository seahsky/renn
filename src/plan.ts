import { toStyle, type Style } from './style.js';

export interface Entry {
  from: string;
  to: string;
  collided: boolean;
}

export function plan(names: string[], style: Style): Entry[] {
  const desired = names.map((from) => ({ from, desiredTo: toStyle(from, style) }));

  // Seed taken with names that are no-ops (they keep their current name).
  const taken = new Set<string>();
  for (const { from, desiredTo } of desired) {
    if (from === desiredTo) taken.add(from);
  }

  const out: Entry[] = [];
  for (const { from, desiredTo } of desired) {
    if (from === desiredTo) continue;

    if (!taken.has(desiredTo)) {
      taken.add(desiredTo);
      out.push({ from, to: desiredTo, collided: false });
      continue;
    }

    let n = 2;
    let candidate = `${desiredTo}-${n}`;
    while (taken.has(candidate)) {
      n += 1;
      candidate = `${desiredTo}-${n}`;
    }
    taken.add(candidate);
    out.push({ from, to: candidate, collided: true });
  }

  return out;
}
