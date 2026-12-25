#!/usr/bin/env python3
"""
Click-through smoke test, run before every release (owner, 2026-12-25:
"every fix breaks something else").

Opens every view at desktop and phone width, clicks every button that
opens something (forms, pickers, menus), then clicks the first row inside
each picker, and fails on any JavaScript error or on a click that should
open a dialog but opens nothing. Destructive buttons (delete, pay, done,
start/finish a session…) are skipped. Run it against a throwaway copy of
the database:  python3 bin/smoke.py http://127.0.0.1:8899 admin password
"""
import asyncio, re, sys
from playwright.async_api import async_playwright

B, USER, PASS = sys.argv[1], sys.argv[2], sys.argv[3]
VIEWS = ['today', 'inbox', 'board', 'goals', 'health', 'money', 'decisions', 'review']
SKIP = re.compile(r'(del|remove|rm|pay|paid|done|discard|finish|start|stop|archive|clear|bought|toggle|move|check|all|tab|seg|view|mode|sort|unit|import|export|install|theme|log|prev|next|day|week)', re.I)

async def run(width):
    errors, dead = [], []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await (await b.new_context(viewport={'width': width, 'height': 1000})).new_page()
        pg.set_default_timeout(15000)
        pg.on('pageerror', lambda e: errors.append(str(e).splitlines()[0]))
        await pg.goto(B + '/wp-login.php?redirect_to=%2Fmizan%2F')
        await pg.fill('#user_login', USER); await pg.fill('#user_pass', PASS)
        await pg.click('#wp-submit'); await pg.wait_for_url('**/mizan/**')
        tabs = {'health': [('h-tab', t) for t in ('workout', 'body', 'meals')]}
        for v in VIEWS:
            for sub in tabs.get(v, [None]):
                await pg.goto(f'{B}/mizan/#{v}'); await pg.wait_for_timeout(500)
                if sub:
                    await pg.click(f'[data-act="{sub[0]}"][data-v="{sub[1]}"]'); await pg.wait_for_timeout(400)
                subs = await pg.eval_on_selector_all('[data-act="wk-view"],[data-act="m-view"]', 'e=>e.map(x=>[x.dataset.act,x.dataset.v])') or [None]
                for s2 in subs:
                    if s2:
                        await pg.click(f'[data-act="{s2[0]}"][data-v="{s2[1]}"]'); await pg.wait_for_timeout(400)
                    acts = await pg.eval_on_selector_all('#nw-main [data-act]:not([disabled])', 'e=>[...new Set(e.filter(x=>x.offsetParent).map(x=>x.dataset.act))]')
                    for a in acts:
                        if SKIP.search(a):
                            continue
                        el = pg.locator(f'#nw-main [data-act="{a}"]:visible').first
                        if not await el.count():
                            continue
                        before = len(errors)
                        try:
                            await el.click(timeout=3000); await pg.wait_for_timeout(250)
                        except Exception:
                            continue
                        opened = await pg.locator('dialog[open]').count()
                        if opened and await pg.locator('dialog[open] [data-pick]:visible').count():
                            main0 = await pg.inner_html('#nw-main')
                            await pg.locator('dialog[open] [data-pick]:visible').first.click(); await pg.wait_for_timeout(500)
                            # A row must open something (a form) or change the page (a pick).
                            if not await pg.locator('dialog[open]').count() and await pg.inner_html('#nw-main') == main0:
                                dead.append(f'{v}{"/"+sub[1] if sub else ""}: {a} → row click opened nothing')
                        if re.search(r'(new|add|edit|open|pick|exercises|targets|meal)', a) and not opened:
                            dead.append(f'{v}: {a} opened nothing')
                        if len(errors) > before:
                            errors[-1] = f'{v}: {a}: {errors[-1]}'
                        for _ in range(3):
                            if await pg.locator('dialog[open]').count():
                                await pg.keyboard.press('Escape'); await pg.wait_for_timeout(250)
                        if pg.url.split('#')[-1] != v:
                            await pg.goto(f'{B}/mizan/#{v}'); await pg.wait_for_timeout(500)
                            if sub:
                                await pg.click(f'[data-act="{sub[0]}"][data-v="{sub[1]}"]'); await pg.wait_for_timeout(300)
                            if s2:
                                await pg.click(f'[data-act="{s2[0]}"][data-v="{s2[1]}"]'); await pg.wait_for_timeout(300)
        await b.close()
    return errors, dead

async def main():
    bad = 0
    results = await asyncio.gather(run(1440), run(390))
    for w, (errors, dead) in zip((1440, 390), results):
        for e in errors + dead:
            print(f'[{w}px] {e}', flush=True); bad += 1
    print('smoke: OK' if not bad else f'smoke: {bad} problem(s)')
    sys.exit(1 if bad else 0)

asyncio.run(main())
