entry = """
- **2026-11-29 F9 (post-R5)** - R5 rate 0.557143 (all wins m2/m3, zero margin-5). Loss drivers: "only three rows above fold" (kevin x2, nyx77 x1) and "formula line cut off at age=..." (nyx77, beni). Fixes: (a) methodology+accounting wrapped in .topband side-by-side grid (1.9fr/1fr) above the table; (b) .fbar .formula ellipsis removed so the full formula wraps; (c) screenshots changed to 1440x1200 viewport (shows methodology + 8 rows instead of 3); (d) etab cell padding space-2xs + left column 1.9fr so the Outcome column fits its card (393 <= 400). Shoot q90/q93/q86 -> 357,314 / 314,496 / 325,007 B. Gatecheck ALL PASS; signals renderOrder evidence>accounting>table, methodologyAboveTable true, filesWithUrls []; verify_steps 0; _checkfixes 0; geo clean (table top 699); determinism 8/8; dossier text 65,526 / 65,536 uncut; dashboard 65,110 B. R6 pending.
"""
with open(r'C:\Users\HP\makefun\radar-repo\_sim\TRACKER.md', 'a', encoding='utf-8') as f:
    f.write(entry)
print('appended F9')
