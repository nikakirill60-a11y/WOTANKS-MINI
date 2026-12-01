"""Render from an external work directory. Nothing is downloaded; no speech synthesis is required."""
import argparse,hashlib,json,math,shutil,subprocess,textwrap
from pathlib import Path
from PIL import Image,ImageDraw
import imageio_ffmpeg as ff
from edit import ROOT,HERE,W,H,FPS,END,TITLE,CUTS,CHAPTERS,SPAN,captions
from visual import Film
from sound import mix
F=ff.get_ffmpeg_exe()
def stamp(t):
    n=round(t*1000);s,n=divmod(n,1000);m,s=divmod(s,60);h,m=divmod(m,60);return f'{h:02}:{m:02}:{s:02},{n:03}'
def render(work,film):
    folder=work/'cut';folder.mkdir(exist_ok=True);parts=[]
    # Cache individual locked shots so changing an edit point does not invalidate the other scenes.
    shared=hashlib.sha256((HERE/'visual.py').read_bytes()+(work/'ledger.json').read_bytes()).hexdigest()[:10]
    for (start,k),(end,_) in zip(CUTS,CUTS[1:]+[(END,'')]):
        a=math.ceil(FPS*start-1e-8);b=math.ceil(FPS*end-1e-8);fn=folder/f'{k}-{a}-{b}-{shared}.mp4';parts.append(f"file 'cut/{fn.name}'\nduration {(b-a)/FPS:.9f}\n")
        if fn.is_file():continue
        tmp=fn.with_suffix('.tmp.mp4');cmd=[F,'-nostdin','-y','-v','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-profile:v','high','-level:v','3.1','-g','48','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-video_track_timescale','24000',str(tmp)]
        p=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for n in range(a,b):p.stdin.write(film.frame(n).tobytes())
            p.stdin.close();assert not p.wait(),k
        finally:
            if p.poll() is None:p.kill();p.wait()
        tmp.replace(fn);print(f'{start:6.2f}  {k:18} {b-a} frames',flush=True)
    (work/'cut.ffconcat').write_text('ffconcat version 1.0\n'+''.join(parts))
def master(work,output):
    mix(work);srt=work/'speech.srt';rows=captions();srt.write_text('\n'.join(f'{j}\n{stamp(a)} --> {stamp(b)}\n'+textwrap.fill(s,46,break_long_words=False,break_on_hyphens=False)+'\n' for j,(a,b,s) in enumerate(rows,1)))
    meta=work/'chapters.txt';meta.write_text(';FFMETADATA1\n'+''.join(f'[CHAPTER]\nTIMEBASE=1/1000\nSTART={round(1000*s)}\nEND={round(1000*e)}\ntitle={k}\n' for (s,k),(e,_) in zip(CHAPTERS,CHAPTERS[1:]+[(END,'')])))
    tmp=work/'master.mp4';subprocess.run([F,'-v','error','-nostdin','-y','-f','concat','-safe','0','-i',str(work/'cut.ffconcat'),'-i',str(work/'mix.wav'),'-i',str(srt),'-f','ffmetadata','-i',str(meta),'-map','0:v','-map','1:a','-map','2:s','-map_chapters','3','-map_metadata','3','-c:v','copy','-c:a','aac','-b:a','160k','-ar','48000','-c:s','mov_text','-metadata:s:a:0','language=rus','-metadata:s:s:0','language=rus','-metadata:s:s:0','handler_name=Реплики диктора','-disposition:s:0','0','-metadata','title='+TITLE,'-metadata','artist=CITY TANKS','-movflags','+faststart','-t',str(END),str(tmp)],check=True)
    output.parent.mkdir(parents=True,exist_ok=True);p=output.with_suffix('.partial.mp4');shutil.copyfile(tmp,p);p.replace(output);print(output,output.stat().st_size,flush=True)
def boards(work,film):
    im=Image.new('RGB',(4*329,(len(CUTS)+3)//4*204),(17,25,29));d=ImageDraw.Draw(im)
    for j,(s,k) in enumerate(CUTS):
        f=film.frame(round(FPS*(s+.45*SPAN[k])));f.save(work/('view-'+k+'.jpg'),quality=89);f.thumbnail((323,182));X=j%4*329;Y=j//4*204;im.paste(f,(X,Y));d.text((X+2,Y+183),f'{s:06.2f} | {k}',fill='white')
    im.save(work/'edit.jpg',quality=91)
if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('work',type=Path);ap.add_argument('--output',type=Path,default=ROOT/'CITY-TANKS-1.6-TRAILER.mp4');ap.add_argument('--boards',action='store_true');ap.add_argument('--picture-only',action='store_true');args=ap.parse_args();work=args.work.resolve();film=Film(work)
    if args.boards:boards(work,film)
    else:
        render(work,film)
        if not args.picture_only:master(work,args.output)
