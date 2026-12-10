# Changelog

All notable changes to `n8n-nodes-pitch` are documented in this file.

## [1.1.1] - 2026-12-10

### Changed

- **Job: Wait For Completion**: **Max Wait Time** moved into a new **Options** collection, as on **Folder: Move**. Workflows that set it at the top level fall back to the default of 120 seconds until you set it again under **Options**.

## [1.1.0] - 2026-12-04

### Added

- **Folder: Create**: create a folder in a teamspace or the private space, at the top level or inside a parent folder (`POST /folders`).
- **Folder: Get Many**: new **Shared With Me** option lists the folders other members shared with you from their private spaces, with their `owner`.
- **Presentation: Get**: new **Include Images** option returns the images placed on the slides, each with its URL, slide and media library name.
- **Template: Get Many**: new **Source** option (Workspace or Gallery). The template dropdown now uses it too.
- `builderHint` metadata for the n8n AI workflow builder.

### Changed

- Upgraded `@n8n/node-cli` to 1.5. CI and publishing run on Node.js 24.
- The node category "Marketing" is now "Marketing & Content", as n8n requires.
- Placeholders start with "e.g.", error messages name parameters by their display name, and UI text no longer uses dashes.
- Updated the moved n8n documentation links in the README, and added the Pitch OpenAPI specification link.
- The smoke suite covers the new options and now runs 79 assertions.

### Deprecated

- The **Include Gallery Templates** option of **Template: Get Many** follows the API deprecation. It still works, but **Source** takes precedence when set.

## [1.0.0] - 2026-08-24

### Added

- **Pitch** node covering the whole Pitch public API (`api.pitch.com/api/v1`), usable as an AI Agent tool:
  - **Presentation**: Create From Template (single or JSON multi-batch, with variable substitution and target teamspace/folder dropdowns), Get (metadata, variables, content as Markdown incl. hidden slides), Search by title, Update Variables, Rename, Move.
  - **Presentation Link**: Create, Update (incl. disable/re-enable, passcode, visitor-email gate, PDF download, duplication, engagement analytics, expiry), Get Many, Get Analytics (windowed intervals + per-slide breakdown), Get Many Visits, Get Visit (per-slide dwell time).
  - **Folder**: Get Many (teamspace or private space), Rename, Move.
  - **Template**: Get Many (optionally with Pitch's gallery), Get with variables.
  - **Teamspace**: Get Many, Get. **Workspace**: Get Current with plan usage. **Job**: Get, Wait For Completion.
- **Pitch API credential** (personal API key, `X-API-KEY` header) with a real credential test against `GET /workspaces/current`.
- Asynchronous jobs (creation, variable updates, large moves) are followed to completion by default with a configurable **Max Wait Time**, or returned immediately as a `job_id` — the Job resource also polls agent jobs started through Pitch's MCP server.
- Cursor pagination handled transparently on the paginated list endpoints — folders, templates, teamspaces and link visits (**Return All** or **Limit**). Title search is capped at 100 results by the API itself; a presentation's links come back unpaginated.
- Actionable error messages: the API's own message is surfaced, 429 answers explain the shared per-user rate-limit allowance, job failures carry the job's error text, and every error names the failing item in multi-item runs.
- Move results keep one output shape (`moved_items`/`total_items` at the top level) whether the API answers synchronously or through a job, so downstream expressions stay stable.
- End-to-end smoke suite (68 assertions against a mock Pitch API server, with production-shaped wrapped errors) — `npm run test:smoke` after a build.
