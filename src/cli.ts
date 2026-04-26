#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { stdout, stderr, stdin, exit, cwd } from 'node:process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scan } from './scan.js';
import { plan, type Entry } from './plan.js';
import { STYLES, type Style } from './style.js';
import { confirm } from './prompt.js';
import { apply } from './apply.js';

const USAGE = `Usage: renn [options]

Renames every direct-child folder in the current working directory to a
chosen casing style.

Options:
  --style=<name>   Target style: kebab (default), camel, snake, pascal
  --all            Include hidden folders and the common-ignore list
                   (node_modules, dist, build, coverage, .next, .turbo,
                   .cache, out)
  -h, --help       Show this help and exit
  -v, --version    Show version and exit
`;

const COLOR = stdout.isTTY ? {
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
} : {
  dim: (s: string) => s,
  yellow: (s: string) => s,
  green: (s: string) => s,
  red: (s: string) => s,
};

async function getVersion(): Promise<string> {
  const here = dirname(fileURLToPath(import.meta.url));
  // dist/cli.js → ../package.json
  const pkgPath = join(here, '..', 'package.json');
  const raw = await readFile(pkgPath, 'utf8');
  return (JSON.parse(raw) as { version: string }).version;
}

function isStyle(s: string): s is Style {
  return (STYLES as readonly string[]).includes(s);
}

function renderPlan(entries: Entry[]): string {
  const fromWidth = Math.max(...entries.map((e) => e.from.length));
  const lines = [`Plan (${entries.length} change${entries.length === 1 ? '' : 's'}):`];
  for (const e of entries) {
    const tag = e.collided ? COLOR.dim(' (collision: suffixed)') : '';
    const arrow = COLOR.dim('→');
    const to = e.collided ? COLOR.yellow(e.to) : e.to;
    lines.push(`  ${e.from.padEnd(fromWidth)}  ${arrow} ${to}${tag}`);
  }
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      options: {
        style: { type: 'string' },
        all: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
      strict: true,
      allowPositionals: false,
    });
  } catch (err) {
    stderr.write(`renn: ${(err as Error).message}\n`);
    stderr.write(USAGE);
    return 2;
  }

  const { values } = parsed;

  if (values.help) {
    stdout.write(USAGE);
    return 0;
  }
  if (values.version) {
    stdout.write(`${await getVersion()}\n`);
    return 0;
  }

  const styleArg = values.style ?? 'kebab';
  if (!isStyle(styleArg)) {
    stderr.write(
      `renn: unknown style '${styleArg}'. Supported: ${STYLES.join(', ')}\n`,
    );
    return 2;
  }
  const style: Style = styleArg;

  const all = values.all === true;

  let names: string[];
  try {
    names = await scan(cwd(), { all });
  } catch (err) {
    stderr.write(`renn: cannot read directory: ${(err as Error).message}\n`);
    return 1;
  }

  const entries = plan(names, style);

  if (entries.length === 0) {
    stdout.write('Nothing to rename.\n');
    return 0;
  }

  stdout.write(renderPlan(entries));

  // If stdin is not a TTY (e.g. piped, or no terminal), still allow reading
  // the answer line. Only exit early without prompting if stdin is closed.
  if (!stdin.readable) {
    stderr.write('renn: stdin is not readable; aborting.\n');
    return 1;
  }

  const ok = await confirm('  Proceed? [y/N] ');
  if (!ok) return 0;

  try {
    await apply(cwd(), entries, (from, to) => {
      stdout.write(`  ${COLOR.green('renamed')} ${from} ${COLOR.dim('→')} ${to}\n`);
    });
  } catch (err) {
    stderr.write(`renn: ${COLOR.red((err as Error).message)}\n`);
    return 1;
  }

  return 0;
}

main().then(
  (code) => exit(code),
  (err) => {
    stderr.write(`renn: ${(err as Error).stack ?? err}\n`);
    exit(1);
  },
);
