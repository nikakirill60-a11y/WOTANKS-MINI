"""Cut list, in seconds. Voice-02 is used at its native speed, including the new rotation chapter."""
from bisect import bisect_right
from pathlib import Path
import json
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
W,H,FPS,END=1280,720,24,211
TITLE='CITY TANKS 1.6 · Перед выездом'
ROUTES='B25-015 B25-020 B25-025 GB-010 GB-014 GB-019 GB-020 GB-026 GB-035 GB-036 GB-040 GB-049 GB-055'.split()
MODES='boss gravity uprising hybrid mad burn'.split()
# All previous ten recorded takes are retained; the three extra takes are cut in, not appended after the credits.
TAKES=[(.55,'01-depot'),(16.13,'02-stores'),(30.13,'11-rotation'),(46.15,'12-first-shift'),(64.17,'13-second-shift'),(85.12,'03-gold'),(99.40,'04-parcels'),(115.25,'05-profile'),(130.16,'06-routes'),(146.15,'07-lights'),(161.14,'08-mediums'),(177.10,'09-heavies'),(193.18,'10-finale')]
CUTS=[(0,'cover'),(3.1,'gate'),(6.2,'hangar'),(15.9,'shells'),(20.1,'shells-paid'),(22.4,'kits'),(29.85,'formats'),(38.6,'clock'),(46,'boss'),(52.68,'gravity'),(57.47,'uprising'),(64,'hybrid'),(70.15,'mad'),(76.06,'burn'),(84.85,'golden'),(91.1,'gold-depot'),(99.2,'national-hungary'),(103.85,'national-uk'),(115,'badge'),(120.7,'banner'),(124.3,'folio'),(129.9,ROUTES[0]),(137.28,ROUTES[1]),(141.30,ROUTES[2]),(145.9,ROUTES[3]),(150.3,'drive'),(154.1,ROUTES[4]),(160.9,ROUTES[5]),(166.58,ROUTES[6]),(169.52,ROUTES[7]),(176.9,ROUTES[8]),(181.16,ROUTES[9]),(186.68,ROUTES[10]),(189.68,'salvo'),(193.0,ROUTES[11]),(199.66,ROUTES[12]),(204.78,'end')]
START={k:t for t,k in CUTS}
SPAN={k:e-t for (t,k),(e,_) in zip(CUTS,CUTS[1:]+[(END,'')])}
CHAPTERS=[(START[k],name) for k,name in [('cover','Перед выездом'),('shells','Покупка боезапаса'),('formats','Выбор режима · ротация 72 часа'),*zip(MODES,['Большой босс','Гравитация','Возрождение','Гравирождение','Безумные игры','Выживание']),('golden','Золотой ящик'),('national-hungary','Столярный сундук'),('national-uk','Кофр картографа'),('badge','Профиль · значки и фоны'),(ROUTES[0],'Швеция и Япония'),(ROUTES[3],'Британские лёгкие'),(ROUTES[5],'Британские средние'),(ROUTES[8],'Британские тяжёлые'),(ROUTES[11],'Британские ПТ'),('end','Северное депо')]]
OFFSETS=[t for t,_ in CUTS]
def scene(t):
    s,k=CUTS[bisect_right(OFFSETS,t)-1];return k,(t-s)/SPAN[k]
def captions():
    cues=json.loads((HERE/'captions.json').read_text());return [(s+a,s+b,text) for s,id in TAKES for a,b,text in cues[id]]
