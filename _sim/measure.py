import asyncio, json, sys
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width':1440,'height':900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=' + str(id(page)), wait_until='networkidle')
        await page.wait_for_timeout(600)
        # fold metrics on the board
        m = await page.evaluate('''() => {
          const r = (s) => { const e = document.querySelector(s); if(!e) return null; const b = e.getBoundingClientRect(); return {top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height)}; };
          const rows = [...document.querySelectorAll('.ledger tbody tr')].map(tr => Math.round(tr.getBoundingClientRect().height));
          const row1 = document.querySelector('.ledger tbody tr');
          return {
            head: r('.head'), controls: r('.controls'), plan: r('.plan'),
            table: r('.ledger'), row1: row1 ? Math.round(row1.getBoundingClientRect().bottom) : null,
            rowH: rows.slice(0,6),
            bodyH: document.body.scrollHeight
          };
        }''')
        print('BOARD', json.dumps(m))
        # open detail on rank 1
        await page.evaluate('''() => { const tr = document.querySelector('.ledger tbody tr'); if (tr) tr.click(); }''')
        await page.wait_for_timeout(400)
        d = await page.evaluate('''() => {
          const dlg = document.querySelector('.detail-page');
          const vb = dlg.getBoundingClientRect();
          const steps = [...dlg.querySelectorAll('.steps li')];
          const vis = steps.filter(s => { const b = s.getBoundingClientRect(); return b.bottom <= vb.bottom + 1 && b.top >= vb.top - 1; }).length;
          const fullyVis = steps.filter(s => { const b = s.getBoundingClientRect(); return b.bottom <= vb.bottom - 2; }).length;
          const lastVis = steps.length ? steps.filter(s => s.getBoundingClientRect().bottom <= vb.bottom + 1).length : 0;
          const cols = [...dlg.querySelectorAll('.detail-col')].map(c => Math.round(c.getBoundingClientRect().width));
          return {
            dlgTop: Math.round(vb.top), dlgBottom: Math.round(vb.bottom), dlgH: Math.round(vb.height),
            stepCount: steps.length, stepsFullyVisible: fullyVis, stepsTouching: lastVis,
            cols: cols,
            lastStepBottom: steps.length ? Math.round(steps[steps.length-1].getBoundingClientRect().bottom) : null,
            scrollH: dlg.scrollHeight, clientH: dlg.clientHeight
          };
        }''')
        print('DETAIL', json.dumps(d))
        # psum row height check
        p = await page.evaluate('''() => {
          const rows = [...document.querySelectorAll('.ledger tbody tr')].slice(0,6).map(tr => Math.round(tr.getBoundingClientRect().height));
          const ps = document.querySelector('.psum');
          return { rows, psumText: ps ? ps.textContent : null };
        }''')
        print('PSUM', json.dumps(p))
        await b.close()

asyncio.run(main())
