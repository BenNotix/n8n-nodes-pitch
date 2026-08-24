# Changelog

All notable changes to `n8n-nodes-pitch` are documented in this file.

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
