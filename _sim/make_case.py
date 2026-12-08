import json, sys

import utils.transport
import utils.session
GAME = sys.argv[1] if len(sys.argv) > 1 else 'kiencx'
OURS = r'C:\Users\HP\makefun\radar-repo\screenshots'
THEIRS = r'C:\Users\HP\AppData\Local\Temp\opencode\covers'
DOSSIER = r'C:\Users\HP\makefun\radar-repo\_sim\ours-dossier.txt'

RIVAL = {'kiencx': ['kiencx.png', 'kiencx-img2.png', 'kiencx-img1.png'],
         'beni': ['beni.png', 'beni-img2.png', 'beni-img1.png']}[GAME]
OURS_SHOTS = ['1-board.jpg', '2-detail.jpg', '3-filtered.jpg']

def block(label, shots, src):
    L = ['Entry %s — three screenshots:' % label]
    L += ['- %s' % s for s in shots]
    if src:
        L.append('- source text of this entry (read it with the read tool): %s' % src)
    else:
        L.append('- its source text is not available in this session')
    return '\n'.join(L)

def case(ours_label):
    rival_label = 'A' if ours_label == 'B' else 'B'
    parts = []
    if ours_label == 'A':
        parts.append(block('A', [os_join(OURS, s) for s in OURS_SHOTS], DOSSIER))
        parts.append(block('B', [os_join(THEIRS, s) for s in RIVAL], None))
    else:
        parts.append(block('A', [os_join(THEIRS, s) for s in RIVAL], None))
        parts.append(block('B', [os_join(OURS, s) for s in OURS_SHOTS], DOSSIER))
    body = '\n\n'.join(parts)
    return TEMPLATE.replace('{CASE}', body)

def os_join(d, f):
    return d + '\\' + f

TEMPLATE = """You are role-playing the judge of make.fun's token-radar-01 competition for a single pairwise call.

Step 1. Read C:\\Users\\HP\\makefun\\radar-repo\\_sim\\prompt.txt — the judge's instructions, verbatim and sealed. Follow them exactly: go through the five criteria in order (working radar, value model, farm plans, dashboard as a page, it looks made), find the first criterion where the two entries differ, and let that decide unless a later one differs by much more.

Step 2. Read C:\\Users\\HP\\makefun\\radar-repo\\_sim\\instructions.md — it defines your mandatory output format.

Your case, for this one call:

{CASE}

Use the read tool to open ALL SIX images before judging. For whichever entry supplies a source text file, read that file too: an entry is its screenshots and its source, and criterion 1 (a working radar with its stated source) is judged from that source where one is available. The other entry's source text is not available in this session, so judge that side from its screenshots alone.

When you speak of the dashboard, describe what is visible. Quote no more than a few words. You must pick one: there is no tie.

Reply with EXACTLY these three lines and nothing else (no markdown fences, no extra lines):
REASON: <one short sentence naming the first criterion where they differ>
VERDICT: <A or B>
MARGIN: <integer from 1 (by a hair) to 5 (overwhelmingly better)>"""

if __name__ == '__main__':
    print(case(sys.argv[2] if len(sys.argv) > 2 else 'A'))
