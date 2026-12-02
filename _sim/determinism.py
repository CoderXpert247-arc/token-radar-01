import hashlib, json, os, subprocess, sys

ROOT = r'C:\Users\HP\makefun\radar-repo'
KIT = r'C:\Users\HP\makefun\radar-kit\token-radar-01-kit\input\snapshot.json'
FILES = ['out/board.json', 'out/data.js', 'out/dossier.json',
         'out/dashboard/app.css', 'out/dashboard/app.js',
         'out/dashboard/index.html']

def run(tag):
    env = dict(os.environ, MAKEFUN_OUTPUT_DIR='out')
    subprocess.run(['node', 'main.ts', '--input', KIT], cwd=ROOT, env=env,
                   check=True, capture_output=True)
    out = {}
    for f in FILES:
        with open(os.path.join(ROOT, f), 'rb') as fh:
            out[f.replace('\\', '/')] = hashlib.sha256(fh.read()).hexdigest()
    with open(os.path.join(ROOT, '_sim', f'run{tag}.json'), 'w') as fh:
        json.dump(out, fh, indent=1)
    return out

a = run(1)
b = run(2)
same = [k for k in a if a[k] == b.get(k)]
diff = [k for k in a if a[k] != b.get(k)]
print(f'matched {len(same)}/{len(a)}')
for k in diff:
    print('DIFF', k)
sys.exit(1 if diff else 0)
