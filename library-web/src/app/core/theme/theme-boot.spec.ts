// @ts-expect-error : pas de @types/node dans ce projet ; le lanceur Vitest s'exécute sous Node
import { readFileSync } from 'node:fs';

// Les imports « ?raw » échouent pour .html/.scss avec le builder Angular : lecture directe (cwd = library-web).
const readFile = (path: string): string => readFileSync(path, 'utf-8') as string;

/** Pas de flash : le thème est appliqué avant le premier rendu, et les styles globaux suivent le thème. */
describe('thème : démarrage sans flash', () => {
  const html = readFile('src/index.html');
  const styles = readFile('src/styles.scss');

  function inlineScripts(): string[] {
    return Array.from(html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)).map(
      (m) => m[1],
    );
  }

  it('index.html contient un script en ligne qui lit localStorage « theme », consulte prefers-color-scheme et pose app-dark', () => {
    // Given
    const scripts = inlineScripts();

    // When
    const boot = scripts.find((s) => s.includes('app-dark'));

    // Then
    expect(boot, 'script en ligne de démarrage absent').toBeDefined();
    expect(boot).toMatch(/localStorage/);
    expect(boot).toMatch(/['"]theme['"]/);
    expect(boot).toMatch(/prefers-color-scheme/);
  });

  it('styles.scss n’utilise aucune surface fixe (--p-surface-0) pour un fond', () => {
    // Given / When
    const fixedBackgrounds = styles
      .split('\n')
      .filter((l) => /background/.test(l) && /--p-surface-0/.test(l));

    // Then
    expect(fixedBackgrounds).toEqual([]);
  });

  it('styles.scss donne au body le fond --p-content-background', () => {
    // Given / When
    const body = /(^|\n)\s*body\s*\{([^}]*)\}/.exec(styles)?.[2] ?? '';

    // Then
    expect(body).toMatch(/background[^;]*var\(--p-content-background\)/);
  });
});
