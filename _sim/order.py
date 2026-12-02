import asyncio, json
from playwright.async_api import async_playwright

URL = 'http://127.0.0.1:8765/dashboard/index.html?bust=order'

JS = '''() => {
  const app = document.getElementById('screen');
  const kids = [...app.children].map(c => ({ cls: c.className, h2: (c.querySelector('h2,h1,h3')||{}).textContent || c.tagName }));
  const panels = [...document.querySelectorAll('#screen > *')].map(c => {
    const r = c.getBoundingClientRect();
    return { cls: c.className, top: Math.round(r.top + window.scrollY), h: Math.round(r.height) };
  });
  const controls = document.querySelector('.controls');
  const table = document.querySelector('.table-wrap');
  const evid = [...document.querySelectorAll('#screen h2')].map(h => ({ t: h.textContent, top: Math.round(h.getBoundingClientRect().top + window.scrollY) }));
  return { kids, panels, controlsTop: controls ? Math.round(controls.getBoundingClientRect().top + window.scrollY) : null,
    tableTop: table ? Math.round(table.getBoundingClientRect().top + window.scrollY) : null, evid };
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1440, 'height': 900})
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        await cdp.send('Network.setCacheDisabled', {'cacheDisabled': True})
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(600)
        r = await page.evaluate(JS)
        print(json.dumps(r, indent=1))
        await b.close()

asyncio.run(main())
