import re, os

base = os.path.join(os.path.dirname(__file__), '..', 'dashboard')
css = open(os.path.join(base, 'app.css'), encoding='utf-8').read()
comments = re.findall(r'/\*.*?\*/', css, re.S)
print('css total', len(css), 'comment bytes', sum(len(c) for c in comments), 'n', len(comments))

js = open(os.path.join(base, 'app.js'), encoding='utf-8').read()
print('js total', len(js))
lits = re.findall(r"'(?:[^'\\]|\\.)*'", js)
print('total single-quoted literal bytes', sum(len(l) for l in lits))
for n, s in sorted(((len(l), l[:80]) for l in lits), reverse=True)[:20]:
    print(n, s)
