import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { ThemeMode, ThemeService } from '../../theme/theme.service';

interface ThemeChoice {
  readonly mode: ThemeMode;
  readonly label: string;
  readonly icon: string;
}

const CHOICES: readonly ThemeChoice[] = [
  { mode: 'auto', label: 'Auto', icon: 'pi-desktop' },
  { mode: 'light', label: 'Clair', icon: 'pi-sun' },
  { mode: 'dark', label: 'Sombre', icon: 'pi-moon' },
];

/** Bascule Auto / Clair / Sombre de l'en-tête : trois boutons-icônes, état annoncé par `aria-pressed`. */
@Component({
  selector: 'app-theme-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theme-toggle.html',
  styleUrl: './theme-toggle.scss',
})
export class ThemeToggle {
  private readonly theme = inject(ThemeService);

  protected readonly choices = CHOICES;
  protected readonly mode = this.theme.mode;
  protected readonly groupLabel = computed(
    () => `Thème : ${CHOICES.find((c) => c.mode === this.theme.mode())?.label ?? 'Auto'}`,
  );

  protected choose(mode: ThemeMode): void {
    this.theme.setMode(mode);
  }
}
