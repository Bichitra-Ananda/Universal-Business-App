# Development Guide

## Coding Standards

- **Strict TypeScript**: Keep `"strict": true` and `"strictTemplates": true` passing with zero `any` types unless strictly justified at an untyped boundary.
- **Standalone Angular**: Use standalone components, `signal()`/`computed()`, `inject()`, and `@if` / `@for` control flow.
- **Separation of Concerns**: Components handle presentation and user interaction only; services own business logic; repositories own data access.
- **JSDoc**: Document public classes, interfaces, services, and non-obvious methods, including security constraints and multi-step behavior.

## Adding Future Business Modules (Phase 5+)

Every new module (e.g., `billing`, `sales`, `products`, `inventory`, `customers`) must live under `src/app/features/<module-name>/` and remain self-contained:

1. **Models** (`models/`) — Typed domain interfaces and DTOs.
2. **Interfaces** (`interfaces/`) — Repository and service contracts.
3. **Database Migrations** (`migrations/`) — Additive versioned SQL migrations registered with the core migration runner.
4. **Repository** (`repositories/`) — Parameterized database queries using the core database abstraction.
5. **Services** (`services/`) — Validation and business logic.
6. **Components** (`components/` or `pages/`) — Standalone UI views using `@shared/*` primitives.
7. **Routes** (`<module>.routes.ts`) — Lazy-loaded from `src/app/app.routes.ts`.
8. **Validation** (`validators/`) — Shared form and domain validators.
9. **Tests** (`*.spec.ts`) — Unit and integration specs covering business rules and persistence.
