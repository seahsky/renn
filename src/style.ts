import { camelCase, kebabCase, pascalCase, snakeCase } from 'change-case';

export type Style = 'kebab' | 'camel' | 'snake' | 'pascal';

export const STYLES: readonly Style[] = ['kebab', 'camel', 'snake', 'pascal'];

const FN: Record<Style, (input: string) => string> = {
  kebab: kebabCase,
  camel: camelCase,
  snake: snakeCase,
  pascal: pascalCase,
};

export function toStyle(name: string, style: Style): string {
  const out = FN[style](name);
  return out === '' ? name : out;
}
