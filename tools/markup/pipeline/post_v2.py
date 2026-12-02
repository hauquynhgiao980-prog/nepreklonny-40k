"""Разметка поста охраны на карте 5155×4314 (клетка 200): стены, двери, свет, звуки, зоны → tools/markup/post.json.

Карта собрана из четырёх картинок: кабинет и допросная сверху, коридор, хранилище с предбанником снизу.
Места проходов и тайлов берутся из maps/02_guard_post/layout_v2.json, остальное снято с карты по сетке.
Запуск из корня репозитория: python3 tools/markup/pipeline/post_v2.py [картинка_проверки.jpg]
"""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
MAPS = os.path.join(ROOT, 'maps', '02_guard_post')
LAY = json.load(open(os.path.join(MAPS, 'layout_v2.json'), encoding='utf-8'))
W, H = LAY['size']
G = LAY['geom']
SND = 'modules/nepreklonny-40k/sounds/ambient/'

# ---------------------------------------------------------------- опорные линии
D1 = (G['CX'] + G['A1'] - G['HW'], G['CX'] + G['A1'] + G['HW'])        # проход кабинета: 1326–1554
D2 = (G['CX'] + G['A2'] - G['HW'], G['CX'] + G['A2'] + G['HW'])        # проход допросной: 3228–3456
D3 = (G['CX'] + G['A2'] - G['SHALF'], G['CX'] + G['A2'] + G['SHALF'])  # проход к хранилищу: 3261–3423
TOPW = G['YCUT'] + 46                 # середина верхней чёрной прокладки: 1581
BOTW = G['YB'] + G['TS'] // 2         # середина нижней чёрной прокладки: 3167
F0, F1 = 1890, 2785                   # кромки пола коридора
CW, CE = 359, 4690                    # торцы коридора: западная стена и рама гермодвери
WEST = (2208, 2464)                   # проход на запад, к блоку камер
GATE = (2050, 2640)                   # створка гермодвери
OFF = (270, 130, 2548)                # кабинет: левая стена, верх, правая стена
TOR = (2600, 110, 4110)               # допросная
STO = (985, 4245)                     # хранилище: левая стена и низ
INNER = (3073, 3167, 3262)            # стена между хранилищем и предбанником: кромка, середина, кромка
INNER_DOOR = (3592, 3849)
VEST_R = 3590                         # правая стена предбанника: люк к залу этапа
HATCH = (3350, 3790)

walls, lights = [], []
def seg(a, b, kind, **kw): walls.append({'c': [a[0], a[1], b[0], b[1]], 'kind': kind, **kw})
def chain(pts, kind, closed=False):
    k = len(pts)
    for i in (range(k) if closed else range(k - 1)): seg(pts[i], pts[(i + 1) % k], kind)
def box(x0, y0, x1, y1, kind='invisible'): chain([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], kind, closed=True)
def line_with_gaps(y, x0, x1, gaps, kind):
    xs = [x0] + [v for g in sorted(gaps) for v in g] + [x1]
    for a, b in zip(xs[0::2], xs[1::2]): seg((a, y), (b, y), kind)

# ---------------------------------------------------------------- коридор
line_with_gaps(TOPW, CW, CE, [D1, D2], 'wall')                 # общая стена с кабинетом и допросной
line_with_gaps(BOTW, CW, CE, [D3], 'wall')                     # общая стена с хранилищем
line_with_gaps(F0, CW, CE, [D1, D2], 'invisible')              # кромка пола: на стену с пультами не зайти
line_with_gaps(F1, CW, CE, [D3], 'invisible')
for x in D1 + D2: seg((x, TOPW), (x, F0), 'wall')              # бока проходов под арками
for x in D3: seg((x, F1), (x, BOTW), 'wall')
seg((D1[0], TOPW), (D1[1], TOPW), 'door', name='office', open=True)
seg((D2[0], TOPW), (D2[1], TOPW), 'door', name='interrogation', locked=True)
seg((D3[0], BOTW), (D3[1], BOTW), 'door', name='storage')
# запад: проход в темноту, к блоку камер
seg((CW, TOPW), (CW, WEST[0]), 'wall'); seg((CW, WEST[0]), (0, WEST[0]), 'wall')
seg((0, WEST[1]), (CW, WEST[1]), 'wall'); seg((CW, WEST[1]), (CW, BOTW), 'wall')
# восток: гермодверь в торцевой стене, заперта по тревоге
seg((CE, TOPW), (CE, GATE[0]), 'wall'); seg((CE, GATE[0]), (CE, GATE[1]), 'door', name='exitR', locked=True); seg((CE, GATE[1]), (CE, BOTW), 'wall')

