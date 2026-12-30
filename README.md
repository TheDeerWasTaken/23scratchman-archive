# 23ScratchMan — Local-First Scratch Archive

A complete, self-contained archive website and resumable overnight scraper for **23ScratchMan** on Scratch. Designed as a light-mode, black-and-red companion experience for a personal portfolio site.

## Folder Structure

```text
23scratchman-archive/
├── scrape_scratch.py      # Resumable overnight scraper (REST API + HTML comments)
├── requirements.txt       # Python dependencies
├── README.md              # This guide
├── index.html             # Mock Scratch Profile page
├── projects.html          # Full searchable/sortable catalog (all ~217 projects)
├── project.html           # Dynamic project detail page (?id=<project_id>)
├── styles.css             # Light mode, black & red bouncy design system
├── app.js                 # Zero-live-API frontend loader & interactive UI
├── data/
│   ├── archive.json       # Exported archive data (ships with sample placeholder)
│   ├── archive-data.js    # Offline file:// wrapper setting window.SCRATCH_ARCHIVE
│   ├── checkpoint.json    # Created automatically during scraping for resume
│   └── scrape.log         # Timestamped run log created automatically
└── assets/
    ├── avatar.svg         # Placeholder avatar (replaced by downloaded profile pic)
    └── thumbnails/        # Local thumbnails downloaded by scrape_scratch.py
```

## 1. Install Dependencies

Requires Python 3.9+.

```bash
cd 23scratchman-archive
python3 -m pip install -r requirements.txt
```

## 2. Quick Smoke Test (Optional)

Test the scraper on the first 3 projects before running overnight:

```bash
python3 scrape_scratch.py --max-projects 3
```

## 3. Run the Full Overnight Scrape

```bash
python3 scrape_scratch.py
```

On macOS/Linux, keep it safe in the background or overnight:

```bash
nohup python3 scrape_scratch.py > data/stdout.log 2>&1 &
tail -f data/scrape.log
```

### Options

| Flag | Default | Purpose |
| :--- | :--- | :--- |
| `--username` | `23ScratchMan` | Target Scratch account |
| `--delay` | `0.85` | Base pause (seconds) between requests |
| `--jitter` | `0.35` | Random extra wait added per request |
| `--max-retries` | `6` | Exponential backoff retry count for 429/5xx |
| `--max-projects` | `None` | Optional limit for testing |

### Resuming if Paused or Interrupted

Press `Ctrl+C` at any time. Every completed step, project, remix list, comment thread, and downloaded asset is saved atomically to `data/checkpoint.json`. Simply run the exact same command again to pick right back up:

```bash
python3 scrape_scratch.py
```

To force a completely fresh scrape later, delete `data/checkpoint.json` first.

## 4. What Gets Exported

- **Profile info**: id, username, join date, country, "About me", "What I'm working on", `scratchteam` flag, local avatar in `assets/avatar.<ext>`.
- **Social lists**: complete followers and following lists.
- **Favourites**: favourited projects list with metadata and local thumbnails.
- **All shared projects (~217)**: ordered list with id, title, instructions, notes & credits, created/modified/shared dates, stats (views, loves, favorites, remixes), Scratch URL, TurboWarp URL, local thumbnail in `assets/thumbnails/<id>.<ext>`, full remix list, and **all comments with nested replies**.
- **Profile comments**: all top-level comments and nested replies parsed from `scratch.mit.edu/site-api/comments/user/23ScratchMan/`.
- **Dual offline export**: `data/archive.json` (for HTTP hosting) and `data/archive-data.js` (`window.SCRATCH_ARCHIVE = ...` so opening `index.html` directly via `file://` works with zero CORS errors).

## 5. View & Host the Website

- **Instant offline preview (`file://`)**: Double-click `index.html`. It automatically loads `data/archive-data.js`.
- **Local HTTP server**:
  ```bash
  python3 -m http.server 8000
  ```
  Then open `http://localhost:8000`.
- **Portfolio link**: Deploy the entire `23scratchman-archive/` folder as a static subdirectory (e.g., `/scratch-archive/`) on any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages). Update the `BACK_TO_PORTFOLIO` link in `index.html`, `projects.html`, and `project.html` (currently pointed to `https://shaheer.tfwgsites.com/`).

## Notes on Sample Data

Before running `scrape_scratch.py`, the site renders with a clearly marked sample placeholder dataset (`"is_sample": true` in `data/archive.json`) using `23ScratchMan`'s real public bio and real project titles so you can immediately preview every page, hover animation, and layout. Once `scrape_scratch.py` finishes, it overwrites both `data/archive.json` and `data/archive-data.js` with the complete live archive and replaces the placeholder thumbnails with local files.

## Backfilling Local Avatars (Existing Checkpoint)

If you already ran `scrape_scratch.py` earlier, **keep `data/checkpoint.json`** and simply rerun:

```bash
python3 scrape_scratch.py
```

The updated script automatically downloads missing deduplicated profile pictures into `assets/avatars/` for all followers, following, profile commenters, and project commenters without re-fetching any completed projects or comment pages, then regenerates `data/archive.json` and `data/archive-data.js`.

## Additional Pages & Views

- `projects.html?view=favorites` — Full searchable/sortable Favourites catalog.
- `users.html?tab=followers` and `users.html?tab=following` — Full searchable/paginated community directory with local avatars and monogram fallback.
- `project.html?id=<id>` — Fixed two-column layout with locked 4:3 TurboWarp stage, scrollable Instructions / Notes & Credits sidebar cards, Remixes preview + modal, and paginated comments.
