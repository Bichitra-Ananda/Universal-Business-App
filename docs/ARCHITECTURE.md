# Architecture Overview

## Core Principle: One Codebase, Five Clear Layers

Universal Business App separates responsibilities into five layers so business logic and UI remain portable across Web, Windows Desktop, and Android:

1. **Presentation Layer (`src/app/features/`, `src/app/shared/`, `src/app/layout/`)**
   - Standalone Angular components, reactive forms, dialogs, tables, navigation, and layouts.
   - Never imports SQLite, Electron APIs, or Capacitor plugins directly.
2. **Application Layer (`src/app/core/services/`, `src/app/core/authentication/`)**
   - Use cases, validation orchestration, authentication workflows, session state, and business rules.
3. **Data Layer (`src/app/core/database/`, `src/app/core/models/`)**
   - Platform-agnostic database interfaces, parameterized query contracts, repositories, data models, and schema migrations.
4. **Platform Layer (`src/app/core/platform/`, `electron/`, `android/`)**
   - Platform detection and runtime adapters implementing the core database and file-system interfaces for Web, Electron, and Capacitor.
5. **Security Layer (`src/app/core/security/`, `electron/security/`)**
   - Password hashing, credential verification, session lifecycle, route guards, and secure IPC boundaries.

## Target Folder Structure

Directories are created as each development phase introduces real implementation files (avoiding empty placeholder directories):

- `src/app/core/` — Database contracts, platform adapters, security, authentication, core services, and shared models (Phases 2–4).
- `src/app/shared/` — Reusable UI primitives, directives, and pipes (Phase 2).
- `src/app/layout/` — Responsive shell, sidebar, header, and theme integration (Phase 2).
- `src/app/features/` — Lazy-loaded feature screens: `welcome`, `registration`, `login`, `dashboard`, `profile`, `settings`, `database-management`, plus future business modules (Phases 4–5+).
- `src/environments/` — Compile-time app metadata (`environment.ts`, `environment.development.ts`) (Phase 1).
- `src/styles/` — SCSS design tokens, theme variables, and mixins (Phase 2).
- `electron/` — Electron main process, secure preload bridge, IPC handlers, native SQLite adapter, and backup service (Phase 7).
- `android/` — Capacitor Android native project (Phase 8).
- `docs/` — Architecture, database, security, offline, installation, testing, and developer documentation (Phase 1).
- `tests/` — Cross-layer integration and platform verification suites (Phases 3–9).

## Phase 1 Architectural Decisions

- **Angular 22 Standalone + No SSR**: SSR is disabled because the application is local-first and ships as client assets (PWA, Electron renderer, Capacitor WebView).
- **2025 Angular File Naming Convention**: Uses concise file names (`app.ts`, `app.html`, `app.scss`, `app.spec.ts`) aligned with Angular CLI 22 defaults.
- **Explicit Strict TypeScript**: `strict`, `noUnusedLocals`, `noUnusedParameters`, and `strictTemplates` are enabled explicitly in `tsconfig.json` alongside path aliases without legacy `baseUrl`.
- **Vitest Test Runner**: Uses Angular CLI 22's `@angular/build:unit-test` builder backed by Vitest and jsdom.
