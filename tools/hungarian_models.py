"""Bake the four actual meshes from hungrian_tanks.zip, not web viewers or stand-ins.
python3 -B tools/hungarian_models.py /path/to/hungrian_tanks.zip
Build-time only: numpy==1.26.4, fast-simplification==0.1.12 (Tas detail reduction).
Then: python3 -B tools/wheel_layouts.py models/{44m-tas,40m-nimrod,39m-csaba,43m-zrinyi-ii}.mesh.js
      node tools/render_icons.cjs TAS44 NIMROD CSABA ZRINYI2
Coordinates below fit these particular artwork exports, not physical simulations.
The GLBs flattened all nodes to identity, losing the local transforms on Tas and Nimród.
"""
from collections import defaultdict
from hashlib import sha256
import json
import struct
from math import cos, sin, hypot
from pathlib import Path
import sys
from zipfile import ZipFile
import numpy as np
from model_fit import encode

ROOT = Path(__file__).resolve().parents[1]
FILES = {
    'TAS_44M_Hungarian_tank.glb': ('TAS44', '44m-tas', '9b62cde80fb8a48ba7b2f07b317554306857b7dd53a1fa896bf61b1a00bf9589'),
    '40M_Nimrod.glb': ('NIMROD', '40m-nimrod', '036250642c0bef6fdbae8ced2af2cf468254eb1948f97395cf077268c443e415'),
    'Csaba 39M.obj': ('CSABA', '39m-csaba', '5480fb4585c145e6011231fbec100baf60d1bb4ac542129740dcace31c7571ec'),
    'Zrínyi II.glb': ('ZRINYI2', '43m-zrinyi-ii', '280d2a9fc8cf562f51d0bfa59351c96f1207297e3919824e471af9ff749d5aee')
}

def glb(blob):
    magic, version, length, n, kind = struct.unpack_from('<4sIII4s',blob)
    assert (magic,version,length,kind)==(b'glTF',2,len(blob),b'JSON')
    g=json.loads(blob[20:20+n]); data=memoryview(blob)[28+n:]
    assert struct.unpack_from('<I4s',blob,20+n)==(len(data),b'BIN\0')
    assert len(g['buffers'])==1 and 'uri' not in g['buffers'][0]
    assert not any(set(node)&{'scale','rotation','translation','matrix','skin'} for node in g['nodes'])
    def acc(i,shape,components):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]
        assert a['type']==shape and a['componentType'] in components and 'sparse' not in a and v['buffer']==0
        dt=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]); k=3 if shape=='VEC3' else 1
        start=a.get('byteOffset',0); size=dt.itemsize*k
        assert v.get('byteStride',size)==size and start+size*a['count']<=v['byteLength']
        return np.frombuffer(data,dt,a['count']*k,v.get('byteOffset',0)+start).reshape(-1,k)
    parts=[]
    for m in g['meshes']:
        p,=m['primitives']; assert p.get('mode',4)==4
        xyz=acc(p['attributes']['POSITION'],'VEC3',(5126,)).astype(float)
        faces=acc(p['indices'],'SCALAR',(5125,5123)).reshape(-1,3)
        assert faces.max()<len(xyz) and np.isfinite(xyz).all()
        parts.append((m['name'],xyz,faces))
    return parts

def pieces(v,f,digits):
    # One rigid component even across UV/normal seams. Keep first-triangle order.
    _,inv=np.unique(v.round(digits),axis=0,return_inverse=True); fs=inv[f]; parent=list(range(inv.max()+1))
    def root(i):
        while i!=parent[i]: parent[i]=parent[parent[i]]; i=parent[i]
        return i
    for a,b,c in fs:
        r=root(a);parent[root(b)]=r;parent[root(c)]=r
    groups=defaultdict(list)
    for i,(a,b,c) in enumerate(fs): groups[root(a)].append(i)
    return [f[ids] for ids in groups.values()]

def compact(v,f):
    # Weld in the game's millimetre frame before decimating; omit zero-area corners.
    pts,ix=np.unique(np.rint(v[f]).astype(np.int32).reshape(-1,3),axis=0,return_inverse=True)
    tris=ix.reshape(-1,3);a,b,c=tris.T;tris=tris[(a!=b)&(b!=c)&(a!=c)]
    return pts,tris

def bounds(v):return (v.min(0)+v.max(0))/2, np.ptp(v,axis=0)

def bake_groups(parts,limit=None):
    v,f=zip(*parts); offsets=np.cumsum([0]+[len(p) for p in v[:-1]])
    pts,tris=compact(np.concatenate(v),np.concatenate([q+i for q,i in zip(f,offsets)]))
    if limit and len(tris)>limit:
        from fast_simplification import simplify
        p,t=simplify(pts.astype(float),tris.astype(np.int32),target_count=limit)
        pts,tris=compact(p,t)
    assert len(tris) and len(pts)<=65535 and np.max(np.abs(pts))<=32767
    return pts,tris

