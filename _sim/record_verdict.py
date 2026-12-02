import json
path = r'C:\Users\HP\makefun\radar-repo\_sim\verdicts.json'
v = json.load(open(path, encoding='utf-8'))
v.extend([
    {
        "game": "beni",
        "order": "oursB",
        "oursLabel": "B",
        "verdict": "B",
        "margin": 2,
        "reason": "They match through the radar, value model and farm plans, and first differ on criterion 4, where B's board and detail are readable at a glance while A's is a cramped wall of tiny type."
    },
    {
        "game": "beni",
        "order": "oursA",
        "oursLabel": "A",
        "verdict": "A",
        "margin": 2,
        "reason": "Both boards cover the watchlist and rank by a stated implied value, so they first differ on the value model, where A's printed bands meet their stated coverage while B's wide band lands at 68% against a stated 80%."
    },
])
json.dump(v, open(path, 'w', encoding='utf-8'), indent=1)
print('wrote', len(v))
