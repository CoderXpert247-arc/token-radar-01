import asyncio, json
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await (await b.new_context(viewport={'width': 1440, 'height': 1200})).new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await page.goto('http://127.0.0.1:8765/dashboard/index.html?bust=opt3', wait_until='networkidle')
        await page.wait_for_timeout(400)
        out = {}

        async def rows():
            return await page.evaluate("() => document.querySelectorAll('.ledger tbody tr').length")

        async def check_tab(name):
            zeros = []
            # reset both selects before starting so no leftover category narrows the chain pass
            await page.evaluate("""() => document.querySelectorAll('.controls select').forEach(s => {
                s.value = 'all'; s.dispatchEvent(new Event('change', {bubbles:true})); })""")
            await page.wait_for_timeout(80)
            for si in range(2):
                opts = await page.evaluate(
                    "(si) => [...document.querySelectorAll('.controls select')[si].options].map(o=>o.value)", si)
                for o in opts:
                    await page.evaluate("""(a) => { const s = document.querySelectorAll('.controls select')[a[0]];
                        s.value = a[1]; s.dispatchEvent(new Event('change', {bubbles:true})); }""", [si, o])
                    await page.wait_for_timeout(40)
                    n = await rows()
                    if n == 0:
                        zeros.append([si, o])
                # restore this select to all before the next pass
                await page.evaluate("""(si) => { const s = document.querySelectorAll('.controls select')[si];
                    s.value = 'all'; s.dispatchEvent(new Event('change', {bubbles:true})); }""", si)
                await page.wait_for_timeout(60)
            out[name + '_zero_options'] = zeros
            out[name + '_option_count'] = [await page.evaluate("(si) => document.querySelectorAll('.controls select')[si].options.length", 0),
                                           await page.evaluate("(si) => document.querySelectorAll('.controls select')[si].options.length", 1)]
            # reset both selects
            await page.evaluate("""() => document.querySelectorAll('.controls select').forEach(s => {
                s.value = 'all'; s.dispatchEvent(new Event('change', {bubbles:true})); })""")
            await page.wait_for_timeout(80)

        await check_tab('pre')
        # switch to live: category/chain must reset (state re-read)
        await page.evaluate("""() => { const s = document.querySelectorAll('.controls select')[0];
            s.value = [...s.options].slice(-1)[0].value; s.dispatchEvent(new Event('change', {bubbles:true})); }""")
        await page.wait_for_timeout(80)
        await page.get_by_role('button', name='Token already trades', exact=False).click()
        await page.wait_for_timeout(200)
        out['after_tab_switch'] = await page.evaluate("""() => ({
            cat: document.querySelectorAll('.controls select')[0].value,
            chain: document.querySelectorAll('.controls select')[1].value,
            rows: document.querySelectorAll('.ledger tbody tr').length })""")
        # tier buttons disabled on live
        out['tier_disabled_live'] = await page.evaluate("""() => [...document.querySelectorAll('.tabs.tiers button')].map(b => b.disabled)""")
        await check_tab('live')
        # back to pre, tier buttons enabled again + tier works
        await page.get_by_role('button', name='Pre-token', exact=False).click()
        await page.wait_for_timeout(200)
        out['tier_enabled_pre'] = await page.evaluate("""() => [...document.querySelectorAll('.tabs.tiers button')].map(b => b.disabled)""")
        out['errs'] = errs
        print(json.dumps(out, indent=1))
        await b.close()

asyncio.run(main())