class Rig:
    def __init__(self,ring,joint,color):
        self.ring=np.rint(ring);self.joint=np.rint(joint);self.color=color
        self.parts=defaultdict(list);self.rollers=defaultdict(list)
    def put(self,kind,v,f,key=None):
        ids,ix=np.unique(f,return_inverse=True)
        (self.rollers[key] if kind=='wheels' else self.parts[kind]).append((v[ids],ix.reshape(-1,3)))
    def export(self,member,model,budgets):
        # All tracked axles are instanced by RoadWheels; Csaba keeps its four native tyres.
        runs=[];wheels=[]
        for parts in self.rollers.values():
            v,f=bake_groups(parts,budgets.get('wheel'));runs.append(len(f));wheels.append((v,f))
        self.parts['wheels']=wheels
        out=[];total=0
        for kind in ['body','tracks','wheels','turret','gun','trim']:
            if not self.parts[kind]:continue
            pts,f=bake_groups(self.parts[kind],budgets.get(kind))
            assert kind!='wheels' or len(f)==sum(runs)
            pts=pts.astype(int)-(self.ring.astype(int) if kind=='turret' else self.joint.astype(int) if kind=='gun' else 0)
            assert np.max(np.abs(pts))<32768
            out.append(['body' if kind=='trim' else kind,encode(pts,'<hhh'),encode(f,'<HHH')]+(['#414c3f'] if kind=='trim' else []));total+=len(f)
        return dict(id=model,source='hungrian_tanks.zip / '+member,color=self.color,tracks='#383c34',
                    pivot=(self.ring/1000).tolist(),gunPivot=((self.joint-self.ring)/1000).tolist(),
                    wheelSegments=runs,meshes=out,triangles=total,**({'rimRatio':.61} if model=='CSABA' else {}))

def csaba(blob):
    # OBJ already assembled. Its forward axis is X. Never follow its mtllib or material paths.
    v=[];obj={}
    for l in blob.decode('utf-8-sig').splitlines():
        a=l.split()
        if not a:continue
        if a[0]=='o':part=a[1];obj[part]=[]
        elif a[0]=='v':v.append(tuple(map(float,a[1:4])))
        elif a[0]=='f':
            face=[int(k.split('/')[0])-1 for k in a[1:]]
            assert len(face)==3 and min(face)>=0 and max(face)<len(v); obj[part].append(face)
    v=np.array(v);xf=lambda p:np.stack([-p[...,2],p[...,1]+.20,p[...,0]],axis=-1)*51
    gun=v[np.unique(obj['gun'])];tip=gun[gun[:,0]>gun[:,0].max()-.15];mid,_=bounds(tip)
    rig=Rig(xf(np.array([3.45,34.25,0.])),xf(np.array([11.7,mid[1],mid[2]])),'#737b50');v=xf(v)
    for name,f in obj.items():
        kind=('wheels' if name.startswith('wheel') else 'turret' if name in ('turret','doorbl','doorbr','hatch') else
              'gun' if name in ('gun','mgun1') else 'body')
        rig.put(kind,v,np.array(f),name)
    return rig

def nimrod(blob):
    ps=glb(blob); scale=47.5
    # Roof, chassis, belt and wheel nodes are each in a different local frame.
    # Re-seat the turret's low skirt and align the tilted source barrel with the game sight.
    base=np.array([0.,29.1,0.]);ring=np.array([0.,29.0,-1.5])*scale
    joint=ring+np.array([.28,13.4,7.2])*scale;rig=Rig(ring,joint,'#777d51')
    xyz=lambda p,t: (p+base+np.array(t))*scale
    for i,(name,v,f) in enumerate(ps):
        if i==22:rig.put('body',xyz(v,(-24.3,0,0)),f)
        elif i in (24,25):rig.put('tracks',xyz(v,(0,-8,0)),f)
        elif i==26:rig.put('body',xyz(v,(-8,-4,44)),f)
        elif i==3:rig.put('turret',v*scale+ring,f)
        elif i==9:rig.put('turret',(v+[17.04,15.2,-17.9])*scale+ring,f)
        elif i==23:
            a=.0506;x,y,z=v.T; level=np.stack([x-.008*z,y*cos(a)-z*sin(a),y*sin(a)+z*cos(a)],axis=1)
            rig.put('gun',level*scale+joint,f)
        else:
            left=[21,1,4,5,6,7,0,2,8,20]; right=[19,11,13,15,17,18,10,12,14,16]
            side=-1 if i in left else 1;w=(left if side<0 else right).index(i)
            z,y=[(-47.4,-12.6),(-33,-15),(-18,-15),(-3,-15),(12,-15),(27,-15),(44.4,-7.9),(-23,-8.3),(0,-7.9),(22.5,-6.3)][w]
            # The flattened export reuses one facing for most of the two banks.
            mid,_=bounds(v);v=v-mid
            if (w in (0,6) and np.median(ps[i][1][:,0])>mid[0]) != (side>0):v=v*np.array([-1,1,-1])
            rig.put('wheels',xyz(v,(side*19.25,y-8,z)),f,i)
    return rig

