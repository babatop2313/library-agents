import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';

/** Choix de l'utilisateur : suivre le système (par défaut), forcer le clair ou forcer le sombre. */
export type ThemeMode = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const MODES: readonly ThemeMode[] = ['auto', 'light', 'dark'];

/**
 * Thème clair/sombre : mode mémorisé (localStorage, sans donnée personnelle), suivi du système en mode `auto`.
 * Pose la classe `app-dark` et `color-scheme` sur `<html>` ; PrimeNG est piloté par cette classe.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly root = this.document.documentElement;
  private readonly media = this.systemQuery();

  private readonly modeState = signal<ThemeMode>(this.readStoredMode());
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly mode = this.modeState.asReadonly();
  readonly dark = computed(() => {
    const mode = this.modeState();
    return mode === 'auto' ? this.systemDark() : mode === 'dark';
  });

  constructor() {
    // Écoute à chaud du réglage système (utile seulement en mode auto, mais le signal reste à jour).
    const onSystemChange = (event: { matches: boolean }): void => this.systemDark.set(event.matches);
    this.media?.addEventListener('change', onSystemChange);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener('change', onSystemChange));

    effect(() => {
      const dark = this.dark();
      this.root.classList.toggle('app-dark', dark);
      this.root.style.colorScheme = dark ? 'dark' : 'light';
    });
  }

  setMode(mode: ThemeMode): void {
    this.modeState.set(mode);
    try {
      this.document.defaultView?.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Stockage indisponible (navigation privée, quota) : le choix reste appliqué pour la session.
    }
  }

  private systemQuery(): MediaQueryList | null {
    const view = this.document.defaultView;
    return typeof view?.matchMedia === 'function' ? view.matchMedia(DARK_QUERY) : null;
  }

  private readStoredMode(): ThemeMode {
    try {
      const stored = this.document.defaultView?.localStorage.getItem(STORAGE_KEY);
      return MODES.find((m) => m === stored) ?? 'auto';
    } catch {
      return 'auto';
    }
  }
}
