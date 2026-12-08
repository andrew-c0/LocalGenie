# Dispatch as a light personal agent: comparison and plan (research, 2026-12-07)

Status: steps 1 (attached skills) and 2 (scheduler) built (`1d3412d` and `e800777`, 2026-12-07; the user tested both in the app); memory step 1 (section 3) built (`a46ae77`, 2026-12-07; the user verified it in the app); memory step 3 (search over past conversations) built (2026-12-08; the user verified it in the app); memory step 2 and steps 4 and 5 are plans. Backlog #1 in `tasks-ordered.md`. Builds on `dispatch-plan.md` (the current design).

## Goal
Make Dispatch a lighter OpenClaw/Hermes: works well with small local models (Qwen3.5-4B at 8k is the test case), runs from the tray, remembers, repeats jobs, and is extended with text files rather than code.

## Comparison
Sources: OpenClaw (blogs, secondary), Hermes Agent (README and docs), Atomic Agent by AtomicBot (README, the closest in spirit: local-first, `llama.cpp`, tuned for small models).

| Capability | Dispatch now | OpenClaw | Hermes | Atomic |
|---|---|---|---|---|
| Background loop, stop and resume, tray | Yes | Yes | Yes | Yes |
| Stable prompt prefix, notes sent last | Yes | partly | n/a | Yes |
| Small-model guards (loop, cycle, wrap-up, result budget) | Yes | - | - | Yes |
| Approvals, per-tool On/Ask/Off | Yes | Yes | Yes | Yes |
| MCP, web (with JS render), files, media tools | Yes | Yes | Yes | Yes |
| Skills | No | Markdown files | Self-written `SKILL.md` | Yes, plus Claude Code plugins |
| Scheduled and recurring runs | Yes, while the app runs | Heartbeat, cron | Cron | Cron, interval, webhook |
| Memory across conversations | No | Files | Curated files, session search | Recall, lessons |
| Shell tool | No | Yes | Yes | Yes (approval) |
| Chat channels | No | 12+ | 6+ | Telegram reports |
| Browser automation | Page reading only | Yes | Yes | Yes |
| Subagents | No | - | Yes | Fusion mode |

Not for us: subagents (GenieX serializes every request on one model), full browser automation (`web_fetch` renders JS pages), Hermes' self-writing skill loop (small models write poor skills).

## Order of work
1. Skills, attached first.
2. Scheduler (built 2026-12-07; the silent "heartbeat" is still a plan).
3. Memory across conversations (step 1 built 2026-12-07; steps 2 and 3 are plans).
4. Narrow tools (files, notify), not a shell.
5. Later: Telegram channel, grammar-constrained tool calls (depends on GenieX), model switch between tasks.

## 1. Skills (built 2026-12-07: attached skills, stored in the database; SKILL.md import and export, model-loaded skills and auto-discovery are still plans)
- A skill is a folder with `SKILL.md` (name, one-line description, numbered steps); the agentskills.io format, so existing skills can be read. Text only: no bundled scripts. User-installed only, because a skill is instructions the model obeys (injection route). Approvals still apply whatever a skill says. The Dispatch prompt ranks above skills.
- **Attached skills first.** The user (or a schedule) attaches skills to a conversation or task at creation. The app does the loading, so the model makes no decision (the weak step for small models).
- **Placement:** attached skill text goes in the system block, fixed at creation. It is not in the history, so compaction never summarises it, and it is stable text, so the server's KV cache prefills it once. The summary prompt says not to copy skill text.
- **Budget:** total skill text at most about 15% of the context window; refuse the attach beyond that, naming the size. Show the token count in the editor. Keep bodies short, as steps.
- **Compaction trigger gap (checked):** `compactionDue` (`utils/compactionTrigger.ts`) counts only the messages and the new prompt, not the system block, the tool definitions or the notes. A skill in the system block would push the real context past the threshold without a summary. Fix first: pass a fixed overhead (system block plus attached skills plus tool specs) into `compactionDue`. This also helps today's Dispatch.
- **Later, auto-discovery:** the model sees names and descriptions only (about 30 to 60 tokens each, at most 10 to 15 skills, in the stable prefix) and loads one through `use_skill`. The history keeps a stub ("Skill X is active"); the body goes in the tail message like the notes, rebuilt each request (not cached, so one or two active skills at most, oldest dropped). Behind a setting, off by default, until measured on Qwen3.5-4B at 8k.
- Show "Used skill X" on the tool card. A "Save as skill" button on a finished conversation drafts a skill, which the user approves.
- Risks: missed or wrong triggers; the skill list competes with tool definitions for context (measure the current tool definition size first); a skill that contradicts the Dispatch prompt.

