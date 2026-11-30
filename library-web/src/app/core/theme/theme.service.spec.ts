import { TestBed } from '@angular/core/testing';

import { ThemeMode, ThemeService } from './theme.service';

/** Faux MediaQueryList pilotable : permet de simuler un changement de réglage système à chaud. */
class FakeMediaQueryList {
  private listeners: ((e: { matches: boolean }) => void)[] = [];
  constructor(public matches: boolean) {}
  addEventListener(_type: string, l: (e: { matches: boolean }) => void): void {
    this.listeners.push(l);
  }
  removeEventListener(_type: string, l: (e: { matches: boolean }) => void): void {
    this.listeners = this.listeners.filter((x) => x !== l);
  }
  addListener(l: (e: { matches: boolean }) => void): void {
    this.addEventListener('change', l);
  }
  removeListener(l: (e: { matches: boolean }) => void): void {
    this.removeEventListener('change', l);
  }
  get listenerCount(): number {
    return this.listeners.length;
  }
  /** Le système bascule : met à jour `matches` puis notifie les abonnés. */
  setSystemDark(dark: boolean): void {
    this.matches = dark;
    this.listeners.forEach((l) => l({ matches: dark }));
  }
}

describe('ThemeService', () => {
  const root = document.documentElement;
  let media: FakeMediaQueryList;
  let queries: string[];

  function systemIs(dark: boolean): void {
    media = new FakeMediaQueryList(dark);
    queries = [];
    vi.stubGlobal('matchMedia', (q: string) => {
      queries.push(q);
      return media;
    });
  }

  function create(): ThemeService {
    const service = TestBed.inject(ThemeService);
    TestBed.tick();
    return service;
  }

  beforeEach(() => {
    localStorage.clear();
    root.classList.remove('app-dark');
    root.style.colorScheme = '';
    systemIs(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    root.classList.remove('app-dark');
    root.style.colorScheme = '';
  });

  it('démarre en mode auto, thème clair, quand rien n’est mémorisé et que le système est clair', () => {
    // Given : aucun choix mémorisé, système clair
    // When
    const service = create();

    // Then
    expect(service.mode()).toBe('auto');
    expect(service.dark()).toBe(false);
    expect(root.classList.contains('app-dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');
  });

  it.each<ThemeMode>(['auto', 'light', 'dark'])(
    'relit le mode mémorisé « %s » à la création',
    (storedMode) => {
      // Given
      localStorage.setItem('theme', storedMode);

      // When
      const service = create();

      // Then
      expect(service.mode()).toBe(storedMode);
    },
  );

  it('retombe sur auto quand la valeur mémorisée est invalide', () => {
    // Given
    localStorage.setItem('theme', 'violet');

    // When
    const service = create();

    // Then
    expect(service.mode()).toBe('auto');
  });

  it('mémorise le mode choisi dans localStorage (clé theme)', () => {
    // Given
    const service = create();

    // When
    service.setMode('dark');

    // Then
    expect(service.mode()).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('ne lève pas d’erreur et reste en auto quand localStorage.getItem lève une exception', () => {
    // Given
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('accès refusé');
    });

    // When
    const service = create();

    // Then
    expect(service.mode()).toBe('auto');
  });

  it('ne lève pas d’erreur et applique quand même le mode quand localStorage.setItem lève une exception', () => {
    // Given
    const service = create();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota dépassé');
    });

    // When
    expect(() => service.setMode('dark')).not.toThrow();
    TestBed.tick();

    // Then
    expect(service.mode()).toBe('dark');
    expect(root.classList.contains('app-dark')).toBe(true);
  });

  it('interroge matchMedia avec (prefers-color-scheme: dark) et suit un système sombre en auto', () => {
    // Given
    systemIs(true);

    // When
    const service = create();

    // Then
    expect(queries).toContain('(prefers-color-scheme: dark)');
    expect(service.dark()).toBe(true);
    expect(root.classList.contains('app-dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
  });

  it('suit un changement à chaud du système en mode auto', () => {
    // Given : auto, système clair
    const service = create();
    expect(service.dark()).toBe(false);

    // When : le système passe en sombre puis revient en clair
    media.setSystemDark(true);
    TestBed.tick();
    const darkState = { dark: service.dark(), cssClass: root.classList.contains('app-dark') };
    media.setSystemDark(false);
    TestBed.tick();

    // Then
    expect(darkState).toEqual({ dark: true, cssClass: true });
    expect(service.dark()).toBe(false);
    expect(root.classList.contains('app-dark')).toBe(false);
  });

  it('ignore le système en mode light même quand le système est sombre', () => {
    // Given
    systemIs(true);
    localStorage.setItem('theme', 'light');

    // When
    const service = create();
    media.setSystemDark(true);
    TestBed.tick();

    // Then
    expect(service.dark()).toBe(false);
    expect(root.classList.contains('app-dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');
  });

  it('ignore le système en mode dark même quand le système est clair', () => {
    // Given
    localStorage.setItem('theme', 'dark');

    // When
    const service = create();
    media.setSystemDark(false);
    TestBed.tick();

    // Then
    expect(service.dark()).toBe(true);
    expect(root.classList.contains('app-dark')).toBe(true);
    expect(root.style.colorScheme).toBe('dark');
  });

  it('pose puis retire la classe app-dark et met à jour color-scheme quand on change de mode', () => {
    // Given
    const service = create();

    // When
    service.setMode('dark');
    TestBed.tick();
    const afterDark = {
      cssClass: root.classList.contains('app-dark'),
      colorScheme: root.style.colorScheme,
    };
    service.setMode('light');
    TestBed.tick();

    // Then
    expect(afterDark).toEqual({ cssClass: true, colorScheme: 'dark' });
    expect(root.classList.contains('app-dark')).toBe(false);
    expect(root.style.colorScheme).toBe('light');
  });

  it('retire son écouteur matchMedia quand le service est détruit', () => {
    // Given
    create();
    expect(media.listenerCount).toBe(1);

    // When
    TestBed.resetTestingModule();

    // Then
    expect(media.listenerCount).toBe(0);
  });
});
