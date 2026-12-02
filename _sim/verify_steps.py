import json, re, sys

d = json.loads(open('out/data.js', encoding='utf-8').read().split('=', 1)[1].rstrip().rstrip(';'))
p = d['plan']
bad = 0
checked = 0
for r in d['rows']:
    fees = work = 0.0
    interest = 0.0
    mins = 0
    for st in r['farm_steps']:
        m = re.search(r'Cost: \$([0-9.]+) of work(?: plus \$([0-9.]+) in fees)?', st)
        if m:
            work += float(m.group(1))
            if m.group(2):
                fees += float(m.group(2))
        m2 = re.search(r'Cost: \$([0-9.]+) of T-bill interest', st)
        if m2:
            interest = float(m2.group(1))
        m3 = re.search(r'Time: (\d+) minutes', st)
        if m3:
            mins += int(m3.group(1))
    gas = (r['tx_one_off'] + r['tx_per_week'] * p['horizon_weeks']) * r['fee_per_tx']
    hours = r['hours_one_off'] + r['hours_per_week'] * p['horizon_weeks']
    intr = p['deposit'] * p['t_bill'] * p['horizon_weeks'] / 52
    cost = gas + hours * p['wage'] + intr
    ok = (abs(work + fees + interest - round(cost, 2)) < 0.011
          and abs(mins - round(hours * 60)) < 0.5
          and abs(fees - gas) < 0.005
          and abs(work - round(hours * p['wage'], 2)) < 0.011)
    checked += 1
    if not ok:
        bad += 1
        if bad <= 5:
            print('MISMATCH', r['slug'], 'work', round(work, 2), 'fees', round(fees, 2),
                  'int', round(interest, 2), 'sum', round(work + fees + interest, 2),
                  'cost', round(cost, 2), 'mins', mins, 'gas', round(gas, 2))
print('rows checked:', checked, 'mismatches:', bad)

# the detail equation must show the same cents the steps sum to
r = d['rows'][0]
print('rank1 stored verdict:', r['verdict'])
for st in r['farm_steps']:
    print(' -', st)
sys.exit(1 if bad else 0)
