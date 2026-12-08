# myRSL — Agent Guide

**myRSL** is a React SPA for managing Systematic Literature Reviews (SLR). The domain is pediatric myoelectric upper-limb prosthetics research. Users manage articles, run screening workflows, apply QA assessments, and view analytics, with multi-user (shared review) support.

Deployed at: `https://lop3d-unifesp.github.io/myRSL/`

---

## Essential Commands

```bash
npm run dev          # dev server on http://localhost:8080 (local Docker database)
npm run dev:remote   # same server against the production database
npm run typecheck    # tsc --noEmit (run before committing)
npm run lint         # ESLint
npm test             # Vitest single run
npm run test:watch   # Vitest watch mode
npm run build        # production build (base path /myRSL/)
```

For new Supabase migrations (see Database Migrations Workflow):

```bash
npx supabase migration new <name>
```

---

## Domain Model

Understanding this is critical before touching any data layer:

### Core tables

| Table | Purpose |
|---|---|
| `reviews` | A single scoping review project (the top-level scope for all data) |
| `screening_records` | Raw records imported from databases (BibTeX/NBIB/RIS). Status: `unclassified → accepted / rejected / duplicate` |
| `articles` | Full metadata for records **accepted** in screening. Created when a screening record is accepted via `linkRecordToArticle` |
| `article_qa_assessments` | QA assessment answers per article per reviewer slot |
| `protocols` | Protocol document (search string, eligibility criteria, etc.) |
| `protocol_databases` | Individual databases searched (Scopus, PubMed, etc.) |
| `protocol_database_files` | Files imported per database (BibTeX exports) with import stats |

### Workflow

```
Import .bib/.nbib/.ris  →  screening_records (status=unclassified)
                              ↓  user reviews in Screening page
                         accepted → articles (full metadata, QA, analytics)
                         rejected / duplicate → stay in screening_records only
```

**Never insert directly into `articles` from an import.** Imported records always go to `screening_records` first.

### Key fields

- `study_id` on `articles`: assigned manually during the review (most articles have none — this is normal)
- `source_database` on both tables: the name of the protocol database (e.g. "ACM", "Scopus")
- `review_id`: every row in every table is scoped to a review — always filter by it via `inActiveReview()`

---

## Architecture

```
src/
  pages/           # Route-level page components (lazy-loaded)
  components/      # Shared and feature-specific components
    ui/            # shadcn/ui primitives — do not modify these
    article/       # Article detail sub-components
    analytics/     # Chart sections
    screening/     # Screening workflow dialogs
    protocol/      # Protocol editor sub-components
  lib/             # Business logic and Supabase queries
  hooks/           # Custom React hooks
  contexts/        # Auth user ID and current review contexts
  integrations/
    supabase/
      client.ts    # Supabase client
      types.ts     # Auto-generated DB types (do not edit manually)
  test/            # Vitest test files

supabase/
  migrations/      # SQL migration files
  functions/       # Deno edge functions (extract-pdf, chat-with-pdf, sync-dois)
    _shared/       # Shared utilities for edge functions
```

The app uses `lazy` + `Suspense` for all page components. Routing is in `src/App.tsx`.

---

## Key Conventions

### File naming
- `kebab-case` for lib utilities, hooks, and non-component files (`article-schemas.ts`, `qa-assessments.ts`)
- `PascalCase` for React component files (`ArticleDetail.tsx`, `AppLayout.tsx`)

### TypeScript
- Use `type` keyword, not `interface` (project-wide convention)
- Types are derived from the generated Supabase `Database` type in `src/integrations/supabase/types.ts`
- Path alias `@/` maps to `src/` — use it everywhere

### React patterns
- **Server state** always via TanStack React Query (`useQuery`, `useMutation`) — never `useState` + `useEffect` for data fetching
- **Forms** via react-hook-form + Zod schemas (see `src/lib/article-schemas.ts` for examples)
- Functional components only; no class components
- New UI components use shadcn/ui primitives from `src/components/ui/`

