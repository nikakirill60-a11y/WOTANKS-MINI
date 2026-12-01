"""Draw the depot's enamel emblems and panoramic screen prints, entirely offline.
Run python3 -B tools/profile_art.py after changing the original paths below.
"""
from pathlib import Path
from random import Random

OUT = Path(__file__).resolve().parents[1] / 'assets/profile'
OUT.mkdir(parents=True, exist_ok=True)


def path(d, fill, more=''):
    return f'<path d="{d}" fill="{fill}" {more}/>'


def line(d, ink, width=2, more=''):
    return path(d, 'none', f'stroke="{ink}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round" {more}')


def circle(x, y, r, fill):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"/>'


def rect(x, y, w, h, fill, more=''):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" {more}/>'


def svg(name, view, body):
    (OUT/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}">{body}</svg>\n')


def badge(key, colors, drawing):
    top, bottom, light, trim = colors
    edge = 'M64 4 108 20 121 39 115 83 94 105 64 123 34 105 13 83 7 39 20 20Z'
    inner = 'M64 13 103 27 112 42 106 79 88 99 64 114 40 99 22 79 16 42 25 27Z'
    defs = f'''<defs><linearGradient id="enamel" x2=".28" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="{top}"/><stop offset="1" stop-color="{bottom}"/></linearGradient><linearGradient id="rim" x2=".85" y2="1"><stop stop-color="{light}"/><stop offset=".34" stop-color="{trim}"/><stop offset=".54" stop-color="{light}"/><stop offset="1" stop-color="{trim}"/></linearGradient><pattern id="weave" width="6" height="6" patternUnits="userSpaceOnUse"><path d="m-1 1 2-2m0 6 6-6m-2 8 2-2" fill="none" stroke="#fff" stroke-opacity=".11"/></pattern></defs>'''
    center = path(edge,'#111b21') + path(edge,'url(#rim)','transform="translate(2.56 2.56) scale(.96)"') + path(inner,'url(#enamel)') + path(inner,'url(#weave)')
    center += line('M22 52 28 32 52 22M76 22 100 32 106 52M27 79 43 96 53 102M75 102 85 96 101 79',light,1.3,'opacity=".65"')
    rivets = ''.join(circle(x,y,1.7,light) for x,y in [(64,19),(23,58),(105,58),(64,108)])
    svg('badge-'+key,'0 0 128 128',defs+center+rivets+drawing)


badge('chevron',('#52696a','#183138','#f9e1a1','#91704a'),
      path('m29 46 35 18 35-18-5 14-30 16-30-16z','#ffdda0')+path('m38 65 26 14 26-14-4 12-22 14-22-14z','#c29155')+
      path('m64 27 3 8 9 1-7 6 2 9-7-5-7 5 2-9-7-6 9-1z','#ffe9b3')+line('m37 49 27 14 27-14','#fff0c0',1.4))
badge('fox',('#a95b38','#4b282a','#ffdfa2','#a87950'),
      path('m30 32 25 15 9-3 11 3 24-15-5 38-16 12-14 17-14-17-16-12Z','#f9ce79')+
      path('m35 39 13 11-11 7zm59 0-13 11 11 7z','#4e3737')+path('m40 58 16-8 8 6 9-6 15 8-10 9-14 23-15-23z','#db8348')+
      path('m36 63 16 6 12 21-15-12zm56 0-16 6-12 21 15-12z','#fff1cd')+path('m43 61 11 4-2 4zm42 0-11 4 2 4zM58 85h12l-6 8z','#212a32')+
      line('m62 58 2-3 2 3','#ffdda2',2))
badge('signal',('#30756d','#163639','#f5d99c','#7e9c88'),
      line('M52 37q-20 15 0 31M45 30q-29 22 0 45M76 37q20 15 0 31M83 30q29 22 0 45','#9bdac7',3)+
      path('m64 51 17 41h-7l-3-9H57l-3 9h-7zm0 12-5 14h10z','#ffe4a0')+circle(64,50,5,'#fff3d4')+line('M49 94h30M60 71l12 11','#fff0bb',2))
