# Changelog

All notable changes to **Universal Business App** are documented in this file.

## [0.2.0] - Phase 2: Shared Application Foundation

### Added

- Global SCSS design system (`src/styles/_tokens.scss`, `_themes.scss`, `_mixins.scss`, `_base.scss`) with light and dark theme CSS custom properties and responsive breakpoints.
- Structured `LoggerService` with bounded in-memory ring buffer, configurable log level, and recursive redaction of sensitive keys.
- `AppError` normalization, `ErrorStateService`, and `GlobalErrorHandler` registered in `app.config.ts`.
- Core services: `ThemeService`, `NotificationService`, `ConfirmationDialogService`, `LoadingService`, and extensible `NavigationService`.
- Reusable standalone UI primitives in `src/app/shared/components/`: `IconComponent`, `ButtonComponent`, `InputComponent` (with `ControlValueAccessor` and password visibility toggle), `SelectComponent`, `LoadingIndicatorComponent`, `StateMessageComponent`, `TableComponent` (sortable with loading/empty/error states), `DialogComponent`, `ConfirmationDialogComponent`, and `ToastContainerComponent`.
- Responsive application shell in `src/app/layout/`: `SidebarComponent`, `HeaderComponent`, `PageLayoutComponent`, and `AppShellComponent`.
- Lazy-loaded `ShellOverviewPage` at `/` demonstrating and exercising Phase 2 services and controls.
- Unit tests covering `App`, `LoggerService`, `GlobalErrorHandler`, core services, and shared UI components.

## [0.1.0] - Phase 1: Project Foundation

### Added

- Initialized Angular 22 standalone workspace (`universal-business-app`) with routing, SCSS, and SSR disabled.
- Configured strict TypeScript (`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `strictTemplates`) and path aliases (`@app/*`, `@core/*`, `@shared/*`, `@features/*`, `@layout/*`, `@env/*`).
- Added environment configuration (`src/environments/environment.ts`, `src/environments/environment.development.ts`) and `angular.json` file replacements.
- Added `.gitattributes` for deterministic line endings across Windows/Linux tooling.
- Replaced starter template with clean root bootstrap shell (`App`) and unit test baseline (`src/app/app.spec.ts`).
- Created initial documentation suite (`README.md`, `CHANGELOG.md`, `docs/*.md`).
