"""Dispatch film. The menus/HUD, moving game scenes, crate hinges and vehicle plates are photographed assets."""
import json,math,sys
from functools import lru_cache
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from edit import ROOT,HERE,W,H,FPS,END,START,SPAN,ROUTES,MODES,scene
sys.path.insert(0,str(HERE.parent/'editions'))
from picture import txt,center_paste as paste,rect,line,smooth
R=Image.Resampling
INK=(19,30,35);NIGHT=(19,30,39);SOFT=(190,204,208);WHITE=(246,244,232);PAPER=(237,231,210);MUTED=(71,86,88);GOLD=(251,190,84);JADE=(124,226,200);RUST=(153,61,35);GREEN=(24,105,91)
PAINT=[(243,185,80),(127,211,239),(230,145,123),(177,183,247),(150,222,176),(250,155,85)]
y,x=np.mgrid[:H,:W].astype('float32');x/=W;y/=H
LEFT=Image.fromarray(np.uint8(255*np.clip(.90*(1-x)**1.6+.11*y**4,0,.96)))
LOW=Image.fromarray(np.uint8(255*np.clip(.82*np.maximum((y-.50)/.50,0)**1.2+.32*np.maximum(1-y/.21,0),0,.91)))
SHADE=Image.new('RGB',(W,H),NIGHT)
@lru_cache(34)
def image(path,mode='RGB'):
    with Image.open(path) as f:return f.convert(mode)
def fit(im,size,zoom=1,fx=.5,fy=.5):
    w,h=size;sw,sh=im.size;r=min(sw/w,sh/h)/zoom;bw,bh=r*w,r*h;l=(sw-bw)*fx;t=(sh-bh)*fy
    return im.resize(size,R.BILINEAR,box=(l,t,min(sw,l+bw),min(sh,t+bh)))
def tag(im,s,X,Y,c=GOLD,ink=INK,n=17):
    from picture import face
    wid=round(face(n,580).getlength(s))+22;rect(im,(X,Y-n-4,X+wid,Y+6),c);txt(im,s,X+11,Y,n,ink,580)
def label(im,s,X,Y,n=20,c=SOFT):txt(im,s,X,Y,n,c,460)
def mast(im,s,num,pale=False):
    c=RUST if pale else GOLD;fg=INK if pale else WHITE
    rect(im,(55,36,63,57),c);txt(im,'CITY TANKS',76,56,23,fg,690);txt(im,'/   ПЕРЕД ВЫЕЗДОМ',206,54,17,c,500)
    txt(im,s+'     '+num,W-56,55,18,fg,560,'right');line(im,(56,74,W-56,74),(155,160,146) if pale else (77,94,98))
def foot(im,s,pale=False):
    c=MUTED if pale else SOFT;line(im,(56,656,1224,656),(160,164,148) if pale else (77,94,98));txt(im,s,57,689,18,c,490);txt(im,'СЕВЕРНОЕ ДЕПО     /     1.6',1222,689,18,c,560,'right')
@lru_cache(4)
def board(kind):
    pale=kind=='paper';base=PAPER if pale else (18,33,42) if kind=='navy' else (21,37,37);light=(-17,-12,-9) if pale else (41,48,43)
    b=np.exp(-(((x-.68)/.57)**2+((y-.48)/.51)**2));g=np.random.default_rng(1626).normal(0,.8,(H,W));im=Image.fromarray(np.uint8(np.clip(np.stack([base[i]+b*light[i]+g for i in range(3)],axis=-1),0,255)));d=ImageDraw.Draw(im,'RGBA');tone=(74,100,94) if pale else (147,190,186)
    for x0 in range(0,W,48):d.line((x0,0,x0,H),fill=(*tone,14 if x0%192==0 else 6))
    for y0 in range(0,H,48):d.line((0,y0,W,y0),fill=(*tone,14 if y0%192==0 else 6))
    # Mileage marks along the edge of the dispatch sheet.
    for y0 in range(84,650,12):d.line((0,y0,16 if y0%48==0 else 7,y0),fill=(*tone,86))
    return im