badge('falcon',('#406d84','#1d334d','#d8e7de','#738fa7'),
      path('m23 43 34 9 13-11 17 1 13 9-13 2-7 8-1 12-26 22 5-17-21 7 16-17-20 2 15-10z','#d9e7e3')+
      path('m25 44 37 12-10 4zm13 20 26-7-10 12zm6 14 20-13-8 12zm20 5 10-20-1 13z','#80a9b7')+
      path('m71 47 12-1 9 5-9-2-4 4z','#fbd292')+circle(81,48,1.8,'#263542'))
badge('owl',('#645476','#302e48','#f1d8a9','#998396'),
      path('m35 34 22 11 7-3 8 3 21-11-3 22-3 25-23 16-23-16-3-25z','#cea583')+
      path('m40 50 19 5 5 9 5-9 19-5-3 17-14 9-7-8-7 8-14-9z','#edcc9c')+
      path('m40 46 23 8 1 9-9-8-15-4zm48 0-23 8-1 9 9-8 15-4z','#483847')+
      circle(51,61,5,'#352e41')+circle(77,61,5,'#352e41')+circle(52,60,2,'#ffda78')+circle(76,60,2,'#ffda78')+
      path('m59 66 5-5 5 5-5 10z','#9e6449')+line('m52 79 5 4 3-2m8 0 3 2 5-4m-17 8 5 4 5-4','#71515a',2))
badge('compass',('#3b7378','#172f44','#f9dea6','#92b1a0'),
      '<circle cx="64" cy="63" r="27" fill="none" stroke="#b3ccbc" stroke-width="2"/>'+
      line('m43 42 42 42m0-42-42 42','#92b3aa',2)+path('m64 27 7 29 26 7-26 7-7 29-7-29-26-7 26-7z','#ffe3a3')+
      path('m64 27 0 36 7-7zm33 36H64l7 7zM64 99V63l-7 7zM31 63h33l-7-7z','#af7947')+circle(64,63,4,'#fff3c5'))


# Each plate has its own composition; the low-contrast left margin carries the callsign in the UI.
W,H=1120,256

def banner(key,sky,art,night=False):
    rng=Random('cartographer/'+key)
    defs=f'''<defs><linearGradient id="sky" x1="0" y1="0" x2=".88" y2="1"><stop stop-color="{sky[0]}"/><stop offset=".64" stop-color="{sky[1]}"/><stop offset="1" stop-color="{sky[2]}"/></linearGradient><pattern id="print" width="7" height="7" patternUnits="userSpaceOnUse"><path d="m0 7 7-7" stroke="#ffedd0" stroke-opacity=".08" stroke-width=".8"/></pattern><pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".65" fill="#efdecd" opacity=".17"/><circle cx="3" cy="4" r=".6" fill="#13282e" opacity=".15"/></pattern></defs>'''
    stars=''
    if night:
        for i in range(94):
            x,y=rng.randrange(W),rng.randrange(149); stars+=circle(x,y,rng.choice([.65,1,1.3]),rng.choice(['#b5cccb','#f0d9a9','#a6c9ce']))
    else:
        for i in range(15):
            x,y=rng.randrange(420,1090),rng.randrange(15,80);stars+=line(f'm{x} {y}q3 -2 6 2 3 -4 6 -3',sky[0],1,'opacity=".52"')
    svg('banner-'+key,f'0 0 {W} {H}',defs+rect(0,0,W,H,'url(#sky)')+stars+art+rect(0,0,W,H,'url(#grain)'))


def pines(x,y,step,n,color,scale=1):
    return ''.join(path(f'M0 0-5 9h3l-6 9h5l-7 9H8l-7-9h5l-6-9h3z',color,
        f'transform="translate({x+i*step} {y+(i*11)%14}) scale({scale*(.7+((i*7)%11)/16):.2f})"') for i in range(n))


