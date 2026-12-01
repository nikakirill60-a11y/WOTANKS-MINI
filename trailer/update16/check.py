"""Check the distributed MP4 (not just the stems or editor timeline). Optional rushes verify shot identity."""
import argparse,hashlib,json,re,subprocess
from pathlib import Path
import numpy as np
from PIL import Image
import imageio_ffmpeg as ff
from edit import ROOT,HERE,W,H,FPS,END,TITLE,TAKES,CUTS,CHAPTERS,SPAN,MODES,ROUTES,captions
F=ff.get_ffmpeg_exe();SR=24000
def out(*args):return subprocess.check_output([F,'-v','error','-nostdin',*map(str,args)])
def mono(p):return np.frombuffer(out('-i',p,'-map','0:a:0','-ac',1,'-ar',SR,'-f','f32le','pipe:1'),'<f4')
def ms(s):
    h,m,s,z=map(int,re.split('[:,]',s));return ((h*60+m)*60+s)*1000+z
def check(p,work=None):
    manifest=json.loads((HERE/'voices.json').read_text());cues=json.loads((HERE/'captions.json').read_text());h=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
    assert manifest['voice_id']=='voice-02' and manifest['language']=='ru' and h(HERE.parent/'voices/ru-narrator/reference.mp3')==manifest['reference_sha256'];assert set(cues)=={k for _,k in TAKES} and len(cues)==13
    listing=subprocess.run([F,'-hide_banner','-i',str(p)],capture_output=True,text=True).stderr
    for s in ('h264 (High)','1280x720','24 fps','Audio: aac','48000 Hz, stereo','Subtitle: mov_text','Реплики диктора'):assert s in listing,s
    meta=out('-i',p,'-f','ffmetadata','pipe:1').decode();assert 'title='+TITLE in meta
    chapters=re.findall(r'\[CHAPTER\]\nTIMEBASE=(\d+)/(\d+)\nSTART=(\d+)\nEND=(\d+)\ntitle=([^\n]+)',meta);assert len(chapters)==len(CHAPTERS)
    for (a,b,s,e,k),(start,name),(end,_) in zip(chapters,CHAPTERS,CHAPTERS[1:]+[(END,'')]):
        assert k==name and abs(int(s)*int(a)/int(b)-start)<.0011 and abs(int(e)*int(a)/int(b)-end)<.0011,k
    report=out('-progress','pipe:1','-xerror','-i',p,'-map','0:v:0','-map','0:a:0','-f','null','-').decode();assert f'frame={FPS*END}\n' in report and 'progress=end' in report
    subs=out('-i',p,'-map','0:s:0','-f','srt','pipe:1').decode().strip().split('\n\n');rows=captions();assert len(subs)==len(rows)
    for sub,(a,b,text) in zip(subs,rows):
        _,ts,*lines=sub.splitlines();start,end=map(ms,ts.split(' --> '));assert ' '.join(lines)==text and 0<len(lines)<=2 and abs(a*1000-start)<=1.1 and abs(b*1000-end)<=1.1,sub
    audio=mono(p);assert abs(len(audio)/SR-END)<.05;quality=[]
    for at,id in TAKES:
        stem=HERE/'voice'/(id+'.mp3');assert h(stem)==manifest['takes'][stem.name];v=mono(stem);start=round(at*SR)
        for a,b,_ in cues[id]:
            l,r=round(a*SR),round(b*SR);ref=v[l:r];mask=np.abs(ref)>.06;assert mask.sum()>.03*SR,(id,a)
            ref=ref[mask];dub=audio[start+l:start+r][mask];q=float((dub@ref)/(np.linalg.norm(ref)*np.linalg.norm(dub)));assert q>.86,(id,a,q);quality.append(q)
    if work:
        from visual import Film
        film=Film(work);assert len(ROUTES)==13 and len(MODES)==6
        for id in MODES:
            log=json.loads((work/'rush'/id/'slate.json').read_text());assert log['event']==id and log['units']==14 and log['metres']>.10 and log['jump']==(id in ('gravity','hybrid'))
    for t,k in CUTS:
        n=round((t+SPAN[k]*.47)*FPS);raw=out('-ss',f'{(n-.12)/FPS:.7f}','-i',p,'-map','0:v:0','-frames:v','1','-vf','scale=240:135','-pix_fmt','rgb24','-f','rawvideo','pipe:1');f=np.frombuffer(raw,np.uint8).reshape(135,240,3);assert f.std()>16,k
        if work:
            reference=np.asarray(film.frame(n).resize((240,135),Image.Resampling.BILINEAR)).astype('f4');err=np.abs(reference-f).mean();assert err<6.2,(k,err)
    print(f'{END} s · {FPS*END} decoded frames · {len(CHAPTERS)} chapters · {len(CUTS)} pictures · {len(rows)} checked RU captions')
    print(f'All {len(TAKES)} voice-02 takes in final AAC; minimum phrase correlation {min(quality):.4f}')
    print('MP4 SHA-256:',h(p))
if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('mp4',type=Path,nargs='?',default=ROOT/'CITY-TANKS-1.6-TRAILER.mp4');ap.add_argument('--work',type=Path);a=ap.parse_args();check(a.mp4,a.work)
