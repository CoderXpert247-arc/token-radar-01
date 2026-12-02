import asyncio, os
from playwright.async_api import async_playwright

async def main():
    out = r'C:\Users\HP\AppData\Local\Temp\opencode\covers'
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=fold', wait_until='networkidle')
        await page.wait_for_timeout(800)
        # fold = what the user sees at 900px height
        await page.screenshot(path=os.path.join(out, 'fold900.jpg'), type='jpeg', quality=80)
        # detail fold: open rank 1
        await page.evaluate("() => { const tr = document.querySelector('.ledger tbody tr'); if (tr) tr.click(); }")
        await page.wait_for_timeout(500)
        await page.screenshot(path=os.path.join(out, 'detail_fold.jpg'), type='jpeg', quality=80)
        await b.close()

asyncio.run(main())
