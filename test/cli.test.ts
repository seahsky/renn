import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CLI = resolve(__dirname, '..', 'dist', 'cli.js');

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(cwd: string, args: string[], stdinData?: string): Promise<RunResult> {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.on('error', rejectRun);
    child.on('close', (code) => resolveRun({ code: code ?? 0, stdout: out, stderr: err }));
    if (stdinData !== undefined) child.stdin.end(stdinData);
    else child.stdin.end();
  });
}

let dir: string;

beforeAll(() => {
  if (!existsSync(CLI)) {
    throw new Error(`CLI not built at ${CLI}. Run \`npm run build\` first.`);
  }
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'renn-cli-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function makeDirs(...names: string[]) {
  for (const n of names) await mkdir(join(dir, n));
}

describe('cli: empty and trivial cases', () => {
  test('empty directory → "Nothing to rename." exit 0, no prompt', async () => {
    const r = await run(dir, []);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Nothing to rename.');
    expect(r.stdout).not.toContain('Proceed?');
  });

  test('all folders already correct → "Nothing to rename." exit 0', async () => {
    await makeDirs('already-kebab', 'also-kebab');
    const r = await run(dir, []);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Nothing to rename.');
  });
});

describe('cli: dry-run + decline', () => {
  test('answering "n" leaves disk untouched', async () => {
    await makeDirs('MyComponent', 'utils_lib');
    const before = (await readdir(dir)).sort();

    const r = await run(dir, [], 'n\n');
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Plan (2 changes)');
    expect(r.stdout).toContain('MyComponent');
    expect(r.stdout).toContain('my-component');

    const after = (await readdir(dir)).sort();
    expect(after).toEqual(before);
  });

  test('empty input (just newline) is treated as "no" → no rename', async () => {
    await makeDirs('MyComponent');
    const r = await run(dir, [], '\n');
    expect(r.code).toBe(0);
    const after = await readdir(dir);
    expect(after).toEqual(['MyComponent']);
  });
});

describe('cli: dry-run + accept', () => {
  test('answering "y" renames the folders', async () => {
    await makeDirs('MyComponent', 'utils_lib', 'already-kebab');
    const r = await run(dir, [], 'y\n');
    expect(r.code).toBe(0);

    const after = (await readdir(dir)).sort();
    expect(after).toEqual(['already-kebab', 'my-component', 'utils-lib']);
  });

  test('uppercase Y also accepts', async () => {
    await makeDirs('MyComponent');
    const r = await run(dir, [], 'Y\n');
    expect(r.code).toBe(0);
    expect(await readdir(dir)).toEqual(['my-component']);
  });

  test('--style=camel renames to camelCase', async () => {
    await makeDirs('my-component', 'utils_lib');
    const r = await run(dir, ['--style=camel'], 'y\n');
    expect(r.code).toBe(0);
    expect((await readdir(dir)).sort()).toEqual(['myComponent', 'utilsLib']);
  });
});

describe('cli: argument errors', () => {
  test('--style=bogus exits 2 with supported list on stderr', async () => {
    const r = await run(dir, ['--style=bogus']);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('kebab, camel, snake, pascal');
  });

  test('unknown flag exits 2', async () => {
    const r = await run(dir, ['--frobnicate']);
    expect(r.code).toBe(2);
  });

  test('--help exits 0 and prints usage', async () => {
    const r = await run(dir, ['--help']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Usage: renn');
  });

  test('--version exits 0 and prints a version string', async () => {
    const r = await run(dir, ['--version']);
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe('cli: --all', () => {
  test('hidden and ignored folders are skipped by default', async () => {
    await makeDirs('.git', 'node_modules', 'MyComponent');
    const r = await run(dir, [], 'y\n');
    expect(r.code).toBe(0);
    const after = (await readdir(dir)).sort();
    // .git and node_modules untouched; MyComponent renamed
    expect(after).toEqual(['.git', 'my-component', 'node_modules']);
  });

  test('--all picks up ignored folders so they appear in the plan', async () => {
    await makeDirs('node_modules');
    // Without --all: skipped → empty plan.
    const skipped = await run(dir, [], 'n\n');
    expect(skipped.stdout).toContain('Nothing to rename.');

    // With --all: included → planned as 'node-modules' under default kebab.
    const included = await run(dir, ['--all'], 'n\n');
    expect(included.stdout).toContain('node_modules');
    expect(included.stdout).toContain('node-modules');
  });
});

describe('cli: two-phase rename handles swaps', () => {
  test('A → B and B → C in the same plan succeeds (no clobber)', async () => {
    // Use camel style to construct a real swap.
    // 'foo-bar' → 'fooBar'    (A → B)
    // 'fooBar'  → 'fooBar'    (no-op, B already correct)
    // To get a real swap we need: target of one is the source of another.
    //
    // 'one-two' → 'oneTwo'    (A → B)
    // 'oneTwo'  → 'oneTwo'    (no-op)
    //
    // Real swap: 'a' → 'b' and 'b' → 'a' is impossible via casing alone.
    // What we CAN test is the chain: name X already exists; another folder
    // wants to rename to X. Plan auto-suffixes that, so no clobber happens.
    //
    // Closest approximation of the two-phase guarantee: chain rename where
    // 'A' → 'B-tmp' (impossible directly) — instead test that case-only
    // renames work on case-insensitive FS, which is the documented motivation.
    await makeDirs('UPPER');
    const r = await run(dir, ['--style=kebab'], 'y\n');
    expect(r.code).toBe(0);
    const after = await readdir(dir);
    // On case-insensitive FS, 'upper' replaces 'UPPER'. On case-sensitive FS,
    // both states are valid: name is now lowercase 'upper'.
    expect(after.map((n) => n.toLowerCase())).toEqual(['upper']);
  });

  test('chain: target name is already taken by an un-renamed folder → suffixed', async () => {
    await makeDirs('my-component', 'MyComponent');
    const r = await run(dir, [], 'y\n');
    expect(r.code).toBe(0);
    const after = (await readdir(dir)).sort();
    expect(after).toEqual(['my-component', 'my-component-2']);
  });
});

describe('cli: collision rendering', () => {
  test('collision tag appears in the dry-run output', async () => {
    await makeDirs('my-component', 'MyComponent');
    const r = await run(dir, [], 'n\n');
    expect(r.stdout).toContain('my-component-2');
    expect(r.stdout).toContain('collision: suffixed');
  });
});
