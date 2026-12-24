"""시안을 HTML 한 파일로 묶는다. 글꼴은 화면에 쓰는 글자만 남긴다."""
import base64, json, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
H = os.path.dirname(os.path.abspath(__file__)); F = os.environ['FONT_DIR']; rd = lambda n: open(os.path.join(H, n), encoding='utf-8').read()
parts = {k: rd(f) for k, f in (('CSS', 'app.css'), ('ENGINE', 'engine.js'), ('APP', 'app.js'))}
data = rd('data.json').replace('</', '<\\/'); page = rd('page.html')
allc = set(page + data + ''.join(parts.values())) | set(map(chr, range(32, 127))); d = json.loads(rd('data.json'))
head = set(''.join(p['t'] for p in d['posts']) + ''.join(s['name'] for s in d['series']) + d['article'] + page + parts['APP'] + parts['ENGINE']) | set(map(chr, range(32, 127)))
def make(src, chars, wght=None):
    out = os.path.join(F, f'sub-{src}-{wght}.woff2'); key = out + '.key'; k = ''.join(sorted(chars))
    if not (os.path.exists(key) and open(key, encoding='utf-8').read() == k):
        f = TTFont(os.path.join(F, src)); o = subset.Options(flavor='woff2', layout_features=['kern', 'liga', 'tnum', 'ccmp']); o.hinting = False; s = subset.Subsetter(o); s.populate(text=k); s.subset(f)
        if wght: f = instantiateVariableFont(f, {'wght': wght})
        f.flavor = 'woff2'; f.save(out); open(key, 'w', encoding='utf-8').write(k)
    return base64.b64encode(open(out, 'rb').read()).decode()
lat = set(map(chr, range(32, 127)))
L = [('FOS Serif', 700, 'serif.ttf', head, (600, 800)), ('FOS Sans', 400, 'plex-Regular.ttf', allc, None), ('FOS Sans', 500, 'plex-Medium.ttf', head, None), ('FOS Sans', 600, 'plex-SemiBold.ttf', head, None), ('FOS Mono', 400, 'mono-Regular.ttf', lat, None), ('FOS Mono', 500, 'mono-Medium.ttf', lat, None)]
font = ''.join(f'@font-face{{font-family:"{n}";src:url(data:font/woff2;base64,{make(p, c, v)}) format("woff2");font-weight:{f"{v[0]} {v[1]}" if v else w};font-display:block}}' for n, w, p, c, v in L)
for k, v in {'FONT': font, **parts, 'DATA': data}.items(): page = page.replace(f'/*{k}*/', v, 1)
out = os.path.join(H, '..', 'index.html'); open(out, 'w', encoding='utf-8').write(page); print(os.path.getsize(out) // 1024, 'KB, 글꼴', len(font) // 1024, 'KB')
