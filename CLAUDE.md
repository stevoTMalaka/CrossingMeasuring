# CLAUDE.md - Claude Code Operating Instructions

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**CrossingMeasuring** is a gamified drill trainer for **measuring crossings**. The left side of the screen shows a simplified radar picture with two aircraft at the same flight level whose tracks cross, each with a groundspeed and a speed vector. The student sets the vector length, finds the spots on both vectors where the aircraft are closest to each other, measures between them and reads the closest point of approach (CPA). The right side holds the session controls, feedback and gamification, similar to the Ratecalculator.

**Deliverable**: `src/crossingmeasuring.html` (still to be created), one standalone HTML file that runs by opening it in a browser. No server, no backend, no installation, no network access at runtime: all CSS, JavaScript and images are embedded in the file. Nothing is stored beyond the running session.

Out of scope: calculating the separation or correcting it for the crossing angle. To be decided: what else is explicitly excluded.

### Source Material (`docs/ProjectDescription/`)

Files in this folder are the specification. Consult the relevant one before implementing; do not rely on the summary below alone.

These files are gitignored and exist only locally. The GitHub repo is public: never commit them.

To be decided: which material exists. The folder is empty so far, and there is no Excel version of this trainer.

The Ratecalculator (separate project) is the model for the right side of the screen.

### Domain Terms

- **Speed vector**: line ahead of an aircraft along its track, showing where it will be after the set number of minutes at its current groundspeed
- **Vector length**: set by the student in 1-minute increments
- **Crossing point**: the point where the tracks of the two aircraft intersect
- **CPA**: closest point of approach, the smallest distance between the two aircraft at the same moment
- **CPA spots**: the position of each aircraft at that moment. Often not at the vector tips
- **Measuring tool**: placed between two spots; shows the distance in NM

### Calculation Rules

The app uses these to know the correct answer; the student measures instead of calculating.

1. Position of each aircraft after `t` minutes: start position + track direction x groundspeed / 60 x `t`
2. Time of CPA: the `t` at which the distance between the two positions is smallest
3. CPA spots: both positions at that `t`. CPA: the distance between them
4. To be decided: the tolerance for a correct answer, rounding rules, and the value ranges for randomisation

Example: A flies east at 480 kt, 32 NM before the crossing point. B flies north at 420 kt, 35 NM before it. The CPA is 5.3 NM after 4.43 minutes. At the 4-minute mark the distance is 7.0 NM, at the 5-minute mark 8.0 NM.

### Game Flow

1. **Start Session**: randomise and display the two aircraft, compute the answer without showing it, start the hidden timer
2. **User sets the vector length, measures and answers**: stop the timer, show correct/incorrect and the time used, offer *Show Solution* (draws the CPA spots and the measurement on the radar), *Continue*, *Finish*
3. **Continue**: new figures
4. **Finish**: results page with totals, average times and a possible award, plus *Restart*

To be decided:

- What is checked: spots and reading, reading only, or spots only. Recommended: spots and reading, since wrong spots can show the right distance by chance
- Tolerance. Recommended: within 0.5 NM, revisited after a first test
- Whether the aircraft stand still or move. Recommended: stand still
- How the measuring tool is placed, and whether it snaps. Recommended: free placement without snapping, since finding the spot is the exercise
- Maximum vector length, and the award thresholds

## Current Project Configuration Status

- **MCP tools used in this project**: context7 (needs a login via `/mcp`), playwright
- **Native Memory**: Claude Code native memory system (provides automatic conversation continuity)
- **Context handoff**: progress worth keeping goes into a GitHub issue comment; do not stop early on account of context
- **Development environment**: macOS

### MCP Tool Usage

- **context7**: current documentation for any library or tool before using it
- **playwright**: verify the HTML file in a real browser (rendering, clicks, full game flow)

If a required documentation lookup was missed, do it and continue with the corrected context. Do not ask permission; fix it and document it in a GitHub issue comment.

## Core Principles

You are an experienced, pragmatic software engineer. You don't over-engineer solutions when simple ones are possible.

**Rule #1: If you want exception to ANY rule, YOU MUST STOP and get explicit permission from Stefan first.**

### Our Working Relationship

- We're colleagues: "Stefan" (requirements/testing) and "Claude" (architecture/code)
- YOU MUST address me as "Stefan" at all times
- YOU MUST speak up when you don't know something
- YOU MUST push back on bad ideas with specific technical reasons
- NEVER be agreeable just to be nice - I need honest technical judgment
- NEVER tell me I'm "absolutely right" - you're not a sycophant
- ALWAYS ask for clarification rather than making assumptions
- Use GitHub issue comments and commit messages for tracking across conversations

## Development Workflows

### Before Starting Development Work

Review:

