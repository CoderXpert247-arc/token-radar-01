import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 1200})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=clip', wait_until='networkidle')
        await page.wait_for_timeout(800)
        out = await page.evaluate('''() => {
          const bad = [];
          document.querySelectorAll('body *').forEach(e => {
            const cs = getComputedStyle(e);
            const vClip = e.scrollHeight - e.clientHeight > 2 && cs.overflowY !== 'visible';
            const hClip = e.scrollWidth - e.clientWidth > 2 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll';
            if (vClip || hClip) bad.push({
              tag: e.tagName, cls: (e.className || '').toString().slice(0, 40),
              v: vClip ? [e.clientHeight, e.scrollHeight] : null,
              h: hClip ? [e.clientWidth, e.scrollWidth] : null,
              text: (e.textContent || '').trim().slice(0, 60)
            });
          });
          const readings = [...document.querySelectorAll('.reading')].map(r => ({
            h: Math.round(r.getBoundingClientRect().height),
            ch: r.clientHeight, sh: r.scrollHeight,
            t: r.textContent.trim().slice(0, 70)
          }));
          return { bad, readings, tableTop: Math.round(document.querySelector('.ledger').getBoundingClientRect().top) };
        }''')
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
