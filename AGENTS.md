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

- The Playwright skills in `.claude/skills/playwright-*` are vendored from `node_modules/playwright-core/lib/tools/skills/`; after upgrading Playwright, re-sync them instead of editing them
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

This repository tests its design with `@tanstack/oracles`. An oracle
captures the code's design as laws and enforces them against an independent
model. Work oracle first, production second.

**Who owns what.** The laws belong to the people who maintain this
repository: what the code promises, the authority for each promise, and its
limits. Propose a law, but do not adopt or change one without their
approval. The production code that the oracles own is yours. Whenever you
change it, do a good job, not a minimal or lazy one: the fast, small,
elegant version, as an optimizing compiler for the oracle would write it.
Anything that keeps every oracle passing is allowed, so a big refactor is
fine when it makes the code better; the oracle is the review. Keep it in
proportion to the task: improve the code the work touches, and when you see
a larger win elsewhere, offer it instead of turning the task into a long
optimization project.

**How the work goes.**

- **Probe first.** Before you propose anything, call the real code with
  small scripts and show what they print. Every law and every finding comes
  with a probe that can be rerun.
- **Propose the laws, then build only the approved ones.** Each law is a
  "For every …" sentence with where its promise is written: the docs, a
  test, or a maintainer's decision. A question nobody has decided is fine:
  state it as a limit.
- **Red first, like TDD, but the oracle goes red.** A bug becomes a law and
  a history that fail on the unchanged code. Then fix production at once,
  and show the run going green.
- **Never weaken or quarantine an oracle:** no skip, no `test.fails`, no
  loosened expectation, no switch that turns a check off.
- **Build the strongest model the laws need.** Compare every observable
  result they speak about. The model states the rule a user relies on,
  never the code's algorithm, even when the docs describe that algorithm.
  Give each law a calibration: a wrong answer the check must reject.
- **Run the oracles only through the gap check, never Vitest alone.** It
  prints each test file's result first, then each gap as it is judged, and
  ends with one `oracle-gaps: done` line. A run
  can take minutes: start it in the background with output to a log at a
  path of its own (never a fixed path under `/tmp`), and read the new lines
  every few seconds, acting on a failure first. Stop a
  run only by the process ID you recorded, never by name.
- **Green is not done.** A gap is a change to the owned code that no law
  notices. There are no equivalent mutants: never call one equivalent.
  Widen the histories or the check until the oracle sees it, and keep going
  until a bug or a design question turns up.
- **Report classes of bugs:** the rule broken, and the measured share of
  generated inputs that break it. Never call one minor.

**Skills.**

- To explore an area of the code (or the whole repository), find where an
  oracle would help, or propose a new one, read
  `node_modules/@tanstack/oracles/skills/oracles-explore/SKILL.md` in full
  and follow it.
- Before you create or change an oracle, or change production code that an
  oracle owns, read `node_modules/@tanstack/oracles/skills/oracles-design/SKILL.md`
  in full and follow it.
- Before you review oracle work, read
  `node_modules/@tanstack/oracles/skills/oracles-review/SKILL.md` in full.
- Before you act on review findings, read
  `node_modules/@tanstack/oracles/skills/oracles-evaluate-review/SKILL.md` in
  full.
- Lint: not available here (the oracle ESLint plugin needs typescript-eslint, which does not support TypeScript 7 yet). Run `bun run check` (oxlint) instead.
- Typecheck each oracle file after you edit it (Vitest strips types without
  checking them).
- Oracle files: `lib/__tests__/*.oracle.test.ts`. Gap check: `bun run test:oracles` (add any newly owned file to its `--source` list).

<!-- END @tanstack/oracles -->
