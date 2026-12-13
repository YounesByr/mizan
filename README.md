# Mizan

A personal life organizer inside WordPress: three things a day, an inbox, a
board, and (in later phases) goals across seven life areas, health, money,
decisions and a weekly review written from what you log.

Built on [NovaWork](https://github.com/unistudioco/novawork) by UniStudio
(GPL-2.0-or-later), with permission: its design system, icons, REST and data
layer, dialog, dropdowns and view loop are reused here.

## What it does (v1.0.0)

| Screen | |
|---|---|
| Today | Your three (max 3), this week's minimums, coach note, wishlist top 3, done today, open tasks by area |
| Inbox | Capture a task or an idea in one line; sort it to today or Next |
| Board | Now / Next / Later / Done with drag, area filter |
| Goals | Seven life areas, goals with progress and one next step |
| Health · Workout | Session logger (kg, reps, RIR, rest timer, next-time load), 7-day program with weeks 1–4, records |
| Health · Body | Weight log with weekly average chart, goal weight, monthly photos |
| Health · Meals | Your meals library (ingredients → nutrition), today's 4 meals, week plan, macro targets |
| Money | Income, spending, debts with payments, wishlist (photos, categories, grid/list, drag, bought) |
| Decisions | Open questions with a date to decide; decided answers |
| Review | The week's numbers from your data, "Copy for Claude", the review with accept / reject |

**Import** (header) loads a `content.json`, or a `.zip` with `content.json` and
its photos. Personal content is imported this way, never committed here.

## Install (local, e.g. Local by Flywheel)

```sh
cd "~/Local Sites/<site>/app/public/wp-content/plugins"
git clone https://github.com/YounesByr/mizan.git
```

Activate **Mizan** in Plugins, then open **Mizan** in the admin menu (or go to
`/mizan`). Only administrators of the site can open it.

Update: `git pull` inside the plugin folder. `assets/dist` is committed, so no
build step is needed to run it.

## Develop

```sh
npm install
npm run build      # assets/src → assets/dist
npm run dev        # Vite dev server on :5176; add define( 'MIZAN_DEV_SERVER', 'http://localhost:5176' ); to wp-config.php
composer install   # dev tools only
composer test      # phpcs (WPCS) + phpstan level 6
```

Data lives in the WordPress database, never in this
repository. Tables: `{prefix}mizan_tasks`, `{prefix}mizan_items` (every other record, typed in `src/Data/ItemTypes.php`).
REST API: `/wp-json/mizan/v1/` (`sync`, `tasks`, `items`, `media`, `settings`, `import`).

## License

GPLv2 or later. See [LICENSE](LICENSE).
