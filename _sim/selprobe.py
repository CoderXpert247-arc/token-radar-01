import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await (await b.new_context(viewport={'width': 1440, 'height': 1200})).new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=sel2', wait_until='networkidle')
        await page.wait_for_timeout(400)
        out = {}

        async def rows():
            return await page.evaluate("() => document.querySelectorAll('.ledger tbody tr').length")

        # fresh: category select option[1]
        out['sel0_initial'] = await rows()
        await page.evaluate("""() => { const s = document.querySelectorAll('.controls select')[0];
            s.value = s.options[1].value; s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        await page.wait_for_timeout(200)
        out['sel0_first_opt'] = [await page.evaluate("() => document.querySelectorAll('.controls select')[0].value"), await rows()]
        # pick the largest option
        best = await page.evaluate("""() => { const s = document.querySelectorAll('.controls select')[0];
            let bv = 0, bo = s.options[1].value;
            for (const o of s.options) { if (!o.value || o.value === 'all') continue;
                s.value = o.value; s.dispatchEvent(new Event('change', {bubbles:true})); }
            return null; }""")
        # chain select
        await page.evaluate("""() => { const s = document.querySelectorAll('.controls select')[0];
            s.value = 'all'; s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        await page.wait_for_timeout(150)
        await page.evaluate("""() => { const s = document.querySelectorAll('.controls select')[1];
            s.value = s.options[1].value; s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        await page.wait_for_timeout(200)
        out['sel1_first_opt'] = [await page.evaluate("() => document.querySelectorAll('.controls select')[1].value"), await rows()]
        # each option of each select, report row counts
        per = await page.evaluate("""() => {
          const res = [];
          document.querySelectorAll('.controls select').forEach((s, si) => {
            for (const o of s.options) {
              s.value = o.value; s.dispatchEvent(new Event('change', {bubbles:true}));
              res.push([si, o.value, document.querySelectorAll('.ledger tbody tr').length]);
            }
            s.value = 'all'; s.dispatchEvent(new Event('change', {bubbles:true}));
          });
          return res;
        }""")
        out['per_option'] = per
        out['errs'] = errs
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