RULES={
 'boss':('30 очков до победы','Обычная машина — 1 очко. Босс — 5.'),
 'gravity':('Низкая гравитация','Отдача подбрасывает. У лёгких танков есть прыжок.'),
 'uprising':('Три жизни на машину','Заработай кровь и выбери силу между жизнями.'),
 'hybrid':('Три жизни и прыжки','Малая гравитация и силы за кровь в одном бою.'),
 'mad':('Одна жизнь, две модификации','Одна активная и одна пассивная — случайная пара.'),
 'burn':('Две жизни. Прочность убывает','Попадания по врагам лечат тебя, по союзникам — их.')}
CLASSES={'mt':'СРЕДНИЙ ТАНК','ht':'ТЯЖЁЛЫЙ ТАНК','spg':'САУ','td':'ПТ-САУ','lt':'ЛЁГКИЙ ТАНК'}
class Film:
    def __init__(self,work):
        self.work=work;self.db=json.loads((work/'ledger.json').read_text());self.tanks={v['id']:v for v in self.db['routes']};self.modes={v['id']:v for v in self.db['modes']}
        assert list(self.tanks)==ROUTES and list(self.modes)==MODES and self.db['period']==72*3600000
        for k in ROUTES:assert len(list((work/'plates'/k).glob('*.webp')))==56,k
    def ui(self,k):return image(self.work/'ui'/(k+'.png'))
    def shot(self,k,u,n,alpha=False):
        t=max(0,min(1,u))*(n-1);a=int(t);ext='webp' if alpha else 'jpg';folder=self.work/'rush'/k;mode='RGBA' if alpha else 'RGB'
        first=image(folder/f'{a:03}.{ext}',mode);return Image.blend(first,image(folder/f'{min(n-1,a+1):03}.{ext}',mode),t-a)
    def cover(self,u,end):
        im=fit(image(ROOT/'assets/depot-entry.webp'),(W,H),1.015+.04*(1-u if end else u),.76-.04*u,.55);im=Image.composite(SHADE,im,LEFT);mast(im,'ФИЛЬМ ОБ ОБНОВЛЕНИИ','16')
        tag(im,'СЕВЕРНОЕ ДЕПО    /    1.6',60,179,GOLD)
        if not end:
            txt(im,'ПЕРЕД',55,308,106,WHITE,680);txt(im,'ВЫЕЗДОМ',55,417,112,WHITE,680);label(im,'Боевой распорядок Северного депо',60,494,30,WHITE)
            foot(im,'6 СОБЫТИЙ     /     СНАБЖЕНИЕ     /     13 ВЕРШИН ДЕРЕВА')
        else:
            txt(im,'CITY TANKS',53,337,108,WHITE,690);txt(im,'1.6',59,430,83,GOLD,640);label(im,'Какую машину выведешь первой?',60,501,32,WHITE);foot(im,'ДО ВСТРЕЧИ В АНГАРЕ')
        return im
    def entrance(self,k,u):
        # Leave actual buttons and rail readable. The film label sits below, not over, the app.
        im=board('navy').copy();mast(im,'КОМАНДНЫЙ ПУНКТ','01');shot=self.ui(k)
        im.paste(fit(shot,(895,560),1+.022*smooth(u),.46,.37),(330,88));rect(im,(56,143,113,146),GOLD)
        if k=='gate':
            tag(im,'КПП  /  01',56,190);txt(im,'Добро',54,280,66,WHITE,620);txt(im,'пожаловать',54,351,58,WHITE,620,limit=258);label(im,'Вход  /  Регистрация',57,433,24);label(im,'Гость — без сети',57,475,23,JADE)
        else:
            tag(im,'АНГАР  /  02',56,190);txt(im,'Новое',54,280,68,WHITE,620);txt(im,'меню',54,352,71,WHITE,620);label(im,'Слева — сервисы.',57,431,24);label(im,'Сверху — «Режим».',57,469,24);label(im,'Снизу — снабжение.',57,507,24,JADE)
        foot(im,'ЗАПИСЬ ИНТЕРФЕЙСА    /    ВЕРСИЯ 1.6');return im
    def stores(self,k,u):
        im=board('navy').copy();mast(im,'СКЛАД АНГАРА','02');kit=k=='kits';paid=k!='shells';tag(im,'ВЕДОМОСТЬ СНАБЖЕНИЯ',58,141)
        txt(im,'Ремкомплект' if kit else 'Бронебойные',56,235,60,WHITE,620,limit=525);label(im,'Покупка за игровое серебро',58,283,28)
        txt(im,'1 × 500' if kit else '10 × 10',56,397,90,GOLD,600);label(im,'Итого: 500 серебра' if kit else 'Итого: 100 серебра',59,439,22)
        rect(im,(58,480,555,482),(90,112,113));label(im,'ЗАПАС',59,526,17,JADE);txt(im,'Было 1  /  Стало 2' if kit else 'Было 30  /  Стало 40' if paid else '30 снарядов',58,592,48,WHITE,580,limit=504)
        pic=self.ui(k);h=min(535,pic.height);paste(im,pic,916,363,h*pic.width/pic.height,h)
        foot(im,'ПОКУПКА ПОПОЛНЯЕТ СКЛАД   /   В БОЮ СПИСЫВАЕТСЯ ТОЛЬКО ИСПОЛЬЗОВАННОЕ');return im
    def formats(self,u):
        im=board('paper').copy();mast(im,'ДИСПЕТЧЕРСКАЯ','03',True);tag(im,'РАСПИСАНИЕ  /  ВНЕ РОТАЦИИ',58,149,GREEN,WHITE);txt(im,'Куда выезжаем?',55,248,65,INK,650,limit=555)
        label(im,'ОБЫЧНЫЕ БОИ',58,329,18,MUTED)
        for i,v in enumerate(['7 × 7','10 × 10','15 × 15']):
            a=58+i*175;rect(im,(a,352,a+154,415),INK);txt(im,v,a+77,399,35,WHITE,570,'center')
        label(im,'ПОЛИГОН',58,493,18,MUTED);txt(im,'Тренировка  /  Обучение',57,556,39,INK,570);paste(im,self.ui('modes'),941,362,514);foot(im,'ОСОБЫЕ БОИ — ОТДЕЛЬНОЕ СОБЫТИЕ 7 × 7 С БОТАМИ',True);return im
    def clock(self,u):
        im=board('navy').copy();mast(im,'БОЕВОЙ КАЛЕНДАРЬ','03');tag(im,'ОСОБЫЕ БОИ   /   7 × 7',57,147,JADE);txt(im,'72',53,344,166,GOLD,640);txt(im,'ЧАСА',222,335,52,WHITE,550);label(im,'Один режим на всех.',59,411,32,WHITE);label(im,'Полный круг — 18 суток.',59,459,27)
        label(im,'Текущий режим, следующий и таймер',59,553,20);label(im,'всегда видны в меню «Режим».',59,584,20)
        i0=min(5,int(u*6));
        for i,id in enumerate(MODES):
            Y=103+i*86;accent=PAINT[i];rect(im,(630,Y,1221,Y+74),INK if i!=i0 else (47,63,68));rect(im,(630,Y,636,Y+74),accent);txt(im,f'0{i+1}',652,Y+52,36,accent,620);txt(im,self.modes[id]['name'],721,Y+51,35,WHITE,560);txt(im,'72 ч',1201,Y+48,23,SOFT,430,'right')
        foot(im,'ПОРЯДОК РОТАЦИИ    /    КАЖДОЕ СОБЫТИЕ СНЯТО В СВОЁМ ОКНЕ UTC');return im
    def match(self,k,u):
        ix=MODES.index(k);m=self.modes[k];accent=PAINT[ix];pic=self.shot(k,u,42);im=board('navy').copy()
        im.paste(fit(pic,(W,493),1+.015*smooth(u),.5,.49),(0,0));tag(im,'ПОЛЕВАЯ ЗАПИСЬ   /   7 × 7 С БОТАМИ',51,53,INK,WHITE);tag(im,'ОКНО   0'+str(ix+1)+' / 06',51,91,accent)
        hud=self.ui('hud-'+k);paste(im,hud,1163-hud.width*.12,60+hud.height*.24,hud.width*1.20)
        for i in range(6):
            a=round(i*W/6);b=round((i+1)*W/6)-3;rect(im,(a,493,b,499),accent if i==ix else (74,91,94))
        txt(im,m['name'],52,574,63,WHITE,630,limit=574);label(im,m['en'].upper(),55,616,22,accent);rect(im,(641,529,643,628),accent)
        title,rule=RULES[k];txt(im,title,671,562,32,WHITE,560,limit=553);txt(im,rule,671,607,23,SOFT,430,limit=553);foot(im,'ПРОДОЛЖИТЕЛЬНОСТЬ ОКНА   /   72 ЧАСА');return im
    def box(self,k,u):
        gold=k=='golden';hu=k=='national-hungary';im=board('paper' if not gold else 'navy').copy();dark=not gold;fg=INK if dark else WHITE;c=GREEN if dark else GOLD
        mast(im,'ПРИЁМКА ГРУЗА',{'golden':'AU','national-hungary':'HU','national-uk':'UK'}[k],dark);tag(im,'МАГАЗИН  /  ЗОЛОТАЯ СЕРИЯ' if gold else 'ВЕНГРИЯ  /  ЗА ПОБЕДУ' if hu else 'БРИТАНИЯ  /  ЗА ПОБЕДУ',57,147,c,WHITE if dark else INK)
        s1,s2=('Золотой','ящик') if gold else ('Столярный','сундук') if hu else ('Кофр','картографа');txt(im,s1,55,242,68,fg,620);txt(im,s2,55,321,74,fg,620)
        name,stat=('Цена','1 000 G') if gold else ('Шанс получить ящик','20 %');label(im,name.upper(),58,409,20,c);txt(im,stat,56,481,60,fg,590)
        label(im,('12 машин в золотой серии' if gold else '4 машины в списке наград' if hu else '15 машин в списке наград'),58,558,27,MUTED if dark else SOFT)
        # The box keeps its actual lid and internal cargo. No synthetic substitute for either national model.
        pic=self.shot(k,u,82,True);paste(im,pic,882,387,740)
        foot(im,'ВЫДАЧА МАШИНЫ НЕ ГАРАНТИРОВАНА' if gold else 'ПОБЕДА В КОМАНДНОМ БОЮ НА МАШИНЕ ЭТОЙ НАЦИИ   /   НЕ ПРОДАЁТСЯ',dark);return im
    def depot(self,u):
        im=self.shot('gold-depot',u,92).resize((W,H),R.BILINEAR);im=Image.composite(SHADE,im,LOW);tag(im,'ЗОЛОТАЯ СЕРИЯ   /   ИГРОВОЙ АНГАР',52,62,GOLD);txt(im,'Mars',51,622,78,WHITE,640);label(im,'Полированное покрытие   /   характеристики без изменений',54,674,28,WHITE);return im
    def identity(self,k,u):
        im=board('navy').copy();mast(im,'ЛИЧНОЕ ДЕЛО','05');folio=k=='folio';badge=k=='badge';tag(im,'КАРТОЧКА ИГРОКА   /   КОЛЛЕКЦИЯ',57,134,JADE)
        txt(im,'Значок на карточке' if badge else 'Фон профиля' if not folio else 'Футляр «Личное дело»',55,208,58,WHITE,610)
        if not folio:
            p=self.ui('card-fox' if badge else 'card-aurora');a=self.ui('card-stock' if badge else 'card-fox');card=Image.blend(a,p,smooth((u-.17)/.25));paste(im,card,640,353,985);paste(im,self.ui('badges' if badge else 'banners'),640,544,985)
        else:
            paste(im,image(ROOT/'assets/crates/insignia-open.webp','RGBA'),862,419,620);txt(im,'5 000',56,346,84,GOLD,620);label(im,'игрового серебра',58,390,29,WHITE);label(im,'Один недостающий значок или фон.',59,494,26);label(im,'Без дубликатов и боевых бонусов.',59,538,26)
        foot(im,'6 ЗНАЧКОВ   /   6 ПАНОРАМ   /   ПРИМЕРКА И УСТАНОВКА');return im
    @lru_cache(4)
    def paper(self,id):
        t=self.tanks[id];ix=ROUTES.index(id);im=board('paper').copy();mast(im,'МАРШРУТ ИССЛЕДОВАНИЯ',f'{ix+1:02} / 13',True)
        tag(im,t['country'].upper()+'   /   '+CLASSES[t['cls']],58,131,GREEN,WHITE);txt(im,t['name'],54,214,72,INK,630,limit=1172)
        for j,(val,cap) in enumerate([(str(t['hp']),'ПРОЧНОСТЬ'),(str(t['speed'])+' км/ч','СКОРОСТЬ В ИГРЕ')]):
            line(im,(58,278+j*112,255,278+j*112),(162,168,149));label(im,cap,60,307+j*112,17,MUTED);txt(im,val,57,363+j*112,48,INK,590)
        rect(im,(58,568,1222,632),INK);r=t['route'];
        for i,tank in enumerate(r):
            X=76+i*392;txt(im,['VIII','IX','X'][i],X,610,24,GOLD,600);txt(im,tank,X+51,610,27,WHITE,530,limit=302)
            if i<2:txt(im,'›',X+357,610,31,SOFT,570)
        foot(im,'ДРЕВО РАЗВИТИЯ    /    ПОСЛЕДНИЕ ТРИ СТУПЕНИ',True);return im
    def plate(self,id,u):
        im=self.paper(id).copy();pos=round(55*smooth(u));pic=image(self.work/'plates'/id/f'{pos:02}.webp','RGBA');paste(im,pic,784,391,748);return im
    def action(self,k,u):
        id='GB-010' if k=='drive' else 'GB-040';im=Image.composite(SHADE,self.shot(id,u,64).resize((W,H),R.BILINEAR),LOW);tag(im,'С ПОЛИГОНА   /   ИГРОВЫЕ КАДРЫ',52,58,JADE);txt(im,self.tanks[id]['name'],52,611,66,WHITE,600);label(im,'Британский лёгкий танк   /   X уровень' if k=='drive' else 'Два ствола   /   два снаряда за залп',54,663,29,WHITE);return im
    def frame(self,n):
        t=n/FPS;k,u=scene(t)
        if k in ('cover','end'):im=self.cover(u,k=='end')
        elif k in ('gate','hangar'):im=self.entrance(k,u)
        elif k in ('shells','shells-paid','kits'):im=self.stores(k,u)
        elif k=='formats':im=self.formats(u)
        elif k=='clock':im=self.clock(u)
        elif k in MODES:im=self.match(k,u)
        elif k in ('golden','national-hungary','national-uk'):im=self.box(k,u)
        elif k=='gold-depot':im=self.depot(u)
        elif k in ('badge','banner','folio'):im=self.identity(k,u)
        elif k in ROUTES:im=self.plate(k,u)
        else:im=self.action(k,u)
        # Running ruler provides a quiet continuity from one dispatch to the next.
        if k not in ('cover','end'):rect(im,(0,716,max(1,int(W*t/END)),719),GOLD)
        fade=min(1,t/.24,(END-t)/.58)
        return Image.blend(SHADE,im,max(0,fade)) if fade<1 else im
