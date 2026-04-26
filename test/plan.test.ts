import { describe, expect, test } from 'vitest';
import { plan } from '../src/plan.js';

describe('plan: basic', () => {
  test('empty input → empty plan', () => {
    expect(plan([], 'kebab')).toEqual([]);
  });

  test('single no-op is dropped', () => {
    expect(plan(['already-kebab'], 'kebab')).toEqual([]);
  });

  test('single rename', () => {
    expect(plan(['MyComponent'], 'kebab')).toEqual([
      { from: 'MyComponent', to: 'my-component', collided: false },
    ]);
  });

  test('mixed no-op + rename drops the no-op only', () => {
    expect(plan(['already-kebab', 'MyComponent'], 'kebab')).toEqual([
      { from: 'MyComponent', to: 'my-component', collided: false },
    ]);
  });
});

describe('plan: collisions', () => {
  test('two folders normalizing to same target → second is suffixed -2', () => {
    expect(plan(['MyComponent', 'my_component'], 'kebab')).toEqual([
      { from: 'MyComponent',  to: 'my-component',   collided: false },
      { from: 'my_component', to: 'my-component-2', collided: true },
    ]);
  });

  test('target collides with an un-renamed (no-op) folder → suffixed', () => {
    // 'my-component' is already kebab → no-op (taken). 'MyComponent' wants 'my-component'.
    expect(plan(['my-component', 'MyComponent'], 'kebab')).toEqual([
      { from: 'MyComponent', to: 'my-component-2', collided: true },
    ]);
  });

  test('cascade: my-component, my-component-2 already exist; new claimant uses -3', () => {
    expect(plan(['my-component', 'my-component-2', 'MyComponent'], 'kebab')).toEqual([
      { from: 'MyComponent', to: 'my-component-3', collided: true },
    ]);
  });

  test('three colliders → -2, -3', () => {
    expect(plan(['MyComponent', 'my_component', 'MY-COMPONENT'], 'kebab')).toEqual([
      { from: 'MyComponent',   to: 'my-component',   collided: false },
      { from: 'my_component',  to: 'my-component-2', collided: true },
      { from: 'MY-COMPONENT',  to: 'my-component-3', collided: true },
    ]);
  });
});

describe('plan: input order determinism', () => {
  test('reversing input order changes which folder gets the unsuffixed name', () => {
    const a = plan(['MyComponent', 'my_component'], 'kebab');
    const b = plan(['my_component', 'MyComponent'], 'kebab');
    expect(a[0]!.from).toBe('MyComponent');
    expect(b[0]!.from).toBe('my_component');
  });
});

describe('plan: all four styles on the same input', () => {
  const input = ['HTTPServer', 'utils_lib', 'OldFolder'];
  test('kebab', () => {
    expect(plan(input, 'kebab')).toEqual([
      { from: 'HTTPServer', to: 'http-server', collided: false },
      { from: 'utils_lib',  to: 'utils-lib',   collided: false },
      { from: 'OldFolder',  to: 'old-folder',  collided: false },
    ]);
  });
  test('camel', () => {
    expect(plan(input, 'camel')).toEqual([
      { from: 'HTTPServer', to: 'httpServer', collided: false },
      { from: 'utils_lib',  to: 'utilsLib',   collided: false },
      { from: 'OldFolder',  to: 'oldFolder',  collided: false },
    ]);
  });
  test('snake', () => {
    expect(plan(input, 'snake')).toEqual([
      { from: 'HTTPServer', to: 'http_server', collided: false },
      { from: 'utils_lib',  to: 'utils_lib',   collided: false },
      { from: 'OldFolder',  to: 'old_folder',  collided: false },
    ].filter(e => e.from !== e.to));
  });
  test('pascal', () => {
    expect(plan(input, 'pascal')).toEqual([
      { from: 'HTTPServer', to: 'HttpServer', collided: false },
      { from: 'utils_lib',  to: 'UtilsLib',   collided: false },
      { from: 'OldFolder',  to: 'OldFolder',  collided: false },
    ].filter(e => e.from !== e.to));
  });
});

describe('plan: case-only rename is preserved', () => {
  // On a case-insensitive FS, 'MyFolder' → 'myfolder' (kebab) is a real rename
  // even though the strings differ only in case. The plan must include it.
  test('MYFOLDER → myfolder via kebab', () => {
    expect(plan(['MYFOLDER'], 'kebab')).toEqual([
      { from: 'MYFOLDER', to: 'myfolder', collided: false },
    ]);
  });
});
