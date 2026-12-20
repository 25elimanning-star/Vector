# VECTOR: 1% better every day

A personal habit and goal tracker that runs on your iPhone like an app. It's free, works offline, and has no accounts or ads. Your data never leaves your phone.

- **Daily check-in** (morning + night) in under 2 minutes
- **On-pace bars** for every habit and milestone: ahead, on pace, or behind
- **The Tally** (Trends tab): totals of everything you log, with comparisons: miles walked (2,100 steps = 1 mile), hours taken back from your phone and extra hours of morning (both measured against your starting point in SYSTEM → Starting point), reps per exercise, height climbed in pull-ups (~0.55 m each), and meals cooked (~$10 saved each vs takeout). Change these assumptions at the top of `js/totals.js`.
- **1% meter**: your real progress compared with a perfect 1%-a-day year (1.01^365 ≈ 37.8×)
- **Focus mode**: build one habit at a time, then graduate to the next
- **Daily EDGE**: one small (or bold) challenge outside your normal day
- **Challenges**: day-count push-ups and more
- **Weekly review** every Sunday, with history

---

## 1. Put it online (one time, about 10 minutes)

You need a free GitHub account. It hosts the app's files. Your personal data is **not** uploaded; it stays on your phone.

1. Go to **github.com** and sign in.
2. Click the **+** in the top-right → **New repository**.
3. Repository name: `vector` (or anything you like). Choose **Public**. Click **Create repository**.
4. On the next page, click the link that says **"uploading an existing file"**.
5. On your computer, open the `habit-tracker` folder. Select **everything inside it** (`index.html`, `sw.js`, `manifest.json`, `README.md`, and the `css`, `js`, `icons` folders) and drag it all into the GitHub page.
   - Drag the *contents*, not the `habit-tracker` folder itself.
6. Wait for the files to finish uploading, then click **Commit changes** at the bottom.
7. In your repository, click **Settings** (top bar) → **Pages** (left side).
8. Under **Branch**, choose **main** and **/ (root)**, then click **Save**.
9. Wait 1–2 minutes and refresh. The Pages screen will show your link:
   `https://YOUR-USERNAME.github.io/vector/`

> "Public" means anyone could see the app's *code*. They can't see your habits, notes or progress, because those live only on your phone.

## 2. Add it to your iPhone home screen

1. Open the link from step 1 in **Safari** (it has to be Safari).
2. Tap the **Share** button (square with an arrow) → **Add to Home Screen** → **Add**.
3. From now on, always open VECTOR **from the home screen icon**.

⚠️ **Important:** the home screen app keeps its own data, separate from Safari. Don't log in the Safari tab; use the icon. **Deleting the icon deletes its data**, so save a backup first.

**Tip:** put the icon in your dock so check-ins are one tap away.

## 3. Daily reminders (free)

iPhone doesn't let free offline web apps send notifications, so use the Reminders app:

1. Open **Reminders** → new reminder: `VECTOR morning check-in`.
2. Tap **ⓘ** → turn on **Date** and **Time** (pick your wake time) → **Repeat: Daily**.
3. Make a second one at night (e.g. 10:30 PM): `VECTOR night check-in`.

## 4. Back up and restore

Your data lives only on your phone, so make a backup file every week. The app shows a reminder when one is due.

**Back up:** Home banner → **SAVE**, or **SYSTEM → Backup + Restore → SAVE**. The share sheet opens. Choose **Save to Files → iCloud Drive** (make a folder called `VECTOR backups`).

**Restore** (new phone, or after deleting the icon): **SYSTEM → Backup + Restore → RESTORE** → pick your newest `vector-backup-YYYY-MM-DD.json`. This replaces everything currently in the app with that file.

## 5. Updating the app

The data has a version number. Updating the code never wipes your data, and old data is upgraded automatically.