# ---------------------------------------------------------------- кабинет дежурного
chain([(OFF[0], TOPW), (OFF[0], OFF[1]), (OFF[2], OFF[1]), (OFF[2], TOPW)], 'wall')
seg((OFF[0], 430), (OFF[2], 430), 'invisible')                 # полоса машин и ламп у верхней стены
box(365, 430, 705, 1405)                                       # пульт наблюдения
box(835, 490, 1552, 742)                                       # стол дежурного
box(1985, 410, 2428, 858)                                      # оружейный шкаф под полем
box(2288, 858, 2412, 1058)                                     # ниша со свечами

# ---------------------------------------------------------------- допросная
chain([(TOR[0], TOPW), (TOR[0], TOR[1]), (TOR[2], TOR[1]), (TOR[2], TOPW)], 'wall')
box(2640, 180, 2995, 640)                                      # насос и короба у левой стены
box(2640, 790, 3012, 1332)                                     # пульт протокола
box(3212, 250, 3452, 642)                                      # кресло
box(3650, 290, 3962, 402)                                      # стойка со свечами
box(3800, 490, 3982, 1016)                                     # каталка
box(3865, 1040, 3992, 1302)                                    # столик с инструментами
box(3775, 1310, 3996, 1519)                                    # медицинский ящик

# ---------------------------------------------------------------- хранилище и предбанник
chain([(STO[0], BOTW), (STO[0], STO[1]), (VEST_R, STO[1])], 'wall')
seg((VEST_R, BOTW), (VEST_R, HATCH[0]), 'wall'); seg((VEST_R, HATCH[0]), (VEST_R, HATCH[1]), 'door', name='toHall'); seg((VEST_R, HATCH[1]), (VEST_R, STO[1]), 'wall')
seg((INNER[1], BOTW), (INNER[1], INNER_DOOR[0]), 'wall')
seg((INNER[1], INNER_DOOR[0]), (INNER[1], INNER_DOOR[1]), 'door', name='storageInner')
seg((INNER[1], INNER_DOOR[1]), (INNER[1], STO[1]), 'wall')
for x in (INNER[0], INNER[2]):                                 # кромки толстой стены и бока проёма в ней
    seg((x, G['SY'] + 6), (x, INNER_DOOR[0]), 'invisible'); seg((x, INNER_DOOR[1]), (x, STO[1]), 'invisible')
for y in INNER_DOOR: seg((INNER[0], y), (INNER[2], y), 'wall')
seg((STO[0], 3400), (1930, 3400), 'invisible')                 # лампы, вентиляторы и трубы у верхней стены
box(1000, 3240, 1262, 4236)                                    # неисправный агрегат
box(1440, 3260, 1832, 3622)                                    # когитатор учёта
box(1930, 3410, 2546, 3482)                                    # скамья
box(2680, 3380, 3056, 3606)                                    # ящик с пустотными костюмами
box(1180, 4020, 2692, 4236)                                    # рундуки у нижней стены
box(2840, 3850, 3072, 4192)                                    # ящик надзирателей

