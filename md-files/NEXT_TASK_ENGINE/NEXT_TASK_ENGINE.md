# NEXT_TASK_ENGINE (Dynamic, Codebase-Driven)

## Purpose
Use this file as the single source of truth when the user asks: **"What do I do next?"**
Always return exactly **one** task, chosen from the **current project condition** in code.
Do not rely on any fixed or prewritten task list.
All suggestions and completions must be tracked in:
`md-files/NEXT_TASK_ENGINE/NEXT_TASK_TRACKER.md`.



## Current Codebase Snapshot (2026-02-07)
Use this as starting context, but always re-check code before each new suggestion.


Always finish unblocked `P0` gaps before `P1`, and `P1` before `P2`.

## Selection Algorithm (Mandatory)
When user says "What do I do next?":
1. Review current code/docs relevant to the three use cases.
2. For each use case, identify:
   - Added
   - Need now
   - Later
3. Build a dependency-aware candidate set from **Need now** items.
4. Pick the single highest-priority unblocked task with the smallest useful scope.
5. Return that one task using the response contract below.
6. Write tracker row with status `Suggested` and evidence file(s).

If the user says task is complete:
1. Mark that task row `Completed` with completion date/time and note.
2. Re-run the same algorithm.
3. Suggest exactly one new task and add it as `Suggested`.

If a previously suggested task is no longer correct after code/user changes:
1. Mark it `Superseded` with date/time and reason.
2. Suggest one updated task.

## Response Contract (Mandatory)
Format every "What do I do next?" response as:
- `Task: <short task title>`
- `Why now: <one sentence tied to current codebase state>`
- `Do this: <numbered steps>`
- `Done when: <acceptance checks>`

Rules:
1. Return only one task.
2. Keep it short and actionable.
3. Do not list future tasks unless user explicitly asks.
4. Mention concrete files/routes/tables where relevant.

## Tracking Rules (Mandatory)
1. Tracker file: `md-files/NEXT_TASK_ENGINE/NEXT_TASK_TRACKER.md`.
2. Keep day sections (`Day 1`, `Day 2`, etc.) with explicit dates.
3. Every row must include date and time.
4. Required workflow:
   - On suggestion: add row with `Suggested`.
   - On completion confirmation from user: mark same row `Completed`.
   - If task invalidated: mark row `Superseded`.
5. Never delete historical rows; preserve audit trail.
6. Append evidence in notes (example: file paths, SQL file, route path, test command).

## Task ID Rule
Use dynamic task IDs in tracker:
- Format: `DYN-YYYYMMDD-XX`
- Increment `XX` for each newly suggested task on the same day.


UI REFRENCE :- https://monoai.framer.website