# Git Commits

Raycast extension to browse recent Git commits across multiple projects.

## Features

- **Multi-project support** — point to a directory containing Git repos, switch between them via dropdown
- **Search** — filter commits by message with 50ms debounce
- **Copy actions**:
  - `Enter` — copy short SHA
  - `Cmd+M` — copy commit message
  - `Cmd+Shift+C` — copy full SHA
- **Display options** (submenu) — toggle visibility of SHA, initials, and date; switch between absolute and relative time
- **Persistent settings** — selected project and display preferences are remembered across sessions

## Commit Format

Each list item shows:

| Part | Location |
|------|----------|
| Commit message | Title (left) |
| Short SHA | Accessory (right, grey) |
| Author initials | Accessory (right, grey) |
| Date / relative time | Accessory (right, grey) |

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start development server:
   ```bash
   npm run dev
   ```

3. Open Raycast, search for **Recent Commits**

4. Set the **Projects Directory** preference to a folder containing your Git repositories

## Preferences

| Name | Description | Default |
|------|-------------|---------|
| Projects Directory | Path to directory containing Git repos | — (required) |
| Commit Count | Number of commits to load | 200 |
