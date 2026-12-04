> Statut : proposé — 2026-11-27

# Architecture de Bibliothèque

Application qui gère le prêt de livres aux membres d'une bibliothèque. Backend Spring Boot 4.1 (Java 21) en
architecture **hexagonale (ports & adapters)**, frontend Angular 21, base PostgreSQL, cache Redis réservé au
catalogue, serveur MCP en lecture seule réservé au catalogue.

## Vue d'ensemble

```mermaid
flowchart LR
  subgraph U["Utilisateurs"]
    direction LR
    u1["🗂️ Bibliothécaire"]
    u2["🙋 Membre"]
  end
  subgraph A["Applicatif — Angular (library-web)"]
    direction LR
    a1["🔑 Connexion"]
    a2["🏠 Accueil"]
    a3["📖 Catalogue"]
    a4["📅 Mes emprunts"]
  end
  subgraph B["Backend — Spring Boot"]
    direction LR
    b0["🔀 API REST /api/v1"]
    b1["👤 identity : comptes et connexion"]
    b2["📚 catalog : livres et exemplaires"]
    b3["🔄 loan : emprunts (prolongation prévue)"]
    b4["🔌 Accès assistant IA /mcp (lecture seule)"]
  end
  subgraph D["Données"]
    direction LR
    d1[("🐘 PostgreSQL")]
    d2[("⚡ Redis — cache du catalogue")]
  end
  subgraph X["Services externes"]
    direction LR
    x1["🤖 Assistant IA (client MCP)"]
  end
  U <--> A
  A <-->|"Cookie JWT HttpOnly + CSRF / Bearer"| B
  B <--> D
  B <--> X
```

- Le navigateur n'appelle que des URL relatives `/api/...` : `proxy.conf.json` les envoie vers `http://localhost:8080`
  en développement. Le jeton n'est jamais lisible par JavaScript ; les clients non navigateurs envoient
  `Authorization: Bearer`.
- Le seul service externe est l'assistant IA, qui consulte le catalogue par `/mcp` (JWT exigé, sauf profil
  `mcp-local`). Aucun autre service (messagerie, e-mail, stockage) n'est branché aujourd'hui.
- Le détail des modules, des couches et des flux est dans les sections suivantes.

## Modules

| Module | Responsabilité | Dépend de | Intégrations utilisées (champ `modules` de `stack.json`) |
|---|---|---|---|
| `identity` | Comptes, connexion (`/api/v1/auth/login`, `/me`, `/logout`), émission du JWT, amorçage du premier bibliothécaire et du membre de test (profil `local`) | `shared` | PostgreSQL (`app_user`, `user_roles`) |
| `catalog` | Livres et compteurs d'exemplaires (`total_copies`, `available_copies`), enregistrement (RM-07), recherche paginée, réservation et restitution d'exemplaire pour les autres modules, outils MCP | `shared` | PostgreSQL (`book`), **Redis** (`adapter/out/cache`), **MCP** (`adapter/in/mcp`) |
| `loan` | Emprunter, lister les emprunts en cours, rendre (RM-01 à RM-05) ; dates calculées dans le fuseau `APP_TIMEZONE` ; prolongation (RM-06) prévue | `catalog.api` uniquement (par `adapter/out/catalog/CatalogBooksAdapter`), `shared` | PostgreSQL (`loan`, verrou consultatif de transaction) |
| `shared` | `@UseCase` (transactionnel), `@NonTransactionalUseCase` ; aucune logique métier | — | — |
| `config` (global) | Sécurité (JWT, cookie, CSRF, 401/403 en `ProblemDetail`), `Clock` du fuseau, contrôle des variables obligatoires, client Redis, profils `local` (dont `POST /dev/token`, `DevTokenController`) et `mcp-local` | tous | Redis (`RedisClientConfig`) |

Contrat entre modules : `catalog.api` (`CatalogApi`, `ReservationResult`, `ReleaseResult`, `BookSummary`, JDK
uniquement), implémenté par `catalog.adapter.in.module.CatalogApiFacade`. Les cas attendus (`BOOK_NOT_FOUND`,
`NO_COPY_AVAILABLE`) sont des **résultats**, jamais des exceptions, car la transaction de l'appelant est partagée.
`identity` n'expose pas de package `api` : `loan` lit l'identifiant du membre dans le `sub` du JWT (`@CurrentMember`).
Pas de clé étrangère SQL entre modules (`loan.member_id`, `loan.book_id`).

### Frontend (`library-web`)