def zrinyi(blob):
    ps=glb(blob);xf=lambda p:p*np.array([-1,1,-1])*.0236+np.array([0,1646,0]);joint=xf(np.array([-5012,1056,-78500]))
    rig=Rig(joint,joint,'#727952');rig.put('body',xf(ps[0][1]),ps[0][2]);_,v,f=ps[1]
    centres=[(-105500,-31478,16300),(-89250,-50521,9810),(-70650,-58780,9810),(-48500,-58780,9810),(-26750,-58780,9810),
             (-4620,-58780,9810),(18050,-59000,9810),(40200,-59000,9810),(61800,-59000,9810),(84050,-59000,9810),(108550,-47762,16300)]
    world=xf(v)
    for i,q in enumerate(pieces(v,f,2)):
        pts=v[np.unique(q)]; (x,y,z),dim=bounds(pts); kind='body';key=None
        if i in (197,263,270,303,310,367):kind='gun'
        elif i==5:kind='trim'  # aerial is not an armour volume
        elif abs(x)>38000 and y<0:
            if dim[2]>210000 and dim[1]>45000:kind='tracks'
            else:
                for k,(cz,cy,r) in enumerate(centres):
                    if abs(x)<64400 and hypot(y-cy,z-cz)<r*.32 and max(dim[1:])<2.18*r and abs(dim[1]-dim[2])<.38*r:
                        kind='wheels';key=(x>0,k);break
        rig.put(kind,world,q,key)
    assert len(rig.rollers)==22
    return rig

def seal_turret_seat(d):
    """The exported hull has no roof between its side rails across the turret seat.
    z -380..1460 mm, x ±1220 mm, roof line y 2030 mm (the turret ring height).
    The turret skirt starts below this line, so the opening shows around a turning turret.
    Add one flat, upward-facing panel. Idempotent: skipped once a seal part is present."""
    from model_fit import append_part, triples
    sealed = any(m[0] == 'body' and len(triples(m[2], '<HHH')) == 2 for m in d['meshes'])
    if d['id'] != 'TAS44' or sealed:
        return d
    verts = [(-1220, 2030, -380), (-1220, 2030, 1460), (1220, 2030, 1460), (1220, 2030, -380)]
    append_part(d, 'body', verts, [(0, 1, 2), (0, 2, 3)])
    return d

def tas(blob):
    ps=glb(blob);ring=np.array([0,2030,818]);joint=ring+[0,420,1290];rig=Rig(ring,joint,'#748057')
    for _,v,f in ps[:4]:
        x,y,z=v.T;rig.put('body',np.stack([z-14.3,y+20.28,17.9-x],axis=1)*91,f)
    # The turret, barrel and wheel banks in this GLB each use different units and axes.
    _,v,f=ps[5];rig.put('turret',(v+[2.90,5.4,-1.2])*152+ring,f)
    _,v,f=ps[4];x,y,z=v.T
    rig.put('gun',np.stack([x-18.48,.26-z,y+6.35],axis=1)*16.4+joint,f)
    # Local X is down, local Y is across the vehicle and local Z is longitudinal.
    ax=[(-42.59,4.90,2.70),(-36.03,7.02,2.60),(-29.9,7.04,2.60),(-23.81,7.15,2.60),(-17.78,7.20,2.60),
        (-11.7,7.26,2.60),(-5.58,7.27,2.60),(.48,3.45,3.11)]
    for _,v,f in ps[6:]:
        x,y,z=v.T;world=np.stack([y+7.32,10.23-x,z+20.85],axis=1)*145
        for q in pieces(v,f,4):
            pts=v[np.unique(q)];(h,w,l),dim=bounds(pts)
            k=min(range(len(ax)),key=lambda i:hypot(l-ax[i][0],h-ax[i][1]));cz,cy,r=ax[k]
            wheel=max(dim[0],dim[2])<2.25*r and hypot(l-cz,h-cy)<r*.80
            rig.put('wheels' if wheel else 'body',world,q,(w>-7.32,k))
    assert len(rig.rollers)==16
    # A continuous belt is missing in the raw export. Use the same offline track
    # builder as the assault series but wrap it around THIS model's eight axle seats.
    from assault_running_gear import belt_around
    from model_fit import triples
    _,v,f=belt_around([((z+20.85)*145,(10.23-y)*145,r*145) for z,y,r in ax],1193,1627)
    rig.put('tracks',np.array(triples(v,'<hhh')),np.array(triples(f,'<HHH')));return rig

if __name__=='__main__':
    with ZipFile(sys.argv[1]) as z:
        for member,(model,slug,digest) in FILES.items():
            b=z.read(member);assert sha256(b).hexdigest()==digest, 'Changed source: '+member
            build={'CSABA':csaba,'NIMROD':nimrod,'ZRINYI2':zrinyi,'TAS44':tas}[model]
            d=build(b).export(member,model,{'body':7600,'wheel':220,'turret':1500,'gun':1500} if model=='TAS44' else {})
            if model=='TAS44': d=seal_turret_seat(d)
            (ROOT/'models'/(slug+'.mesh.js')).write_text('BattleModels.receive('+json.dumps(d,ensure_ascii=False,separators=(',',':'),allow_nan=False)+');\n',encoding='utf-8')
            print(model,d['triangles'],len(d['wheelSegments']),'wheel seats')
