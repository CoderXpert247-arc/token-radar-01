import json, io
d = json.load(open(r'C:\Users\HP\makefun\radar-repo\out\dossier.json', encoding='utf-8'))
text = d['text']
out = r'C:\Users\HP\makefun\radar-repo\_sim\ours-dossier.txt'
with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write(text)
print('wrote', len(text.encode('utf-8')), 'bytes to', out)
