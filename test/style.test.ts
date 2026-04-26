import { describe, expect, test } from 'vitest';
import { toStyle, type Style } from '../src/style.js';

const cases: Array<{ input: string; kebab: string; camel: string; snake: string; pascal: string }> = [
  { input: 'HTTPServer',  kebab: 'http-server', camel: 'httpServer', snake: 'http_server', pascal: 'HttpServer' },
  { input: 'foo_bar',     kebab: 'foo-bar',     camel: 'fooBar',     snake: 'foo_bar',     pascal: 'FooBar' },
  { input: 'foo-bar',     kebab: 'foo-bar',     camel: 'fooBar',     snake: 'foo_bar',     pascal: 'FooBar' },
  { input: 'fooBar',      kebab: 'foo-bar',     camel: 'fooBar',     snake: 'foo_bar',     pascal: 'FooBar' },
  { input: 'FooBar',      kebab: 'foo-bar',     camel: 'fooBar',     snake: 'foo_bar',     pascal: 'FooBar' },
  { input: 'foo bar',     kebab: 'foo-bar',     camel: 'fooBar',     snake: 'foo_bar',     pascal: 'FooBar' },
  { input: 'foo.bar.v2',  kebab: 'foo-bar-v2',  camel: 'fooBarV2',   snake: 'foo_bar_v2',  pascal: 'FooBarV2' },
  { input: 'foo_v2',      kebab: 'foo-v2',      camel: 'fooV2',      snake: 'foo_v2',      pascal: 'FooV2' },
  { input: '已经',         kebab: '已经',         camel: '已经',         snake: '已经',         pascal: '已经' },
];

describe('toStyle golden table', () => {
  for (const c of cases) {
    test(`${JSON.stringify(c.input)} → kebab`,  () => expect(toStyle(c.input, 'kebab')).toBe(c.kebab));
    test(`${JSON.stringify(c.input)} → camel`,  () => expect(toStyle(c.input, 'camel')).toBe(c.camel));
    test(`${JSON.stringify(c.input)} → snake`,  () => expect(toStyle(c.input, 'snake')).toBe(c.snake));
    test(`${JSON.stringify(c.input)} → pascal`, () => expect(toStyle(c.input, 'pascal')).toBe(c.pascal));
  }
});

describe('toStyle pass-through when result reduces to empty', () => {
  // change-case strips '___' and '   ' to ''. We keep the original name to avoid
  // creating empty target names.
  const empties = ['___', '   ', '---', '...'];
  const styles: Style[] = ['kebab', 'camel', 'snake', 'pascal'];
  for (const input of empties) {
    for (const style of styles) {
      test(`${JSON.stringify(input)} via ${style} stays as input`, () => {
        expect(toStyle(input, style)).toBe(input);
      });
    }
  }
});

describe('toStyle leading/trailing separators', () => {
  test('strips surrounding dashes for kebab', () => {
    expect(toStyle('-foo-', 'kebab')).toBe('foo');
  });
});
