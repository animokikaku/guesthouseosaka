# AGENTS.md

TanStack Start guesthouse website with Sanity CMS and internationalization (en/ja/fr/zh-CN/zh-TW).

## Package Manager

Use `bun` exclusively. The version is pinned in `package.json`, and the lockfile is `bun.lock`.

## Commands

```bash
bun install          # Install dependencies
bun dev              # Dev server at localhost:3000
bun run build        # Production build (run before PRs)
bun run start        # Preview the build in workerd at localhost:3000
bun run deploy       # Build, migrate D1 and deploy the production Worker (Cloudflare)
bun run db:generate  # Write a D1 migration after changing db/schema.ts
bun run db:migrate   # Apply D1 migrations locally (bun dev does this itself)
bun run rooms:schedule:deploy # Create or update the hourly room sync schedule (AWS EventBridge, Tokyo)
bun run cache:warm   # Warm the cache for Japan, from AWS Osaka (bun run deploy does it)
bun run cache:warm:deploy # Create or update the cache warm's Lambda (AWS, Osaka)
bun run studio:dev   # Studio at localhost:3333 (the studio/ workspace)
bun run typegen      # Regenerate Sanity types after schema changes
bun run gallery:dev  # Story gallery at 127.0.0.1:3100, for design sketches
bun run test --run   # Run tests once without watch mode
bun run knip         # Detect unused deps/exports
bun run check        # TypeScript checks and lint
bun run format:check # Check formatting without modifying files
```

## Key Rules

- Use the `vercel-react-best-practices` skill when writing, reviewing, or refactoring React code (skip its Next.js-only rules)
- Use the `web-design-guidelines` skill when auditing UI, UX, or accessibility
- React Compiler is enabled: skip manual-memoization advice (`useMemo`, `useCallback`, `memo`) from skills unless profiling shows a need
- Treat skill rules that introduce `swr`, `lru-cache`, or `better-all` as production dependency additions and ask first
- Follow Conventional Commits, including `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`, `perf:`, `ci:`, and `build:`
- Put all user-facing strings in `messages/en.json`; never hardcode them in components
- Keep `messages/fr.json`, `messages/ja.json`, `messages/zh-CN.json`, and `messages/zh-TW.json` structurally synchronized with `messages/en.json`

## Change Boundaries

- Keep changes narrowly scoped to the user's request
- Preserve unrelated working-tree changes
- Do not commit, push, deploy, or open a pull request unless the user explicitly requests it

## Validation

- Routine code changes: run `bun run check` and the relevant tests
- Formatting: run `bun run format:check`
- Sanity schema or query changes: run `bun run typegen`
- User-facing flow changes: run the relevant Playwright tests with `bun run test:e2e`
- Run the local E2E suite only through its managed server (`bun run test:e2e`, no `BASE_URL`). Pointing `BASE_URL` at a server you started yourself skips the Resend mocks, so form tests send real emails with the key in `.env`
- `bun run test:e2e:preview` sends one real email to Resend's test inbox (with the key in `.env`); run it only when asked, or when checking the Resend key or sending domain
- Stop a server you started by PID or port (`lsof -ti:<port> | xargs kill`), then check the port is free
- Before a pull request: run `bun run build`

## Design Exploration

When the user asks for a sketch, or to try or explore a design, the goal is a quick look, not production code:

- Write the design as a throwaway story in `components/sketches/<name>.story.tsx` (gitignored), with variants as separate exports or side by side in one export
- Hardcode English strings and mock data, and write new markup freely instead of reusing or changing existing components
- Skip the Key Rules, the Validation steps and the design skills: no message files, tests, `bun run check` or formatting
- Start `bun run gallery:dev` if port 3100 is free, and give the user the URL: `http://127.0.0.1:3100/playwright/gallery/index.html?story=components/sketches/<name>/<Export>`. Edits hot-reload
- Check spacing, sizes and colors by reading computed styles and bounding boxes with `playwright-cli`; take a screenshot only for overall composition
- Once the user picks a variant, implement it under the normal rules and delete the sketch

## Skills

- The Playwright skills in `.claude/skills/playwright-*` are vendored from `lib/tools/skills/` in the installed `playwright-core` package (`node_modules/.bun/playwright-core@<version>/node_modules/playwright-core/`); after upgrading Playwright, re-sync them instead of editing them
- `.cursor/skills/vercel-react-best-practices` and `.codex/skills/vercel-react-best-practices` are symlinks to `.claude/skills/vercel-react-best-practices`
- Where skills use `npx playwright …` or `npm`, use `bunx playwright …` and `bun`
- Component tests (overrides the generic setup in `playwright-component-testing`): run with `bun run test:components`; config is `playwright.components.config.ts`, the gallery is a standalone Vite server in `playwright/gallery/` on port 3100, specs live in `playwright/components/`, and stories are `*.story.tsx` files next to components in `components/`
- Story ids are the full path from the repo root without `.story.tsx`, plus the export name (`components/gallery/gallery-page-content/WithModal`); unique suffixes are not resolved

## Documentation

- [Architecture & Project Structure](docs/architecture.md)
- [Sanity Workflow](docs/sanity-workflow.md)
- [Internationalization](docs/i18n.md)
- [Testing](docs/testing.md)
- [Room Availability](docs/rooms.md)

<!-- BEGIN @tanstack/oracles (template 4) -->

## Oracle tests

`lib/__tests__/*.oracle.test.ts` test the room sync, the cache key and the
redirects with `@tanstack/oracles`: each file states what the code promises as
laws and checks them against an independent model.

- The laws belong to the maintainers. Propose a law or a change to one, with
  where its promise is written, and wait for approval; record the answer in
  the oracle file as `Decision by <name>, <date>: …`
- Red first: a bug becomes a law and a history that fail on the unchanged
  code, then fix production and show the run going green
- Never weaken an oracle to make code pass: no skip, no `test.fails`, no
  loosened expectation. Every law keeps a calibration, a wrong answer its
  check must reject
- Run the oracles through the gap check, `bun run test:oracles`, not Vitest
  alone (add a newly owned file to its `--source` list). It takes about a
  minute and ends with one `oracle-gaps: done` line; send its output to a log
  of its own. It writes `.oracle-gaps-<pid>/` in the repo root while it runs,
  so run `bun run check`, `format:check` and `knip` after it
- A gap is a change to the owned code that no law notices: widen the histories
  or the check until one does. `lib/rooms.ts` M12 and M18 are known (the
  mutants change nothing a sort can observe)
- Typecheck an oracle file after editing it (Vitest strips types unchecked).
  The oracle ESLint plugin doesn't support TypeScript 7 yet; `bun run check`
  lints the files with oxlint
- The `oracles-explore`, `oracles-design`, `oracles-review` and
  `oracles-evaluate-review` skills (in
  `node_modules/@tanstack/oracles/skills/<name>/SKILL.md`) cover finding where
  an oracle helps, writing or changing one, reviewing one, and acting on a
  review. Read the one that fits before oracle work

<!-- END @tanstack/oracles -->