def stripes(start,end,y,color,step=21):
    return ''.join(rect(x,y+(x//step%4)*2,step*.58,1.3,color) for x in range(start,end,step))


a=circle(858,71,38,'#efc886')+path('M0 153 96 122 155 144 295 110 420 135 541 111 678 141 747 103 805 124 965 82 1120 125V256H0Z','#59646a')
a+=path('M0 194 184 159 280 164 430 141 586 165 740 133 952 156 1120 116V256H0Z','#344954')
a+=path('M550 218v-56l64-24 73 24v56zm142 0v-68l79-32 92 32v68z','#243941')+line('m545 162 69-26 78 27m-4-14 83-33 95 33','#dfb781',3)
a+=''.join(rect(x,170,12,7,'#e7c087') for x in range(570,673,21))+''.join(rect(x,165,13,9,'#f4d8a2') for x in range(710,851,24))
a+=path('M886 215v-99h21v99zm35 0v-82h9v82z','#23343f')+rect(883,111,27,6,'#d7baa0')
a+=line('M958 206 977 39 997 206M968 129l23 24-30 31 12-59 15-38-13-24M951 89h49M978 40V26m-5 15h10','#283944',3)+circle(978,26,2.6,'#fac486')
a+=path('M0 207q280-26 471-6t649-1v56H0Z','#192f3a')+line('M0 240q420-20 740-28t380-8m-1120 46q534-29 892-37','#a68968',2)+stripes(760,1110,224,'#ae875d')
banner('depot',('#223443','#626a70','#e0a773'),a,True)

a='''<defs><linearGradient id="aur" x2=".88" y2=".9"><stop stop-color="#46c8b3" stop-opacity=".02"/><stop offset=".45" stop-color="#86f2b7" stop-opacity=".8"/><stop offset="1" stop-color="#5fbba8" stop-opacity=".02"/></linearGradient></defs>'''
for i in range(5):
    a+=path(f'M{245+i*36} -20 Q590 {20+i*7} 658 {66+i*3} T938 {36-i*3} Q1065 8 1130 51 V{4-i*7} Q1002 -16 902 12 T674 {30+i*3} Q540 -16 450 -20Z','url(#aur)',f'opacity="{.52-i*.055}"')
a+=path('M0 174 130 126 240 156 405 107 491 151 627 96 690 135 765 82 852 145 936 89 990 123 1051 84 1120 119v137H0Z','#507681')+path('m635 105 40 17 15 13-65-27zm91 9 39-32 57 41-44-17-15-12-17 20zm177 0 33-25 39 25-30-9-13-9z','#b3d4cf')
a+=path('M0 169 212 163 376 185 597 158 760 166 917 144 1120 155v101H0Z','#255762')+path('M403 256q97-32 215-38l223-37-88-6 167-18-76 20 73 4-178 34-136 41Z','#77aaa9')
a+=pines(883,144,13,22,'#133e45',1.15)+pines(477,175,16,12,'#193f49',.88)+stripes(621,865,208,'#b5d4c4')+path('M0 225q206-48 444 1l87 30H0zm807 31q147-50 313-56v56Z','#14333d')
banner('aurora',('#152d44','#285663','#85bab1'),a,True)

a=circle(871,78,48,'#ffe2a4')+path('M0 155 117 113 198 122 331 101 446 118 600 102 703 119 844 86 965 113 1120 105v151H0Z','#cf906f')
a+=path('M556 160 649 132 682 127 694 94 733 92 742 115 771 125 772 137 860 154zm277-11 48-19 23-26 38 2 17 28 82 19z','#ac6857')+line('m698 98 29-1m-40 28 50-5m172-11 26 1','#e0a07f',2)
a+=path('M0 174Q206 121 418 172t371-9q145-51 331-25v118H0Z','#e8ac70')+path('M0 197Q278 143 488 195t443-23q86-25 189-20v104H0Z','#b7654c')+path('M220 256q225-81 374-56 115 18 193 5 142-23 245-59-122 63-254 85-119 17-209 25Z','#f4c083')
a+=path('M0 212q270-15 444 44H0Zm697 44q143-35 217-57t206-25v82Z','#77484a')+stripes(798,1120,221,'#a15e50')+line('M560 240q118-20 188-19m160-39 56-20m-310 55 92-9','#f9d697',2)
banner('dunes',('#965654','#d08e71','#fae0a3'),a)

a=circle(846,81,44,'#f8ce93')+rect(0,163,W,93,'#637b80')+path('M0 161h118v-19h28v18h73v-26h19v18h47v-25h33v33l133-5v-21h44v21h49v-31h15v27h88v-21h41v23h77v-15h35v16h320v21H0Z','#617882')
for x,y,s in [(638,46,.82),(902,26,1.06),(1025,68,.75)]:
    crane=path('M-13 150-7 59h12l14 91H9L0 79l-5 71Z','#2b424d')+rect(-16,47,31,13,'#364c55')+path('m-23 49 9-12 108-33 1 7-81 39Z','#364c55')+line('M-10 43 5 20l88-16M6 20l17 16m55-25v47','#374b53',2)+rect(72,56,12,5,'#52616a')
    a+=f'<g transform="translate({x} {y}) scale({s})">{crane}</g>'
a+=path('M0 188q255-16 431 5t287-1q207-19 402-20v84H0Z','#3f636d')+stripes(505,1110,203,'#90a4a0',29)
a+=path('m682 200 253-2-26 19-210 1Z','#233d49')+rect(725,183,138,14,'#b06e52')+rect(748,175,67,7,'#e1a66f')+path('M868 197v-29h26v29zm6-30v-10h8v10z','#dfc69c')+rect(871,173,19,3,'#3b5361')
a+=path('M0 235q204-31 385-9l123 30H0Zm894 21 143-27 83-3v30Z','#243d48')+line('M677 232q108-8 173-4m-131-5 42-2m108-5 49-1','#b5a99a',2)
banner('harbour',('#52667a','#cf9282','#e9c8a4'),a)

a=circle(973,66,36,'#ffdda3')+path('M0 175 157 117 258 145 388 104 479 133 632 83 706 121 813 65 938 135 1044 87 1120 122v134H0Z','#938c8b')
a+=path('m348 201 171-95 55 27L714 43l47 39 25-11 169 108 102-39 63 12v104H349Z','#5f727e')+path('m586 146 128-103 47 39 25-11 99 69-83-38-13-15-16 8-33-12-26-23-35 53 6-28-40 37z','#ead8bc')+path('m674 138 40-78-9 50 22-11-31 39zm46-77 47 44-31-12z','#b6bdba')
a+=path('M0 172q207-34 381 0l127 22 149-36 115 15 103-41 86 39 159-45v130H0Z','#576e6c')+pines(732,163,12,33,'#354e51',1.2)+path('M0 216q188-52 397-13l205 31q155-26 263-40 156-21 255-41v103H0Z','#334c50')+path('M555 256q95-26 164-30l150-26-58-5 97-14-50 13 56 6-155 36-70 20z','#d0b594')+pines(430,200,14,15,'#263c42',1.5)
banner('alpine',('#858d9d','#c7b4a4','#edd0a8'),a)

a=circle(909,57,27,'#f3deb0')+path('M0 173Q155 82 285 131t238 1q109-63 235-6t214-18q71-32 148-10v158H0Z','#565879')+path('M0 181q195-52 317-20l178 18 127-52 133 33 134-40 111 36 120-31v131H0Z','#394762')
a+=pines(613,140,12,40,'#2f4057',.83)+path('M0 239q160-57 386-32t320 15q162-13 414-48v82H0Z','#213447')
a+=rect(492,173,628,9,'#263542')+line('m494 173 626-2','#bb926e',2)
for x in range(500,1130,66):
    a+=path(f'M{x} 179h66v60h-6v-18q0-31-27-31t-27 31v22h-6Z','#273546')
for x in range(625,846,44):
    a+=rect(x,157,42,13,'#203140','rx="2"')+''.join(rect(x+4+i*8,160,5,4,'#f0cb8f') for i in range(4))
a+=path('m845 170 0-12h11v-7h14v4h16v-6h5v8l14 9 2 4Z','#213341')+line('M889 149q8-7-5-12t-29-7q-18-3-17-12','#b5a4a6',3,'opacity=".7"')+line('M551 246q170-24 287-16m-80 10 57-4','#7a808a',2)
banner('express',('#222d4c','#525578','#b38b96'),a,True)