To update:
1. Ask Claude (or edit the files yourself) to make the change.
2. In your GitHub repository click **Add file → Upload files**, drag in the changed files (keep the same folders), and **Commit changes**.
3. Open the app on your phone. It checks for new files in the background, so **close and reopen it once** and the update is there.
   - Want an "Update ready" banner right away? In `sw.js`, change `VERSION = 'vector-v1'` to `'vector-v2'` (then v3, and so on) and upload that too.
   - If you add a **new** file, also add its name to the `FILES` list in `sw.js`.

Save a backup before big updates, just in case.

## 6. Seasons: warm-up, then January 1

Before your season start date (default **Jan 1**), the app runs in **warm-up mode**. Use it to test everything and adjust your habits. On Jan 1 the season starts at **Day 1**: pace math, the 1% meter and the day-count push-ups all restart. Nothing is deleted.
Next year: **SYSTEM → Season** → set the start to the new Jan 1.

## 7. Changing things

**Most changes happen inside the app (SYSTEM tab):**
- Identity lines, habits (name, type, target, days per week, when/then plan, tiny version), milestones and steps
- Focus habit and queue order
- Challenges (on/off, scale, daily max)
- Your own EDGE challenges
- Private mode, sound, calm motion, app name

**Changes in the code (easy places to look):**

| What | File |
|---|---|
| Colors and glow | `css/style.css` → `:root` at the top |
| On-track thresholds, 1% rules, focus length | `js/logic.js` → `CONFIG` at the top |
| Daily EDGE challenge lists, science notes | `js/content.js` |
| Starting habits (first launch only) | `js/defaults.js` |

## How the numbers work

- **Habit bar**: your hit rate (60% last 7 days + 40% last 30 days) compared with your target (e.g. 6/7 = 86%). The white line on the bar is the target. Green = on track, yellow = slipping, red = behind. The first 3 days show "calibrating".
- **Milestone bar**: % done compared with % of time used. The ▼ marker is where an even pace would put you. Fill past it = ahead.
- **Impact (5 bars)**: Keystone 5 → Minor 1. Habits are sorted by impact on Home, and impact weights your day score and overall score, so missing a keystone habit costs more than missing a minor one. Change it in each habit's editor.
- **Path to goal**: tap any habit. A path starts from your first log and moves you to the full goal in steps (wake and sleep: 14 days; steps: 60; screen time: 180). Each day's check-in is judged against *today's step*, not the final goal. "Ahead 3D" means your recent logs already match the step 3 days from now. Change the length, restart, or turn it off on that page.
- **Legs / Push / Pull**: one exercise a day on a 3-day rotation. Each time an exercise comes back, its target rises (squats +3, push-ups +2, pull-ups +1, starting at 60 / 40 / 40). Do the reps in sets through the day. Extra reps bank toward your pace for that exercise. Edit the numbers in SYSTEM → Challenges.
- **The Tally** (Trends tab): totals of everything you log, with comparisons: miles walked (2,100 steps = 1 mile), hours taken back from your phone and extra hours of morning (both measured against your starting point in SYSTEM → Starting point), reps per exercise, height climbed in pull-ups (~0.55 m each), and meals cooked (~$10 saved each vs takeout). Change these assumptions at the top of `js/totals.js`.
- **1% meter**: a day where you hit 80%+ of your habits = +1%, 50–79% = +0.5%, EDGE done = +0.25%, no check-in = 0% (a gap, not a loss).
- **Chains** follow "never miss twice": one miss cracks a chain (◇), two misses in a row break it.
- **Focus**: 14 days per habit; it graduates at 11/14 hits. Research suggests habits take ~66 days to become automatic, so graduated habits stay tracked.

Science sources are summarized in **SYSTEM → The Science**.

## Files

```
index.html       the page
manifest.json    makes "Add to Home Screen" work
sw.js            offline support + updates
css/style.css    the look and animations
js/app.js        boot, tabs, backup
js/db.js         saving on the phone, data versions, export/import
js/logic.js      all the math
js/charts.js     hand-drawn SVG charts
js/ui.js         rings, bars, pop-ups
js/sound.js      sound effects (generated, no audio files)
js/content.js    EDGE challenges + science notes
js/defaults.js   starting data
js/views/        each screen
icons/           app icons
```
