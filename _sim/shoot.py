import asyncio, os, sys
from playwright.async_api import async_playwright

OUT = r'C:\Users\HP\makefun\radar-repo\screenshots'
URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=shots'

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1440})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(900)

        # 1-board: default board, top of page, tall frame shows more rows
        await page.evaluate('window.scrollTo(0, 0)')
        await page.wait_for_timeout(200)
        await page.screenshot(path=os.path.join(OUT, '1-board.jpg'), type='jpeg', quality=84)

        # 2-detail: rank 1 row, full-page detail open (1200 frame keeps the dialog proportions)
        await page.set_viewport_size({'width': 1440, 'height': 1200})
        await page.wait_for_timeout(300)
        await page.evaluate('''() => { const tr = document.querySelector('.ledger tbody tr'); if (tr) tr.click(); }''')
        await page.wait_for_timeout(500)
        await page.screenshot(path=os.path.join(OUT, '2-detail.jpg'), type='jpeg', quality=88)
        await page.evaluate('''() => { const b = document.getElementById('back'); if (b) b.click(); }''')
        await page.wait_for_timeout(300)

        # 3-filtered: search + tier filter + non-default sort (net per hour, high to low)
        await page.set_viewport_size({'width': 1440, 'height': 1440})
        await page.wait_for_timeout(300)
        await page.evaluate('window.scrollTo(0, 0)')
        box = page.locator('.field input[type="search"], .field input[type="text"], #q, input[type="search"]').first
        await box.fill('base')
        await page.wait_for_timeout(300)
        await page.evaluate('''() => { const b = document.querySelectorAll('.tiers button')[1]; if (b) b.click(); }''')
        await page.wait_for_timeout(300)
        await page.evaluate('''() => { const ths = document.querySelectorAll('.ledger thead th'); const t = ths[ths.length - 1]; if (t) (t.firstElementChild || t).click(); }''')
        await page.wait_for_timeout(600)
        await page.screenshot(path=os.path.join(OUT, '3-filtered.jpg'), type='jpeg', quality=81)
        await b.close()

    from PIL import Image
    for f in ['1-board.jpg', '2-detail.jpg', '3-filtered.jpg']:
        p = os.path.join(OUT, f)
        im = Image.open(p)
        sz = os.path.getsize(p)
        band = 307200 <= sz <= 358400
        print(f, sz, 'bytes', im.size, 'BAND OK' if band else '*** OUT OF BAND ***')

asyncio.run(main())
