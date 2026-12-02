from PIL import Image
im = Image.open(r'C:\Users\HP\makefun\radar-repo\screenshots\1-board.jpg')
print(im.size)
# readings strip: top area under header (~y 60-140), full width
im.crop((0, 55, 1440, 145)).resize((1440 * 2, 90 * 2), Image.LANCZOS).save(r'C:\Users\HP\AppData\Local\Temp\opencode\covers\f13_readings.png')
# accounting panel: right column, below evidence heading (~y 140-560)
im.crop((940, 140, 1440, 580)).resize((1000, 880), Image.LANCZOS).save(r'C:\Users\HP\AppData\Local\Temp\opencode\covers\f13_acct.png')
