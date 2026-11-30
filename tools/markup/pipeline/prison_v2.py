"""Разметка тюремного блока на карте 7530×4048 (клетка 200): стены, двери, свет, звуки, зоны → tools/markup/cells.json.

Карта собрана из одинаковых камер, поэтому геометрия задана один раз, в координатах камеры I, и разложена
по раскладке maps/01_prison_block/layout.json: верхний ряд сдвигом, нижний — зеркалом по вертикали.
Запуск из корня репозитория: python3 tools/markup/pipeline/prison_v2.py [картинка_проверки.jpg]
"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
MAPS = os.path.join(ROOT, 'maps', '01_prison_block')
LAY = json.load(open(os.path.join(MAPS, 'layout.json')))
W, H = LAY['size']
CELLS = {int(k): v for k, v in LAY['cells'].items()}
X1 = CELLS[1][0]                                   # 870: левый край арта камеры I
F0, F1 = LAY['corridor_floor'][1], LAY['corridor_floor'][3]      # кромки пола коридора: 1699 и 2349
CW, CE = LAY['corridor_floor'][0], LAY['corridor_floor'][2]      # торцы коридора: 424 и 6864
PH = LAY['passage_w'] // 2                         # полуширина проёма с перилами
TOP, BOT = 1460, H - 1460                          # чёрный верх стен коридора
SND = 'modules/nepreklonny-40k/sounds/ambient/'

def P(n, x, y):
    """Точка из координат камеры I → камера n."""
    return [round(x + CELLS[n][0] - X1), round(H - y if n >= 5 else y)]

walls, lights = [], []
def seg(a, b, kind, **kw): walls.append({'c': [a[0], a[1], b[0], b[1]], 'kind': kind, **kw})
def chain(pts, kind, closed=False, skip=()):
    k = len(pts)
    for i in (range(k) if closed else range(k - 1)):
        if i in skip: continue
        seg(pts[i], pts[(i + 1) % k], kind)

# ---------------------------------------------------------------- камеры
# кромка пола: когитатор, колонна, алтарь со свечами, саркофаг, генератор, полка со свечами, лестница к двери
FLOOR_STASIS = [(1205, 560), (1500, 560), (1500, 530), (1700, 530), (1700, 480), (1810, 480), (1810, 850),
                (2055, 850), (2055, 985), (1900, 985), (1900, 1200), (1745, 1200), (1745, F0), (1495, F0), (1495, 1200), (1400, 1200),
                (1400, 1085), (1205, 1085)]
# камеры VI–VIII без стазиса: пол до дальней стены
FLOOR_BARE = [(1205, 408), (2055, 408), (2055, 985), (1900, 985), (1900, 1200), (1745, 1200), (1745, F0), (1495, F0), (1495, 1200),
              (1400, 1200), (1400, 1085), (1205, 1085)]
BED = [(1305, 518), (1509, 518), (1509, 934), (1305, 934)]                       # койка в цепях (VI, VII)
CRATES = [(6330, 3200), (6730, 3200), (6730, 3390), (6540, 3390), (6540, 3575), (6330, 3575)]   # ящики в VIII, координаты карты
# чёрный верх стен камеры: скосы углов и клин колонны; внизу — проём лестницы
def outline(cx): return [(cx + PH, 1343), (2358, 1343), (2358, 300), (2245, 190), (1770, 190), (1710, 300), (1556, 300), (1490, 190),
                         (985, 190), (870, 300), (870, 1343), (cx - PH, 1343)]
DOOR_X = 1612                                       # середина проёма в координатах камеры I

for n in range(1, 9):
    fl = FLOOR_STASIS if n <= 5 else FLOOR_BARE
    door_edge = fl.index((1745, F0))                # отрезок (1745,F0)-(1495,F0) — проём, там дверь
    chain([P(n, *p) for p in fl], 'invisible', closed=True, skip=(door_edge,))
    if n in (6, 7): chain([P(n, *p) for p in BED], 'invisible', closed=True)
    o = outline(DOOR_X)
    chain([P(n, *p) for p in o], 'wall')
    # бока проёма: от камеры до кромки пола коридора
    seg(P(n, DOOR_X - PH, 1343), P(n, DOOR_X - PH, F0), 'wall'); seg(P(n, DOOR_X + PH, 1343), P(n, DOOR_X + PH, F0), 'wall')
    seg(P(n, DOOR_X - PH, F0), P(n, DOOR_X + PH, F0), 'door', name=f'cell{n}', open=n != 8, locked=n == 8)
chain(CRATES, 'limited', closed=True)

# ---------------------------------------------------------------- коридор
doors_x = LAY['doors_x']
for y_wall, y_floor in ((TOP, F0), (BOT, F1)):
    xs = [CW] + [v for x in doors_x for v in (x - PH, x + PH)] + [CE]
    for a, b in zip(xs[0::2], xs[1::2]):
        seg([a, y_wall], [b, y_wall], 'wall')        # чёрный верх стены между проёмами
        seg([a, y_floor], [b, y_floor], 'invisible') # кромка пола: на стену с пультами не зайти
# западный торец и тамбур выхода к посту охраны
wx, (wy0, wy1) = LAY['west_exit']['x'], LAY['west_exit']['y']
seg([CW, TOP], [CW, wy0], 'wall'); seg([CW, wy0], [0, wy0], 'wall'); seg([0, wy1], [CW, wy1], 'wall'); seg([CW, wy1], [CW, BOT], 'wall')
seg([wx, wy0], [wx, wy1], 'door', name='exitL')
# восточный торец, горловина гермодвери и отсек с пробоиной
ex, (ey0, ey1) = LAY['east_hatch']['x'], LAY['east_hatch']['y']
BX = 7070                                            # левый край арта отсека
seg([CE, TOP], [CE, ey0], 'wall'); seg([CE, ey0], [BX, ey0], 'wall'); seg([CE, ey1], [BX, ey1], 'wall'); seg([CE, ey1], [CE, BOT], 'wall')
seg([ex, ey0], [ex, ey1], 'door', name='exitR', locked=True)
chain([(BX, ey0), (BX, 1463), (W, 1463), (W, 2588), (BX, 2588), (BX, ey1)], 'wall')
chain([(BX, ey0), (BX, 1700), (7290, 1700), (7290, 2240), (BX, 2240), (BX, ey1)], 'invisible')   # уцелевший настил у люка

# ---------------------------------------------------------------- свет
KIND = {
 'lamp':    dict(color='#d9ecff', dim=14, bright=5, alpha=0.18, anim=('torch', 1, 1)),
 'strip':   dict(color='#d9ecff', dim=20, bright=8, alpha=0.18, anim=('torch', 1, 1)),
 'niche':   dict(color='#ff9438', dim=9, bright=3, alpha=0.32, anim=('flame', 4, 3)),
 'shelf':   dict(color='#ff9438', dim=8, bright=3, alpha=0.30, anim=('flame', 4, 3)),
 'candles': dict(color='#ffa550', dim=6, bright=2, alpha=0.28, anim=('flame', 4, 3)),
 'screen':  dict(color='#62f0c8', dim=5, bright=1.5, alpha=0.22, anim=('pulse', 1, 1)),
 'red':     dict(color='#ff2b1c', dim=9, bright=2.5, alpha=0.34, anim=('pulse', 2, 3)),
 'console': dict(color='#ffb35a', dim=6, bright=2, alpha=0.25, anim=None),            # черепа пультов не мигают
 'arc':     dict(color='#9cc2ff', dim=7, bright=2, alpha=0.25, anim=('torch', 9, 7)),
 'alarm':   dict(color='#ff1a0d', dim=30, bright=8, alpha=0.40, anim=('pulse', 4, 6)),
 'breach':  dict(color='#a8c8ff', dim=14, bright=5, alpha=0.30, anim=('torch', 3, 2)),
}
ROLE = {'lamp': 'lamp', 'strip': 'lamp', 'niche': 'candle', 'shelf': 'candle', 'candles': 'candle'}
def light(kind, x, y, role=None, hidden=False, **kw):
    k = {**KIND[kind], **kw}
    lights.append({'x': round(x), 'y': round(y), 'kind': kind, 'role': role or ROLE.get(kind, kind), 'hidden': hidden, **k})

# что горит в какой камере (сверено с картой: в II погасла полка, в III лампа и экран, в IV ниша)
SPOT = {'L1': ('lamp', 1285, 250), 'L2': ('lamp', 1937, 250), 'N': ('niche', 1097, 885), 'Sh': ('shelf', 1320, 1120),
        'Sr': ('candles', 1746, 435), 'Fc': ('candles', 2070, 942), 'Sc': ('screen', 1285, 360)}
LIT = {1: 'L1 L2 N Sh Sr Fc Sc', 2: 'L1 L2 N Sr Fc Sc', 3: 'L2 N Sh Sr Fc', 4: 'L1 L2 Sh Sr Fc Sc', 5: 'L1 L2 N Sh Sr Fc Sc',
       6: 'L1 L2 Fc', 7: 'L1 L2', 8: ''}
for n, names in LIT.items():
    for nm in names.split():
        kind, x, y = SPOT[nm]; px, py = P(n, x, y); kw = {}
        if n == 5 and kind == 'lamp': kw['color'] = '#bcd9ff'                 # у псайкера свет холоднее
        role = None
        if n == 4 and kind != 'lamp': role = ('screen' if kind == 'screen' else 'candle') + '-4'   # после удара в IV гаснет всё
        light(kind, px, py, role, **kw)
for x in (811, 2404, 4000): light('strip', x, 1560)
for x in (811, 2404, 3999, 5593): light('strip', x, 2490)
for x, y in ((1163, 1597), (4353, 1597), (5948, 1597), (1162, 2450), (2758, 2451), (5945, 2449)): light('red', x, y)
for x, y in ((1269, 1588), (4456, 1586), (6051, 1599), (1268, 2470), (2864, 2470), (6049, 2462)): light('console', x, y)
light('arc', doors_x[3], F1 + 40)                                              # разряды у двери VIII
for x in (1010, 2410, 3800, 5200, 6500): light('alarm', x, (F0 + F1) // 2, hidden=True)   # аварийный свет после удара
light('breach', 6950, 560, hidden=True)                                        # рана в борту камеры IV

# ---------------------------------------------------------------- звуки и зоны
def snd(name, file, x, y, r, vol, walls=False, hidden=False):
    return {'role': name, 'path': SND + file, 'x': x, 'y': y, 'radius': r, 'volume': vol, 'walls': walls, 'hidden': hidden}
sounds = [snd('hum', 'ship_hum.ogg', W // 2, H // 2, 220, .3), snd('siren', 'siren_distant.ogg', W // 2, H // 2, 180, .35),
          snd('sparks-8', 'sparks.ogg', doors_x[3], F1 + 60, 20, .9, True),
          snd('wind', 'wind_breach.ogg', 7000, (ey0 + ey1) // 2, 35, .45, False, True)]
NOTE = 'const tok = event.data.token; if (!tok || !event.user?.isSelf) return;\n' \
       'const gm = ChatMessage.getWhisperRecipients("GM").map(u => u.id);\n'
def notify(text): return NOTE + f'ChatMessage.create({{ content: `<b>${{tok.name}}</b> {text}`, whisper: gm, speaker: {{ alias: "Непреклонный" }} }});'
def rect(x0, y0, x1, y1): return [x0, y0, x1, y0, x1, y1, x0, y1]
def exitz(name, pts, text): return {'name': name, 'color': '#d9a21b', 'pts': pts, 'behaviors': [
    {'name': 'Сообщить мастеру', 'type': 'executeScript', 'system': {'events': ['tokenEnter'], 'source': notify(text)}}]}
c8 = CELLS[8]
regions = [exitz('Выход: к посту охраны (запад)', rect(20, wy0 + 10, wx - 15, wy1 - 10), 'у западного выхода из блока: дальше «Пост охраны».'),
           exitz('Гермодверь: восток', rect(CE - 200, ey0, ex - 10, ey1), 'у восточной гермодвери.'),
           {'name': 'Камера 8: свет погас', 'color': '#1c1c8a',
            'pts': [doors_x[3] - PH, F1 + 4, doors_x[3] + PH, F1 + 4, doors_x[3] + PH, c8[1], c8[2], c8[1], c8[2], H - 190, c8[0], H - 190, c8[0], c8[1], doors_x[3] - PH, c8[1]],
            'behaviors': [{'name': 'Тьма в камере 8', 'type': 'adjustDarknessLevel', 'system': {'mode': 0, 'modifier': 0.75}}]}]

# ---------------------------------------------------------------- документы
def wall_doc(w):
    k = w['kind']; d = {'c': w['c'], 'light': 20, 'move': 20, 'sight': 20, 'sound': 20, 'dir': 0, 'door': 0, 'ds': 0,
                        'threshold': {'light': None, 'sight': None, 'sound': None, 'attenuation': False}, 'animation': None}
    if k == 'limited': d.update(light=10, sight=10, sound=0)
    elif k == 'invisible': d.update(light=0, sight=0, sound=0)
    elif k == 'door':
        d['door'] = 1; d['ds'] = 2 if w.get('locked') else (1 if w.get('open') else 0)
        d['doorSound'] = 'futuristicHydraulic'; d['role'] = w['name']
    return d
def light_doc(l):
    a = l['anim']
    return {'x': l['x'], 'y': l['y'], 'hidden': l['hidden'], 'role': l['role'],
            'config': {'dim': l['dim'], 'bright': l['bright'], 'color': l['color'], 'alpha': l['alpha'], 'angle': 360, 'coloration': 1,
                       'attenuation': 0.5, 'luminosity': 0.5, 'saturation': 0, 'contrast': 0, 'shadows': 0, 'negative': False, 'priority': 0,
                       'animation': {'type': a[0] if a else None, 'speed': a[1] if a else 5, 'intensity': a[2] if a else 5, 'reverse': False},
                       'darkness': {'min': 0, 'max': 1}}}
doc = {'walls': [wall_doc(w) for w in walls], 'lights': [light_doc(l) for l in lights], 'sounds': sounds, 'regions': regions,
       'environment': {'darknessLevel': 0.25}}
json.dump(doc, open(os.path.join(ROOT, 'tools', 'markup', 'cells.json'), 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print('стен', len(walls), dict(Counter(w['kind'] for w in walls)), '· света', len(lights), dict(Counter(l['role'] for l in lights)),
      '· звуков', len(sounds), '· зон', len(regions))

if len(sys.argv) > 1:
    import cv2, numpy as np
    m = cv2.imread(os.path.join(MAPS, 'prison_block_7530x4048.webp')); s = 0.5
    m = np.clip(m.astype(np.float32) * 1.7 + 6, 0, 255).astype(np.uint8); m = cv2.resize(m, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    COL = {'wall': (60, 60, 255), 'invisible': (255, 200, 0), 'limited': (255, 0, 255), 'door': (0, 255, 0)}
    for w in walls:
        c = [int(v * s) for v in w['c']]; cv2.line(m, (c[0], c[1]), (c[2], c[3]), COL[w['kind']], 3 if w['kind'] == 'door' else 2)
    LC = {'lamp': (255, 255, 255), 'candle': (0, 160, 255), 'candle-4': (0, 160, 255), 'screen': (200, 255, 0), 'screen-4': (200, 255, 0),
          'red': (0, 0, 255), 'console': (0, 220, 255), 'arc': (255, 150, 80), 'alarm': (0, 0, 160), 'breach': (255, 200, 150)}
    for l in lights:
        p = (int(l['x'] * s), int(l['y'] * s)); cv2.circle(m, p, 9, LC[l['role']], -1); cv2.circle(m, p, 9, (0, 0, 0), 1)
        cv2.circle(m, p, int(l['dim'] / 5 * 200 * s), LC[l['role']], 1)
    for r in regions:
        pts = np.array(r['pts'], np.float32).reshape(-1, 2) * s; cv2.polylines(m, [pts.astype(np.int32)], True, (0, 255, 255), 1)
    cv2.imwrite(sys.argv[1], m, [cv2.IMWRITE_JPEG_QUALITY, 88])
