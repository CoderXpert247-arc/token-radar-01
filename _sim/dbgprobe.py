import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await (await b.new_context(viewport={'width': 1440, 'height': 1200})).new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:300]))
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=dbg1', wait_until='networkidle')
        await page.wait_for_timeout(400)
        out = {}
        out['served_fix'] = await page.evaluate(
            """async () => { const t = await (await fetch('dashboard/app.js?x=1')).text();
                 return { scoped: t.includes("state.tab === 'live' ? DATA.live : DATA.rows"),
                          disabled: t.includes("disabled: state.tab === 'live'") }; }""")
        out['chain_opts_head'] = await page.evaluate(
            """() => [...document.querySelectorAll('.controls select')[1].options].map(o=>o.value).slice(0, 8)""")
        out['has_tron_opt'] = await page.evaluate(
            """() => [...document.querySelectorAll('.controls select')[1].options].some(o=>o.value==='Tron')""")
        # set Tron and inspect everything at once
        out['set_tron'] = await page.evaluate("""() => {
            const s = document.querySelectorAll('.controls select')[1];
            const before = document.querySelectorAll('.ledger tbody tr').length;
            s.value = 'Tron';
            const afterSet = s.value;
            s.dispatchEvent(new Event('change', {bubbles:true}));
            const after = document.querySelectorAll('.ledger tbody tr').length;
            const optNow = [...document.querySelectorAll('.controls select')[1].options].map(o=>o.value);
            const selNow = document.querySelectorAll('.controls select')[1].value;
            return { before, afterSet, after, selNow, optCount: optNow.length, optHasTron: optNow.includes('Tron'),
                     firstOpts: optNow.slice(0,6) };
        }""")
        # read the count line (role=status, not mix)
        out['status_lines'] = await page.evaluate(
            """() => [...document.querySelectorAll('[role=status]')].map(e => e.textContent.slice(0,80))""")
        out['errs'] = errs
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
