import { BreakpointObserver } from '@angular/cdk/layout';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Skeleton } from 'primeng/skeleton';
import { Observable, of } from 'rxjs';

import { Book } from '../../data/catalogue.model';
import { BookTable } from './book-table';

const BOOK: Book = {
  id: 'b-1',
  isbn: '9782070360024',
  title: "L'Étranger",
  author: 'Albert Camus',
  totalCopies: 3,
  availableCopies: 2,
};

/** Faux BreakpointObserver : répond selon la requête média demandée. */
function fakeObserver(matching: Record<string, boolean>): Pick<BreakpointObserver, 'observe'> {
  return {
    observe: (query: string | readonly string[]): Observable<{ matches: boolean; breakpoints: Record<string, boolean> }> => {
      const q = Array.isArray(query) ? query[0] : (query as string);
      return of({ matches: matching[q] ?? false, breakpoints: { [q]: matching[q] ?? false } });
    },
  };
}

describe('BookTable : adaptation à l’écran', () => {
  let fixture: ComponentFixture<BookTable>;

  async function render(
    matching: Record<string, boolean>,
    inputs: { status: 'skeleton' | 'ready'; canBorrow: boolean },
  ): Promise<void> {
    TestBed.configureTestingModule({
      imports: [BookTable],
      providers: [{ provide: BreakpointObserver, useValue: fakeObserver(matching) }],
    });
    fixture = TestBed.createComponent(BookTable);
    fixture.componentRef.setInput('books', inputs.status === 'ready' ? [BOOK] : []);
    fixture.componentRef.setInput('status', inputs.status);
    fixture.componentRef.setInput('totalElements', inputs.status === 'ready' ? 1 : 0);
    fixture.componentRef.setInput('canBorrow', inputs.canBorrow);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function animations(): string[] {
    return fixture.debugElement
      .queryAll(By.directive(Skeleton))
      .map((d) => (d.componentInstance as Skeleton).animation);
  }

  function borrowButton(): HTMLElement {
    return (fixture.nativeElement as HTMLElement).querySelector('tbody p-button button') as HTMLElement;
  }

  describe('squelettes et prefers-reduced-motion', () => {
    it('désactive l’animation des squelettes quand le mouvement réduit est demandé', async () => {
      await render({ '(prefers-reduced-motion: reduce)': true }, { status: 'skeleton', canBorrow: true });

      const result = animations();

      expect(result.length).toBeGreaterThan(0);
      expect(result.every((a) => a === 'none')).toBe(true);
    });

    it('garde l’animation « wave » quand le mouvement réduit n’est pas demandé', async () => {
      await render({ '(prefers-reduced-motion: reduce)': false }, { status: 'skeleton', canBorrow: true });

      const result = animations();

      expect(result.length).toBeGreaterThan(0);
      expect(result.every((a) => a === 'wave')).toBe(true);
    });
  });

  describe('taille du bouton Emprunter', () => {
    it('utilise la taille normale entre 576 et 767 px', async () => {
      await render({ '(min-width: 768px)': false }, { status: 'ready', canBorrow: true });

      expect(borrowButton()).not.toBeNull();
      expect(borrowButton().classList.contains('p-button-sm')).toBe(false);
    });

    it('utilise la taille normale sur mobile (moins de 576 px)', async () => {
      await render(
        { '(min-width: 768px)': false, '(max-width: 575.98px)': true },
        { status: 'ready', canBorrow: true },
      );

      expect(borrowButton()).not.toBeNull();
      expect(borrowButton().classList.contains('p-button-sm')).toBe(false);
    });

    it('utilise la petite taille à partir de 768 px', async () => {
      await render({ '(min-width: 768px)': true }, { status: 'ready', canBorrow: true });

      expect(borrowButton().classList.contains('p-button-sm')).toBe(true);
    });
  });

  describe('cible tactile du bouton Emprunter', () => {
    it('porte la classe app-touch-action (44 px minimum sous 768 px)', async () => {
      await render({ '(min-width: 768px)': false }, { status: 'ready', canBorrow: true });

      expect(borrowButton().classList.contains('app-touch-action')).toBe(true);
    });
  });
});