# ---------------------------------------------------------------- свет
KIND = {
 'lamp':    dict(color='#d9ecff', dim=16, bright=3, alpha=0.18, att=0.8, anim=('torch', 1, 1)),
 'side':    dict(color='#d9ecff', dim=11, bright=2, alpha=0.16, att=0.8, anim=('torch', 1, 1)),
 'surg':    dict(color='#f4f8ff', dim=9, bright=4, alpha=0.30, att=0.6, anim=('torch', 3, 4)),      # лампа-манипулятор над креслом
 'candle':  dict(color='#ffa550', dim=5, bright=1.5, alpha=0.26, anim=('flame', 4, 3)),
 'shrine':  dict(color='#ff9438', dim=9, bright=3, alpha=0.32, anim=('flame', 4, 3)),
 'cage':    dict(color='#ffab4a', dim=11, bright=3.5, alpha=0.30, anim=('torch', 2, 2)),
 'screen':  dict(color='#62f0c8', dim=5, bright=1.5, alpha=0.22, anim=('pulse', 1, 1)),
 'stasis':  dict(color='#6fb7ff', dim=4.5, bright=1.5, alpha=0.24, anim=('pulse', 2, 2)),            # поле над оружейным шкафом
 'pilot':   dict(color='#5fb4ff', dim=4, bright=1.2, alpha=0.34, anim=('flame', 5, 4)),              # голубой огонёк у порта агрегата: пожар в трубопроводах
}
ROLE = {'side': 'lamp', 'shrine': 'candle'}
def light(kind, x, y, role=None, **kw):
    lights.append({'x': round(x), 'y': round(y), 'kind': kind, 'role': role or ROLE.get(kind, kind), 'hidden': False, **{**KIND[kind], **kw}})

# места сняты с карты по цвету: холодные полосы ламп, тёплые огни, зелёные экраны
for x in (658, 1439, 2203): light('lamp', x, 215)                                   # кабинет: три лампы под потолком
for y in (611, 1342): light('side', 2455, y)
for x, y in ((445, 469), (642, 488), (433, 811), (656, 866), (446, 1065), (443, 1353), (649, 1339)): light('candle', x, y)
light('shrine', 1658, 340); light('shrine', 2310, 965)
for x, y in ((562, 738), (473, 971), (461, 1199)): light('screen', x + 70, y)       # свет сдвинут с пульта на пол
light('stasis', 2269, 630)
light('lamp', 3328, 190); light('side', 4040, 832); light('side', 2650, 808)        # допросная
light('surg', 3173, 420); light('shrine', 3790, 345)
for x, y in ((2750, 888), (2746, 1061), (2751, 1232)): light('screen', x + 90, y)
light('cage', 4207, 1925); light('cage', 4207, 2750)                                # коридор: лампы в решётках у гермодвери
for x in (900, 2200, 3300): light('side', x, 2337, color='#bcd6e6', dim=13, alpha=0.10)   # коридор: ровный слабый свет
light('lamp', 1564, 3300); light('lamp', 2279, 3320); light('side', 3400, 3330)     # хранилище и предбанник
light('cage', 1970, 4110); light('screen', 1555, 3500)
light('pilot', 1300, 3835)

# ---------------------------------------------------------------- звуки и зоны
def snd(name, file, x, y, r, vol, walls=False, hidden=False):
    return {'role': name, 'path': (file if '/' in file else SND + file), 'x': x, 'y': y, 'radius': r, 'volume': vol, 'walls': walls, 'hidden': hidden}