| Feature | Routes | Garde | Écran (`docs/design/design.json`) | API appelée |
|---|---|---|---|---|
| `auth` | `/login` | `guestGuard` | — | `/api/v1/auth/*` (par `core/auth/auth.service.ts`) |
| `home` | `/` | `authGuard` | — | — |
| `catalogue` | `/catalogue` | `authGuard` | `catalogue-list`, `catalogue-register-dialog` (intégrés) | `GET`/`POST /api/v1/books`, `POST /api/v1/loans` (emprunter depuis la liste) |
| `loans` | `/emprunts` | `authGuard` + `roleGuard('MEMBER')` | `loan-my-loans` (intégré) | `GET /api/v1/loans`, `POST /api/v1/loans/{id}/return` |

Transverse : `core/auth` (service à base de `signal`, intercepteur, initialiseur `GET /me`, guards, `returnUrl`),
`core/http` (`error.interceptor.ts` : notifications `p-toast` à partir du `ProblemDetail`), `core/layout/header`,
`core/mock` (configuration `mock` : données simulées de `src/mocks/{auth,catalogue,loans}`, absentes des builds
normaux). Contrats : `docs/api/catalogue.md`, `docs/api/loan.md`.

## Architecture du backend

Règle de dépendance : `adapter → application → domain`, jamais l'inverse. Vérifiée par `ArchitectureTest` (ArchUnit),
complété par `CacheArchitectureTest`.

```mermaid
flowchart LR
    subgraph IN["Adapters entrants"]
        WEB["adapter.in.web : contrôleurs, DTO, ExceptionHandler"]
        MCPT["adapter.in.mcp : CatalogMcpTools"]
        MOD["adapter.in.module : CatalogApiFacade"]
        START["adapter.in.startup : LibrarianBootstrapRunner"]
    end

    subgraph APP["application"]
        PIN["port.in : use cases, Command, Query"]
        UC["usecase : services @UseCase"]
        POUT["port.out : besoins nommés par le métier"]
    end

    DOM["domain : model, service, exception (Java pur)"]

    subgraph OUT["Adapters sortants"]
        PERS["adapter.out.persistence : JPA"]
        CACHE["adapter.out.cache : décorateur Redis"]
        OCAT["loan.adapter.out.catalog : CatalogBooksAdapter"]
        TECH["identity.adapter.out.crypto et token"]
    end

    API["catalog.api : CatalogApi"]
    CFG["config : sécurité, Clock, Redis"]
    PG[("PostgreSQL")]
    RD[("Redis")]

    WEB --> PIN
    MCPT --> PIN
    MOD --> PIN
    START --> PIN
    UC -- implémente --> PIN
    UC --> POUT
    UC --> DOM
    PERS -- implémente --> POUT
    CACHE -- implémente --> POUT
    OCAT -- implémente --> POUT
    TECH -- implémente --> POUT
    CACHE --> PERS
    OCAT --> API
    MOD -- implémente --> API
    PERS --> PG
    CACHE --> RD
    CFG -.-> IN
    CFG -.-> OUT
```

Rôles techniques (`roles.conf`) en place : `entrant-http` (`adapter/in/web`), `entrant-mcp` (`catalog/adapter/in/mcp`),
`sortant-persistance` (`adapter/out/persistence`), `sortant-cache` (`catalog/adapter/out/cache`). Le cache est un
décorateur `@Primary` de `BookPersistenceAdapter` qui supprime la clé `library:catalog:available-books:v1` **après le
commit** de toute écriture qui change la disponibilité (`SaveBookPort`, `ChangeAvailableCopiesPort`).

Migrations Flyway : `V1__create_table_book`, `V2__create_identity_tables`, `V3__create_table_loan` (index unique
partiel `uk_loan_member_book_active`).

## Flux principaux

### Connexion (navigateur)

```mermaid
sequenceDiagram
    actor U as Utilisateur
    participant FE as library-web (login)
    participant SEC as SecurityConfig
    participant AC as AuthController
    participant LS as LoginService
    participant DB as PostgreSQL (app_user)

    U->>FE: e-mail + mot de passe
    FE->>SEC: POST /api/v1/auth/login (dispensé de CSRF)
    SEC->>AC: requête autorisée (permitAll)
    AC->>LS: LoginCommand
    LS->>DB: utilisateur par e-mail (insensible à la casse)
    alt identifiants invalides
        LS-->>AC: InvalidCredentialsException
        AC-->>FE: 401 ProblemDetail (message générique)
    else succès
        LS-->>AC: LoginResult (utilisateur, jeton HS256)
        AC-->>FE: 200 utilisateur + Set-Cookie ACCESS_TOKEN (HttpOnly, Secure, SameSite=Strict, Path=/api)
        Note over FE,SEC: requêtes suivantes : cookie ACCESS_TOKEN, cookie XSRF-TOKEN recopié dans X-XSRF-TOKEN
    end
```

### Emprunter un livre (cas d'usage central)

