import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        msgs = []
        page.on('pageerror', lambda e: msgs.append('PAGEERROR: ' + str(e)[:300]))
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=det', wait_until='networkidle')
        await page.wait_for_timeout(600)
        await page.evaluate("() => document.querySelector('.ledger tbody tr').click()")
        await page.wait_for_timeout(400)
        out = await page.evaluate('''() => {
          const r = {};
          r.headings = [...document.querySelectorAll('#detail h3')].map(h => h.textContent);
          const basis = [...document.querySelectorAll('#detail p.basis')].map(p => p.textContent);
          r.tie = basis.find(t => t.indexOf('Recomputed') === 0) || null;
          r.odds = basis.find(t => t.indexOf('Farm odds as arithmetic') === 0) || null;
          r.ladder = basis.find(t => t.indexOf('T-bill ') === 0) || null;
          r.rejected = basis.find(t => t.indexOf('Tested') === 0) || null;
          r.ledgerRows = [...document.querySelectorAll('#detail .etab')].map(t => t.rows.length);
          r.peerFirst = document.querySelectorAll('#detail .etab')[2] ? document.querySelectorAll('#detail .etab')[2].rows[1].textContent : null;
          r.sensRows = [...document.querySelectorAll('#detail .etab')].map(t => [...t.rows].slice(-2).map(x => x.cells[0].textContent));
          r.seal = document.querySelector('#detail .byline').textContent;
          r.lchips = [...document.querySelectorAll('.lchip')].length;
          r.abarSegs = document.querySelectorAll('.abar i').length;
          r.clipped = [...document.querySelectorAll('#detail *')].filter(e => e.scrollWidth - e.clientWidth > 2 && getComputedStyle(e).overflowX !== 'visible' && getComputedStyle(e).overflowX !== 'auto' && getComputedStyle(e).overflowX !== 'scroll').map(e => e.tagName + '.' + e.className).slice(0, 10);
          return r;
        }''')
        out['errs'] = msgs
        print(json.dumps(out, indent=1))
        await page.screenshot(path=r'C:\Users\HP\AppData\Local\Temp\opencode\covers\our-detail-check.png', full_page=False)
        await b.close()

asyncio.run(main())