sounds = [snd('hum', 'ship_hum.ogg', W // 2, H // 2, 160, .28), snd('siren', 'siren_distant.ogg', W // 2, H // 2, 150, .25),
          snd('cogitator', 'cogitator.ogg', 540, 900, 22, .5, True), snd('candles', 'candles.ogg', 3790, 345, 14, .5, True),
          snd('vox', 'modules/nepreklonny-40k/maps/02_guard_post/vox_imperator_zashishaet.ogg', 2820, 1060, 34, .6),
          snd('jet', 'steam_vents.ogg', 1246, 3835, 38, .4)]                         # шипение пожара в трубах слышно из коридора
NOTE = 'const tok = event.data.token; if (!tok || !event.user?.isSelf) return;\n' \
       'const gm = ChatMessage.getWhisperRecipients("GM").map(u => u.id);\n'
def notify(text): return NOTE + f'ChatMessage.create({{ content: `<b>${{tok.name}}</b> {text}`, whisper: gm, speaker: {{ alias: "Непреклонный" }} }});'
def rect(x0, y0, x1, y1): return [x0, y0, x1, y0, x1, y1, x0, y1]
def exitz(name, pts, text): return {'name': name, 'color': '#d9a21b', 'pts': pts, 'behaviors': [
    {'name': 'Сообщить мастеру', 'type': 'executeScript', 'system': {'events': ['tokenEnter'], 'source': notify(text)}}]}
regions = [exitz('Выход: к блоку камер (запад)', rect(40, WEST[0] + 10, CW - 15, WEST[1] - 10), 'у западного выхода с поста: там блок камер.'),
           exitz('Гермодверь: восток', rect(CE - 220, GATE[0], CE - 10, GATE[1]), 'у восточной гермодвери: она заперта по тревоге.'),
           exitz('Люк: к залу этапа', rect(INNER[2] + 10, HATCH[0], VEST_R - 10, HATCH[1]), 'у люка с шевронами: дальше «Зал этапа».')]

# ---------------------------------------------------------------- документы
def wall_doc(w):
    k = w['kind']; d = {'c': [round(v) for v in w['c']], 'light': 20, 'move': 20, 'sight': 20, 'sound': 20, 'dir': 0, 'door': 0, 'ds': 0,
                        'threshold': {'light': None, 'sight': None, 'sound': None, 'attenuation': False}, 'animation': None}
    if k == 'invisible': d.update(light=0, sight=0, sound=0)
    elif k == 'door':
        d['door'] = 1; d['ds'] = 2 if w.get('locked') else (1 if w.get('open') else 0)
        d['doorSound'] = 'futuristicHydraulic'; d['role'] = w['name']
    return d
def light_doc(l):
    a = l['anim']
    return {'x': l['x'], 'y': l['y'], 'hidden': l['hidden'], 'role': l['role'],
            'config': {'dim': l['dim'], 'bright': l['bright'], 'color': l['color'], 'alpha': l['alpha'], 'angle': 360, 'coloration': 1,
                       'attenuation': l.get('att', 0.5), 'luminosity': 0.5, 'saturation': 0, 'contrast': 0, 'shadows': 0, 'negative': False, 'priority': 0,
                       'animation': {'type': a[0] if a else None, 'speed': a[1] if a else 5, 'intensity': a[2] if a else 5, 'reverse': False},
                       'darkness': {'min': 0, 'max': 1}}}
doc = {'walls': [wall_doc(w) for w in walls], 'lights': [light_doc(l) for l in lights], 'sounds': sounds, 'regions': regions,
       'environment': {'darknessLevel': 0.25}}
json.dump(doc, open(os.path.join(ROOT, 'tools', 'markup', 'post.json'), 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print('стен', len(walls), dict(Counter(w['kind'] for w in walls)), '· света', len(lights), dict(Counter(l['role'] for l in lights)),
      '· звуков', len(sounds), '· зон', len(regions))

if len(sys.argv) > 1:
    import cv2, numpy as np
    m = cv2.imread(os.path.join(MAPS, f'post_v2_{W}x{H}.webp')); s = 0.42
    m = np.clip(m.astype(np.float32) * 1.7 + 8, 0, 255).astype(np.uint8); m = cv2.resize(m, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    COL = {'wall': (60, 60, 255), 'invisible': (255, 200, 0), 'door': (0, 255, 0)}
    for w in walls:
        c = [int(v * s) for v in w['c']]; cv2.line(m, (c[0], c[1]), (c[2], c[3]), COL[w['kind']], 4 if w['kind'] == 'door' else 2)
    LC = {'lamp': (255, 255, 255), 'candle': (0, 160, 255), 'screen': (200, 255, 0), 'cage': (0, 200, 255), 'surg': (255, 255, 255), 'stasis': (255, 160, 60), 'pilot': (255, 120, 0)}
    for l in lights:
        p = (int(l['x'] * s), int(l['y'] * s)); cv2.circle(m, p, 7, LC[l['role']], -1); cv2.circle(m, p, 7, (0, 0, 0), 1)
    for r in regions:
        pts = np.array(r['pts'], np.float32).reshape(-1, 2) * s; cv2.polylines(m, [pts.astype(np.int32)], True, (0, 255, 255), 2)
    for t in LAY['tiles']:
        cv2.rectangle(m, (int(t['x'] * s), int(t['y'] * s)), (int((t['x'] + t['width']) * s), int((t['y'] + t['height']) * s)), (255, 0, 255), 2)
    cv2.imwrite(sys.argv[1], m, [cv2.IMWRITE_JPEG_QUALITY, 86])
