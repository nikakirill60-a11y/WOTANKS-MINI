"""Original dispatch cue: six-beat pulse, game Foley and 13 unretimed voice-02 performances."""
import hashlib,json,subprocess,wave
import numpy as np
import imageio_ffmpeg as ff
from edit import HERE,TAKES,END,START,SPAN,MODES
SR=48000
def pcm(path,ch=1):
    return np.frombuffer(subprocess.check_output([ff.get_ffmpeg_exe(),'-v','error','-i',str(path),'-ar',str(SR),'-ac',str(ch),'-f','f32le','pipe:1']),'<f4').reshape(-1,ch)
def mix(work):
    n=END*SR;music=np.zeros((n,2),'f4');action=np.zeros_like(music);voice=np.zeros(n,'f4');rng=np.random.default_rng(16)
    def time(d):return np.arange(round(SR*d),dtype='f4')/SR
    def env(t,a,r):return np.minimum(t/max(a,.001),1)*np.minimum((t[-1]-t)/max(r,.001),1)
    def put(arr,at,v,g=1.,pan=0.):
        pos=round(SR*at);length=min(len(v),len(arr)-pos)
        if length>0:arr[pos:pos+length]+=v[:length].reshape(length,-1)*(g*np.array([1-max(0,pan),1+min(0,pan)],'f4'))
    step=.46;bar=6*step;seq=[(45,52,57,60),(41,48,57,64),(48,55,60,67),(43,50,59,62)]
    for j,at in enumerate(np.arange(.08,END-.64,bar)):
        chord=seq[j%len(seq)];in_field=START['boss']<=at<START['golden'];last=at>=START['end'];
        for k,midi in enumerate(chord):
            t=time(bar+.39);p=2*np.pi*t*(440*2**((midi-69)/12));pad=(np.sin(p+.08*np.sin(3*t))+.21*np.sin(2.006*p)+.11*np.sin(3*p))*env(t,.55,.64)
            put(music,at,pad,.027 if in_field else .040,[-.45,-.18,.20,.51][k])
        # A brass-keyed chime answers the low pulse. The melody opens out after the mode chapter.
        for h,deg in ((0,2),(2,3),(4.5,1)) if not last else ((0,0),(1,2),(2,3)):
            t=time(1.45);p=2*np.pi*t*440*2**((chord[deg]+12-69)/12);v=(np.sin(p)*np.exp(-2.3*t)+.27*np.sin(p*2.001)*np.exp(-5*t)+.13*np.sin(p*3.96)*np.exp(-9*t))*env(t,.009,.18)
            put(music,at+h*step,v,.080 if h==0 else .057,.36*np.sin(j*.34+h))
        if not last:
            for h in ([0,2.5,4] if in_field else [0,3]):
                t=time(.34);v=np.sin(2*np.pi*(48*t+1.2*(1-np.exp(-28*t))))*np.exp(-12*t)*env(t,.006,.06);put(music,at+h*step,v,.126 if h==0 else .086)
            t=time(.17);brush=rng.normal(0,.22,len(t)).astype('f4')*np.exp(-29*t)*env(t,.01,.03);put(music,at+step,brush,.092,-.27);put(music,at+step*4.5,brush,.075,.37)
    fx={k:pcm(work/'foley'/(k+'.wav'),2) for k in ['field','engine','chain','bigshot','ready','service']}
    def bed(k,shot,level):
        d=SPAN[shot];t=time(d);src=fx[k];v=np.tile(src,(len(t)//len(src)+1,1))[:len(t)];put(action,START[shot],v*env(t,.26,.30)[:,None],level)
    for shot in MODES+['drive','salvo']:
        bed('field',shot,.09);bed('engine',shot,.16 if shot=='drive' else .105);bed('chain',shot,.13 if shot in ['drive','salvo'] else .066)
    for shot in ['shells-paid','kits','golden','national-hungary','national-uk','folio']:
        put(action,START[shot]+min(1,.24*SPAN[shot]),fx['service'],.25)
    for shot in MODES:put(action,START[shot]+.05,fx['ready'],.16)
    put(action,START['salvo']+36/63*SPAN['salvo'],fx['bigshot'],.43)
    manifest=json.loads((HERE/'voices.json').read_text());assert manifest['voice_id']=='voice-02'
    for i,(at,k) in enumerate(TAKES):
        path=HERE/'voice'/(k+'.mp3');assert hashlib.sha256(path.read_bytes()).hexdigest()==manifest['takes'][path.name]
        v=pcm(path).ravel();p=round(at*SR);assert p+len(v)<round(SR*(TAKES[i+1][0] if i+1<len(TAKES) else END)),k
        voice[p:p+len(v)]=v*min(2.6,.174/max(.001,np.sqrt(np.mean(v*v))))
        t=time(len(v)/SR+.52);duck=1-.66*env(t,.16,.30);left=p-round(.16*SR);music[left:left+len(t)]*=duck[:,None]
    action+=music;del music;action+=voice[:,None];del voice
    np.tanh(action*1.09,out=action);action*=.95/max(1,np.max(np.abs(action)));t=time(END);action*=env(t,.23,.95)[:,None]
    assert np.isfinite(action).all()
    with wave.open(str(work/'mix.wav'),'wb') as out:out.setparams((2,2,SR,0,'NONE','not compressed'));out.writeframes((action*32767).astype('<i2').tobytes())