## 2. Scheduler (built 2026-12-07: schedules in the database, a frontend timer, daily, weekly and interval recurrences, reuse of one conversation with optional history; see `codebase-map.md`, "Dispatch"; the heartbeat is still a plan)
Recurring schedules (daily at a time, every N hours) that start a conversation from a saved goal, notes and attached skills. Runs from the tray, with the existing approvals, resume and notifications. Needs: a rule when the model is busy (queue or skip), a load policy, and a missed-run rule after sleep or a closed app. A heartbeat is a recurring task that stays silent unless it has something to report.

## 3. Memory across conversations (step 1 built 2026-12-07; step 3 built 2026-12-08; step 2 is a plan)
Built (step 1): a small bounded memory of facts about the user (200 characters an entry, 50 entries, 2,000 characters in all), in the database (`dispatch_memories`). Each conversation keeps a snapshot taken at creation, and each scheduled run takes a fresh one. The memory sits in its own system block after the skills, so it counts in the overhead and the context breakdown. The `remember` tool only suggests a fact (no approval; the user accepts it by saving or rejects it by deleting). Details: `codebase-map.md`, "Dispatch", Memory.
Built (step 3, 2026-12-08): a search over past Dispatch conversations through the `search_history` tool, off by default (Settings > Tools). It uses SQLite FTS5 and matches words, not meaning. Dropped for now: "Go to conversation" buttons on the results (too complex, not predictable enough). Details: `codebase-map.md`, "Dispatch", Search.
Plans: step 2, memory suggestions without being asked. Keep the memory small so it does not eat a small model's window.
Defaults the user chose for these steps: review and approval required before any suggestion is kept; memory holds facts about the user, not task results; one shared memory, with a per-schedule switch (built in step 1).

## 4. Narrow tools instead of a shell (decided 2026-12-08, plan only)
No free shell or `run_command` tool: with approval as the only barrier, a planted instruction or a wrong command from a small model could do anything the user can. Build tools with a fixed job and checked inputs instead.

First:
- Files, inside the allowed folders: find by name or text, append, create folder, move or rename. Delete, if ever added, goes to the Recycle Bin and always asks.
- Notify: a Windows notification, so a scheduled run can report only when something changed.

Later:
- Open a web page or a file in its default app, always approved, never programs or scripts.
- Copy to the clipboard (reading it is left out).
- "My actions": the user writes a command in Settings with a name and description; the model can only run it by name, with no arguments in the first version.

Like the other tools, each has Off / Ask / On per Chat and Dispatch, Off by default for anything that changes files. Which ones matter is decided after the user has used Dispatch for a while.

## Decisions (user, 2026-12-07)
- Skills are stored in the database (a Dispatch skills table: name, description, body, enabled), not in a folder, so a future backup and restore covers them. The model never touches the database: the app reads the rows and puts the text in the system block (or the `use_skill` result), so storage does not change how the model uses a skill. Import and export of `SKILL.md` files keeps the agentskills.io format usable. Memory rows go in the database too.
- Schedules run only while the app is open or in the tray. A schedule that passed while the app was closed is not run at the next start, and nothing is queued. A note in the scheduler UI says so.
- Memory belongs to Dispatch only. Chat stays for quick chats and experiments with a model.
- First step: the compaction overhead fix, before skills.
