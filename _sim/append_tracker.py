entry = """
- **2026-11-29 F8 + user fixes** - F8a reversed by user: evidence "How implied value is computed" and accounting "Where every protocol went" moved ABOVE the table (render order evidence>accounting>table; signals gate flipped to methodologyAboveTable). Table right-edge cut-off fixed: cell padding space-md->space-xs (table 1317->1189 px natural width, fits 1366+ with no scrollbar), overflow-x:auto on .table-wrap only at <=85rem so the sticky thead keeps working at desktop widths (overflow-x on the wrap had made it a scroll container and killed the sticky header - rows slid under the bar with no header). Shoot q95/97/95 -> 336,853 / 340,671 / 337,302 B. Gatecheck ALL PASS; signals: renderOrder evidence>accounting>table, methodologyAboveTable true, filesWithUrls []; verify_steps 0 mismatches; _checkfixes 0; geo clean (table top 704, 3 rows above fold under the new order); determinism 8/8 byte-identical; dossier text 65,390 / 65,536 uncut; dashboard 64,974 B.
"""
with open(r'C:\Users\HP\makefun\radar-repo\_sim\TRACKER.md', 'a', encoding='utf-8') as f:
    f.write(entry)
print('appended')
