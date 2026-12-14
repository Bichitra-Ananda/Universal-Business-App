# Changelog

All notable changes to **Universal Business App** are documented in this file.

## [0.1.0] - Phase 1: Project Foundation

### Added

- Initialized Angular 22 standalone workspace (`universal-business-app`) with routing, SCSS, and SSR disabled.
- Configured strict TypeScript (`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `strictTemplates`) and path aliases (`@app/*`, `@core/*`, `@shared/*`, `@features/*`, `@layout/*`, `@env/*`).
- Added environment configuration (`src/environments/environment.ts`, `src/environments/environment.development.ts`) and `angular.json` file replacements.
- Added `.gitattributes` for deterministic line endings across Windows/Linux tooling.
- Replaced starter template with clean root bootstrap shell (`App`) and unit test baseline (`src/app/app.spec.ts`).
- Created initial documentation suite (`README.md`, `CHANGELOG.md`, `docs/*.md`).
