import asyncio, json, os
from playwright.async_api import async_playwright

TMP = r'C:\Users\HP\AppData\Local\Temp\opencode'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200}, accept_downloads=True)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:300]))
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=carry', wait_until='networkidle')
        await page.wait_for_timeout(700)
        out = {}

        # CSV export
        async with page.expect_download() as di:
            await page.click("button:has-text('CSV')")
        d = await di.value
        path = await d.path()
        with open(path, 'r', encoding='utf-8') as f:
            head = f.readline().strip()
        out['csv_name'] = d.suggested_filename
        out['csv_cols'] = head.split(',')
        out['csv_has_launch'] = 'if_it_launches' in out['csv_cols']

        # JSON export
        async with page.expect_download() as dj:
            await page.click("button:has-text('JSON')")
        d2 = await dj.value
        with open(await d2.path(), 'r', encoding='utf-8') as f:
            arr = json.load(f)
        out['json_rows'] = len(arr)
        out['json_keys_sample'] = list(arr[0].keys())
        out['json_launch_val'] = arr[0].get('if_it_launches')

        # keyboard: Enter opens detail, Escape closes
        await page.evaluate("() => document.querySelector('.ledger tbody tr').focus()")
        await page.keyboard.press('Enter')
        await page.wait_for_timeout(300)
        out['kb_open'] = await page.evaluate("() => !document.getElementById('detail').hidden")
        await page.keyboard.press('Escape')
        await page.wait_for_timeout(300)
        out['kb_closed'] = await page.evaluate("() => document.getElementById('detail').hidden")

        # empty filter state
        await page.fill('#q', 'zzzznope')
        await page.wait_for_timeout(300)
        out['empty_state'] = await page.evaluate("() => { const e = document.querySelector('.empty'); return e ? e.textContent.slice(0, 120) : null; }")
        await page.click("button:has-text('Reset')")
        await page.wait_for_timeout(300)
        out['rows_after_reset'] = await page.evaluate("() => document.querySelectorAll('.ledger tbody tr').length")

        # new features present
        out['pagebar_segs'] = await page.evaluate("() => document.querySelectorAll('.pagebar .abar i').length")
        out['launch_header'] = await page.evaluate("() => [...document.querySelectorAll('.ledger thead th')].map(t => t.textContent)")
        out['launch_cells'] = await page.evaluate("() => [...document.querySelectorAll('.ledger tbody tr')].slice(0, 3).map(r => r.cells[7] ? r.cells[7].textContent : null)")
        out['errs'] = errs
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
