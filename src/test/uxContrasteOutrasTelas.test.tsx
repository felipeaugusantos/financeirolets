import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'test' ? [] : files(join(dir, e.name))) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);

describe('texto amarelo e rosa em todas as telas', () => {
  it('usa as cores de texto; a cor da marca fica só em ícones', () => {
    const restantes = files('src').flatMap((file) => readFileSync(file, 'utf8').split('\n').flatMap((line, i) => {
      // Cada texto entre aspas é uma lista de classes; com altura e largura fixas é um ícone.
      const classes = line.match(/(["'`])(?:(?!\1).)*\1/g) ?? [];
      const emTexto = classes.some((c) => /text-(warning|primary)(?![-\w])/.test(c) && !(/\bh-[\d.]+/.test(c) && /\bw-[\d.]+/.test(c)));
      // Exceção: caixa que só envolve um ícone.
      return emTexto && !line.includes('<BookOpen') ? [`${file}:${i + 1}`] : [];
    }));
    expect(restantes).toEqual([]);
  });
});
