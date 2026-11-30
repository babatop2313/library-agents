import { TestBed } from '@angular/core/testing';

import { ThemeService } from '../../theme/theme.service';
import { ThemeToggle } from './theme-toggle';

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('app-dark');
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }));
    TestBed.configureTestingModule({ imports: [ThemeToggle] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    document.documentElement.classList.remove('app-dark');
  });

  async function render(): Promise<{ element: HTMLElement; detect: () => Promise<void> }> {
    const fixture = TestBed.createComponent(ThemeToggle);
    await fixture.whenStable();
    return {
      element: fixture.nativeElement as HTMLElement,
      detect: async () => {
        fixture.detectChanges();
        await fixture.whenStable();
      },
    };
  }

  /** Bouton de bascule portant le nom accessible donné. */
  function button(root: HTMLElement, label: string): HTMLElement | null {
    return root.querySelector<HTMLElement>(`button[aria-label="${label}"]`);
  }

  it('propose les trois choix Auto, Clair et Sombre', async () => {
    // Given / When
    const { element } = await render();

    // Then
    for (const label of ['Auto', 'Clair', 'Sombre']) {
      expect(button(element, label), `choix « ${label} » introuvable`).not.toBeNull();
    }
  });

  it('expose un nom accessible « Thème : Auto » par défaut', async () => {
    // Given / When
    const { element } = await render();

    // Then
    const name = element.querySelector('[aria-label^="Thème : "]')?.getAttribute('aria-label');
    expect(name).toBe('Thème : Auto');
  });

  it('reflète le mode courant dans le nom accessible quand le mode change', async () => {
    // Given
    const { element, detect } = await render();

    // When
    TestBed.inject(ThemeService).setMode('dark');
    await detect();

    // Then
    expect(element.querySelector('[aria-label^="Thème : "]')?.getAttribute('aria-label')).toBe(
      'Thème : Sombre',
    );
  });

  it('change le mode du service quand on choisit « Sombre »', async () => {
    // Given
    const { element } = await render();
    const service = TestBed.inject(ThemeService);

    // When
    button(element, 'Sombre')?.click();

    // Then
    expect(service.mode()).toBe('dark');
  });

  it('change le mode du service quand on choisit « Clair »', async () => {
    // Given
    const { element } = await render();
    const service = TestBed.inject(ThemeService);

    // When
    button(element, 'Clair')?.click();

    // Then
    expect(service.mode()).toBe('light');
  });

  it('marque aria-pressed seulement sur le choix actif, et le déplace au clic', async () => {
    // Given
    const { element, detect } = await render();
    const pressed = () =>
      ['Auto', 'Clair', 'Sombre'].map((l) => button(element, l)?.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['true', 'false', 'false']);

    // When
    button(element, 'Sombre')?.click();
    await detect();

    // Then
    expect(pressed()).toEqual(['false', 'false', 'true']);
  });
});
