import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Skeleton } from 'primeng/skeleton';
import { Observable, of } from 'rxjs';

import { CurrentLoan } from '../../data/loans.model';
import { LoanTable } from './loan-table';

const LOAN: CurrentLoan = {
  id: 'l-1',
  bookId: 'b-1',
  isbn: '9782070360420',
  title: 'La Peste',
  author: 'Albert Camus',
  borrowedOn: '2026-11-05',
  dueOn: '2026-11-19',
  overdue: false,
};

/** Faux BreakpointObserver : répond selon la requête média demandée. */
function fakeObserver(matching: Record<string, boolean>): Pick<BreakpointObserver, 'observe'> {
  return {
    observe: (
      query: string | readonly string[],
    ): Observable<{ matches: boolean; breakpoints: Record<string, boolean> }> => {
      const q = Array.isArray(query) ? query[0] : (query as string);
      return of({ matches: matching[q] ?? false, breakpoints: { [q]: matching[q] ?? false } });
    },
  };
}

describe('LoanTable : adaptation à l’écran', () => {
  let fixture: ComponentFixture<LoanTable>;

  async function render(matching: Record<string, boolean>, status: 'skeleton' | 'ready'): Promise<void> {
    TestBed.configureTestingModule({
      imports: [LoanTable],
      providers: [provideRouter([]), { provide: BreakpointObserver, useValue: fakeObserver(matching) }],
    });
    fixture = TestBed.createComponent(LoanTable);
    fixture.componentRef.setInput('loans', status === 'ready' ? [LOAN] : []);
    fixture.componentRef.setInput('status', status);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function animations(): string[] {
    return fixture.debugElement
      .queryAll(By.directive(Skeleton))
      .map((d) => (d.componentInstance as Skeleton).animation);
  }

  function giveBackButton(): HTMLElement {
    return (fixture.nativeElement as HTMLElement).querySelector('tbody p-button button') as HTMLElement;
  }

  describe('squelettes et prefers-reduced-motion', () => {
    it('désactive l’animation des squelettes quand le mouvement réduit est demandé', async () => {
      await render({ '(prefers-reduced-motion: reduce)': true }, 'skeleton');

      const result = animations();

      expect(result.length).toBeGreaterThan(0);
      expect(result.every((a) => a === 'none')).toBe(true);
    });

    it('garde l’animation « wave » quand le mouvement réduit n’est pas demandé', async () => {
      await render({ '(prefers-reduced-motion: reduce)': false }, 'skeleton');

      const result = animations();

      expect(result.length).toBeGreaterThan(0);
      expect(result.every((a) => a === 'wave')).toBe(true);
    });
  });

  describe('taille du bouton Rendre', () => {
    it('utilise la taille normale sous 768 px', async () => {
      await render({ '(min-width: 768px)': false }, 'ready');

      expect(giveBackButton()).not.toBeNull();
      expect(giveBackButton().classList.contains('p-button-sm')).toBe(false);
    });

    it('utilise la petite taille à partir de 768 px', async () => {
      await render({ '(min-width: 768px)': true }, 'ready');

      expect(giveBackButton().classList.contains('p-button-sm')).toBe(true);
    });
  });

  describe('cible tactile du bouton Rendre', () => {
    it('porte la classe app-touch-action (44 px minimum sous 768 px)', async () => {
      await render({ '(min-width: 768px)': false }, 'ready');

      expect(giveBackButton().classList.contains('app-touch-action')).toBe(true);
    });
  });
});