```mermaid
sequenceDiagram
    actor M as Membre
    participant FE as library-web (catalogue)
    participant SEC as SecurityConfig
    participant LC as LoanController
    participant BB as BorrowBookService
    participant LA as LoanPersistenceAdapter
    participant CB as CatalogBooksAdapter
    participant CF as CatalogApiFacade
    participant CA as AvailableBooksCacheAdapter
    participant DB as PostgreSQL

    M->>FE: Emprunter
    FE->>SEC: POST /api/v1/loans (cookie + X-XSRF-TOKEN)
    alt pas de JWT valide ou sub non UUID
        SEC-->>FE: 401
    else pas le rôle MEMBER ou CSRF absent
        SEC-->>FE: 403
    end
    SEC->>LC: BorrowBookRequest (bookId)
    LC->>BB: BorrowBookCommand (membre de @CurrentMember)
    BB->>LA: verrou consultatif du membre (transaction)
    BB->>CB: livre connu ? (findBooksByIds)
    alt livre inconnu
        BB-->>FE: 404
    end
    BB->>LA: emprunts actifs du membre
    alt retard, limite de 3 ou livre déjà emprunté (LoanPolicy)
        BB-->>FE: 409 ProblemDetail (code métier)
    end
    BB->>CB: réserver un exemplaire
    CB->>CF: CatalogApi.reserveCopy
    CF->>CA: decrementAvailableCopies
    CA->>DB: UPDATE book conditionnel (available_copies > 0)
    alt plus d'exemplaire
        CF-->>BB: résultat NO_COPY_AVAILABLE
        BB-->>FE: 409
    end
    BB->>LA: enregistrer l'emprunt (échéance J+14)
    LA->>DB: INSERT loan, commit
    CA-->>CA: après commit : suppression de la clé Redis
    LC-->>FE: 201 + Location
```

## Décisions

- Architecture hexagonale par bounded context (`catalog`, `loan`, `identity`) ; `ArchitectureTest` ne se modifie jamais.
- Communication entre modules uniquement par `<module>.api` (JDK seulement), appelée depuis un adapter sortant ; résultats plutôt qu'exceptions, à cause de la transaction partagée.
- Pas de clé étrangère SQL entre modules : chaque module garde ses tables et stocke des identifiants.
- Limite d'emprunts sérialisée par membre (verrou consultatif PostgreSQL de transaction) ; stock protégé par une mise à jour SQL conditionnelle ; index unique partiel en filet de sécurité.
- JWT HS256 à clé partagée (`JWT_SECRET`, 32 octets au moins), rôles dans la claim `roles` ; choix simple de projet d'apprentissage.
- Jeton dans un cookie `HttpOnly` (option `auth-token` = `cookie-httponly`, profil `top`), CSRF par `XSRF-TOKEN` ; `Authorization: Bearer` prioritaire pour les clients non navigateurs.
- Erreurs au format `ProblemDetail` (RFC 9457), y compris 401 et 403.
- Redis uniquement pour le catalogue, en cache de la tête de liste des livres disponibles (TTL 10 min), jamais source de vérité : en cas de panne, repli sur la base avec un WARN.
- Serveur MCP (Spring AI, Streamable HTTP, `/mcp`) réservé au catalogue, en lecture seule (`get_book`, `list_available_books`) ; JWT exigé, sauf avec le profil `mcp-local` (127.0.0.1 seulement, Host et Origin vérifiés).
- Aucune valeur par défaut pour les secrets : le démarrage est refusé s'il manque `DB_USER`, `DB_PASSWORD` ou `JWT_SECRET`.
- « La date du jour » vient d'un `Clock` dans le fuseau `APP_TIMEZONE` (défaut `Africa/Dakar`).
- Frontend : features en lazy loading, données simulées dans une configuration `mock` séparée (aucun code simulé en production).
- Vue d'ensemble volontairement simple (zones Utilisateurs → Applicatif → Backend → Données, services externes à part) ; le détail technique reste dans les sections Modules, Architecture du backend et Flux.

## Historique

| Date | Changement |
|---|---|
| 2026-11-27 | Première version, tirée du code : modules `identity`, `catalog` (cache Redis, MCP) et `loan` (emprunter, lister, rendre), migrations V1 à V3, frontend avec les features `auth`, `catalogue` et `loans` ; prolongation (RM-06) prévue, pas encore implémentée. |
| 2026-11-27 | Vue d'ensemble simplifiée selon le nouveau modèle (zones de gauche à droite, une flèche entre zones, sécurité sur la flèche Applicatif ↔ Backend, assistant IA en service externe, 14 éléments) ; ajout de `POST /dev/token` (profil `local`) dans `config` et de la prolongation prévue dans `loan`. |