### Exports
- Named exports for lib utilities and hooks
- Default exports for page and component files

### Styling
- Tailwind CSS only — no inline styles, no CSS modules
- `cn()` utility from `src/lib/utils.ts` for conditional class merging

---

## Environment Setup

Two env vars are required:

```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```

Copy from `.env.local` for local development. The CI workflow uses placeholder values so PRs from forks work without secrets.

---

## Testing

- **Runner:** Vitest with jsdom environment
- **Test files:** `src/test/**/*.{test,spec}.{ts,tsx}`
- **Setup:** `src/test/setup.ts`
- Supabase client is mocked in tests — integration tests that need a real DB are marked `.integration.test.ts` and may require real credentials

Run a single test file:
```bash
npx vitest run src/test/article-schemas.test.ts
```

---

## Supabase & Edge Functions

- **Generated types** are in `src/integrations/supabase/types.ts` — regenerate with `supabase gen types typescript` after schema changes
- **Migrations** go in `supabase/migrations/` — create them with `npx supabase migration new <name>`
- **Edge functions** are Deno (TypeScript). Deploy with `supabase functions deploy <function-name>`
- `extract-pdf` and `chat-with-pdf` require a valid JWT (`verify_jwt = true`)
- `sync-dois` does not require JWT (`verify_jwt = false`)

---

## CI/CD

Every PR to `main` runs (`.github/workflows/ci.yml`):
1. `npm run typecheck`
2. `npm run lint`
3. `npm test`
4. `npm run build`

All four must pass. Push to `main` triggers automatic deployment to GitHub Pages.

**Production base path is `/myRSL/`** — do not use absolute paths starting with `/` for assets or internal navigation; use the router's `Link` component or relative paths.

---

## Database Migrations Workflow

1. Create the file with `npx supabase migration new <name>`.
2. **Apply it to the local Docker database first** (a dump of production, port 54322) with `npx supabase db push` (local is the default target) and test the app against it.
3. Regenerate types: `npx supabase gen types typescript`. Write only the TypeScript to `types.ts`: no CLI warnings, no BOM (PowerShell redirection adds both).
4. Apply to the **remote** project only when the user asks, and **before** merging the PR that depends on it: `npx supabase db push --remote --dry-run`, check the list, then `npx supabase db push --remote`.
5. List pending migrations in the PR description.

The remote apply is done by the agent when the user requests it (the user is not expected to run Supabase commands).

**Keep the migration history aligned.** `db push` records each migration under its file's version number.

- **Never** change the schema with the MCP `apply_migration` tool, `db query`, `psql` or the dashboard SQL editor. They either record a new version number or record nothing, and the next `db push` fails.
- If `db push` reports a history mismatch, compare with `npx supabase migration list --remote`. After confirming that the schema already matches and the user agrees, use `npx supabase migration repair --remote --status reverted <remote-only versions>` and `--status applied <local-only versions already in the schema>`.
- `npm run supabase:migrate:new` does **not** create a migration file. It sets up a Supabase project (link, `db push`, edge function deploy).

---

## Git Workflow

- **Never push directly to `main`** — always create a branch, open a PR, and let CI pass before merging
- Branch naming: use a descriptive prefix (e.g. `fix/`, `feat/`, `chore/`)
- CI checks typecheck, lint, test, and build — all must pass before merging

---

## What NOT to Do

- **Do not add Prettier** — there is no Prettier config and the team is not using it
- **Do not edit `src/components/ui/`** manually — these are shadcn/ui primitives; add new components via `npx shadcn@latest add <component>`
- **Do not edit `src/integrations/supabase/types.ts`** manually — regenerate it from the schema
- **Do not use `interface`** — use `type` to stay consistent with existing code
- **Do not fetch data with `useEffect`** — use React Query
- **Do not use absolute asset paths** — the production build is served from `/myRSL/`, not `/`
- `@typescript-eslint/no-unused-vars` is **disabled** in ESLint — do not remove unused vars just to silence a linter warning that does not exist
