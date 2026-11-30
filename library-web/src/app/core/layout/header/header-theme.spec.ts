import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from '../../auth/auth.service';
import { CurrentUser, Role } from '../../auth/current-user.model';
import { Header } from './header';

describe('Header : bascule de thème', () => {
  const user = signal<CurrentUser | null>(null);

  beforeEach(() => {
    user.set(null);
    TestBed.configureTestingModule({
      imports: [Header],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            user,
            logout: () => undefined,
            hasRole: (role: Role) => user()?.roles.includes(role) ?? false,
          },
        },
      ],
    });
  });

  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Header);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('contient la bascule de thème quand personne n’est connecté (écran de connexion)', async () => {
    // Given : visiteur non connecté
    // When
    const element = await render();

    // Then
    expect(element.querySelector('app-theme-toggle')).not.toBeNull();
  });

  it('contient la bascule de thème quand l’utilisateur est connecté', async () => {
    // Given
    user.set({
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'alice@example.org',
      roles: ['MEMBER'],
      expiresAt: '2026-11-20T11:00:00Z',
    });

    // When
    const element = await render();

    // Then
    expect(element.querySelector('app-theme-toggle')).not.toBeNull();
  });
});
