# Mizan

A personal life organizer inside WordPress: three things a day, an inbox, a
board, and (in later phases) goals across seven life areas, health, money,
decisions and a weekly review written from what you log.

Built on [NovaWork](https://github.com/unistudioco/novawork) by UniStudio
(GPL-2.0-or-later), with permission: its design system, icons, REST and data
layer, dialog, dropdowns and view loop are reused here.

## Status

| Phase | What | State |
|---|---|---|
| 1 | Today (your three), Inbox, Board | ✅ v0.1.0 |
| 2 | Health: workout sessions and program, body (weight, photos) | next |
| 3 | Health: meals library, week plan, macros | |
| 4 | Money: income, spending, debts, wishlist | |
| 5 | Goals, Decisions | |
| 6 | Weekly review with Claude, reminders | |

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

Data lives in the WordPress database (`{prefix}mizan_tasks`), never in this
repository. REST API: `/wp-json/mizan/v1/` (`sync`, `tasks`).

## License

GPLv2 or later. See [LICENSE](LICENSE).
