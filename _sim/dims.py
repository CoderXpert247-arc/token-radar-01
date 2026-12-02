from PIL import Image
import os
paths = [
    r'C:\Users\HP\AppData\Local\Temp\opencode\covers\beni.png',
    r'C:\Users\HP\AppData\Local\Temp\opencode\covers\beni-img1.png',
    r'C:\Users\HP\AppData\Local\Temp\opencode\covers\beni-img2.png',
    r'C:\Users\HP\AppData\Local\Temp\opencode\covers\kiencx.png',
    r'C:\Users\HP\AppData\Local\Temp\opencode\covers\kiencx-img1.png',
    r'C:\Users\HP\AppData\Local\Temp\opencode\covers\kiencx-img2.png',
]
repo = r'C:\Users\HP\makefun\radar-repo\screenshots'
for n in ['1-board.jpg', '2-detail.jpg', '3-filtered.jpg']:
    paths.append(os.path.join(repo, n))
for p in paths:
    im = Image.open(p)
    print(os.path.basename(p), im.size, os.path.getsize(p), 'bytes')
