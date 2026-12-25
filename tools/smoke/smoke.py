# Playwright (Python) walk through the renderer: legend, enlarged pane, on-chain tabs, options. Prints page errors.
# Start vite first (see vite.config.mjs). Screenshots are written as smoke-*.png in the current folder.
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':1500,'height':900})
        errs=[]
        pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)+' | '+(e.stack or '')[:400]))
        await pg.goto('http://localhost:5199/tools/smoke/index.html')
        await pg.wait_for_timeout(3000)
        await pg.screenshot(path='./smoke-m0.png')
        print('ERRS0', errs[:3])
        # double-click in indicator pane (bottom area)
        await pg.mouse.dblclick(500, 800); await pg.wait_for_timeout(800)
        await pg.screenshot(path='./smoke-m1.png')
        print('ERRS1', errs[:3])
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)
        await pg.mouse.move(500, 800); await pg.keyboard.press('Alt+Enter'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='./smoke-m2.png')
        await pg.keyboard.press('Alt+Enter'); await pg.wait_for_timeout(400)
        # onchain
        side = await pg.query_selector_all('.sidebar button, .sidebar .sidebar-btn, nav.sidebar *[title]')
        await side[-1].click(); await pg.wait_for_timeout(600)
        for name in ['Market','Network','On-chain','Caps']:
            await pg.click(f'.lm-tabs button:has-text("{name}")'); await pg.wait_for_timeout(1200)
            await pg.screenshot(path=f'./smoke-oc_{name}.png')
        await pg.click('.lm-tabs button:has-text("On-chain")'); await pg.wait_for_timeout(500)
        pass
        await pg.screenshot(path='./smoke-oc_grid.png')
        await pg.mouse.wheel(0,0)
        # options
        await side[4].click(); await pg.wait_for_timeout(800); await pg.screenshot(path='./smoke-opt.png')
        print('\n'.join(errs)); print('errors', len(errs))
        await b.close()
asyncio.run(main())