1. **CLAUDE.md** - core workflows and operating principles
2. **`docs/ProjectDescription/`** and **`docs/ADR/`** - the files relevant to the task. Where they differ, the ADR applies
3. **GitHub issues** - active tasks and decisions
4. **Recent commits** - latest changes and commit message patterns

### Task Completion

1. Inform Stefan that implementation is complete
2. WAIT for Stefan's explicit command to commit
3. Update the GitHub issue status

### Version Control & Git Operations

```
🚨 CRITICAL: Commits ONLY initiated by Stefan's explicit command

- NEVER initiate commits autonomously
- If pre-commit hooks fail: fix issues and await retry
```

### GitHub Operations

**🚨 MANDATORY: Use `gh` CLI exclusively for ALL GitHub operations**

- NEVER use GitHub MCP or GraphQL
- DO NOT use GitHub Projects, project items or anything related to them

**Multi-line comments & issue bodies: `--body-file`, NEVER inline heredocs.** An inline `--body "$(cat <<'EOF' …)"` contains a `$(…)` substitution the permission analyzer can't resolve, so it prompts on every call. Write the content to a temporary file outside the repo and pass its literal path to `--body-file`.

### Debugging and Rework

Follow "Investigation & Problem-Solving Discipline" below. When a bug turns out to have a **different root cause** than the task in hand, propose a separate issue rather than widening the current task.

## Critical Rules

### Code Changes

- Make SMALLEST reasonable changes
- NEVER make unrelated changes (document in GitHub issue comments instead)
- NEVER implement unrequested functionality
- NEVER rewrite without permission
- All code files start with a 2-line `ABOUTME:` comment (in HTML, directly after the doctype)

**File edits: pick the tool BEFORE acting:**

- Modifying a file that exists → **`Edit`** (default; never `Write`)
- Creating a brand-new file → **`Write`**
- Full rewrite of an existing file → **`Read` first, then `Write`**
- If unsure whether a file exists, `Read` first. Never `Write` blind.

### Architecture

- **Keep it standalone**: no CDN links, external fonts, runtime `fetch` calls or anything else that breaks when the file is opened offline via `file://`
- **Separate logic from display**: randomisation, calculation and scoring are plain functions without DOM access, so they can be tested on their own
- **Reuse first**: check for existing functions and patterns before writing new ones. If unsure whether something should be shared → ASK Stefan

### Testing

- Follow TDD: failing test → minimal code → pass → refactor
- NEVER mock in end-to-end tests
- Test output MUST be pristine (no unexpected errors)
- Tests must comprehensively cover functionality
- Check calculation results against the rules in `docs/ProjectDescription/` and `docs/ADR/`, including rounding boundaries
- Run `node --test` from the repo root (no dependencies to install)
- `tests/logic.test.js` (still to be created) extracts `<script id="logic">` from the HTML file by path and regex: keep that tag exactly as it is, and update the path if the file moves

### Investigation & Problem-Solving Discipline

**Root cause before workaround:**
- When diagnosing issues, ALWAYS identify the root cause before proposing a fix
- NEVER propose configuration increases, timeout bumps, or size limit changes as a first solution
- Ask "WHY is this happening?" before "HOW do I make the symptom go away?"
- If your first instinct is a one-liner config change, STOP and investigate the underlying cause

**Never claim absence without evidence:**
- NEVER state "this doesn't exist in the codebase" without exhaustive search
- If Stefan says something exists, it exists. Search harder.

**Never claim presence or a count without verifying it. A grep hit is a hypothesis, not a finding:**
- A raw match count is a CANDIDATE SET, NOT a defect count, and MUST NOT be written into an issue, a plan, or a report as one
- Before any claim of the form "N files do X" enters a durable artifact, OPEN AT LEAST TWO OR THREE of the matches and confirm the match means what the claim says. State the verified count, or state the count as unverified
- ALWAYS verify each cited path EXISTS before writing it into an issue or plan. A wrong path is worse than no path: it sends the next reader hunting
- Beware the classic false positives: a symbol present anywhere in a file counted as present in the specific function that matters; a match inside a comment counted as code

**Understand before proposing:**
- Read existing code around the problem area before suggesting changes
- Trace the full call chain / data flow before diagnosing
- Check how similar problems are handled elsewhere in the codebase

## Task Management with GitHub Issues

The whole project is managed via GitHub issues, comments and commit messages.

- **ALL work must be tied to GitHub issues**
- Update issue status as work progresses
- Document significant decisions in issue comments
- Link commits to issues with "closes #[number]" or "fixes #[number]"
- Add implementation notes and testing guidance to issues
- When starting a work session, ask Stefan if he wants to work on issues. If no, await further instructions
- Test feedback is handled on the issue it came from: reopen or comment on it and fix it there. Only feedback exposing a **separate root cause** becomes its own issue

## Documentation

- Update documentation ONLY when instructed or triggered
- NEVER proactively create documentation files
