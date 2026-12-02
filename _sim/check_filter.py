import asyncio
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=v10', wait_until='networkidle')
        await page.wait_for_timeout(500)
        box = page.locator('input[type="search"], input[type="text"]').first
        await box.fill('base')
        await page.wait_for_timeout(500)
        v = await box.input_value()
        rows = await page.locator('.ledger tbody tr').count()
        note = await page.evaluate('''() => {
          const cands = [...document.querySelectorAll('main *, .controls *')].map(e => e.textContent || '');
          return cands.find(t => / of \\d+ rows/.test(t)) || '';
        }''')
        print('input value:', repr(v), '| visible rows:', rows, '| note:', note[:90])
        await b.close()

asyncio.run(main())
