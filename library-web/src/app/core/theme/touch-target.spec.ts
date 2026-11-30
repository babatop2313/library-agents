// @ts-expect-error : pas de @types/node dans ce projet ; le lanceur Vitest s'exécute sous Node
import { readFileSync } from 'node:fs';

/** Cible tactile : l'action principale d'une ligne fait au moins 44 px (2,75rem) sous 768 px. */
describe('styles globaux : cible tactile', () => {
  const styles = readFileSync('src/styles.scss', 'utf-8') as string;

  it('.app-touch-action impose min-height 2.75rem sous 767.98px', () => {
    const media = /@media\s*\(max-width:\s*767\.98px\)\s*\{([\s\S]*?)\r?\n\}/.exec(styles)?.[1] ?? '';

    expect(media).toMatch(/\.app-touch-action\s*\{[^}]*min-height:\s*2\.75rem/);
  });
});
