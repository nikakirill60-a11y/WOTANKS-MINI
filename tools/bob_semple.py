"""Import the supplied Blender bob.obj as inert, quantized offline mesh data.
Usage: python3 -B tools/bob_semple.py /path/to/bob.obj
Only the given OBJ is read; no material paths or external assets are followed.
"""
from hashlib import sha256
import json
from pathlib import Path
import sys
from model_fit import encode

ROOT = Path(__file__).resolve().parents[1]
DIGEST = '90969f9fe0a0eb7439433c716870e5295865939a5a3f0d942a6f4a4e595e6af5'
# The OBJ names its 1,654 rigid pieces with UUIDs. These half-open object ranges
# refer to this exact export. Keep each running wheel's own faces, not a substitute.
WHEELS = [(start + offset, end + offset, (-side*x, y, -z, r, w))
          for side, offset in ((1, 0), (-1, 230))
          for start, end, x, y, z, r, w in ((31,55,870,444,1270,401,434),
                                              (55,79,810,553,-1100,226,266),
                                              (79,111,806,694,650,112,258),
                                              (111,143,806,694,57,112,258))]


def wheel_fit():
    rows, runs, first = [], [], 0
    for start, end, axle in WHEELS:
        count = (end-start)*12
        rows.append(axle)
        runs.append([[], [first,count]])  # body and wheels masks, in source triangle order
        first += count
    return [rows, {'2':True}, {'wheels':runs}]


def convert(path):
    data = path.read_bytes()
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError('Unexpected bob.obj revision; inspect its groups before importing.')
    vertices, objects = [], []
    for line in data.decode('utf-8').splitlines():
        fields = line.split()
        if not fields:
            continue
        if fields[0] == 'o':
            objects.append([])
        elif fields[0] == 'v':
            x, y, z = (round(float(n)*1000) for n in fields[1:4])
            vertices.append((-x,y,-z))  # source looks down -Z; rotate, do not mirror
        elif fields[0] == 'f':
            face = [int(s.split('/')[0])-1 for s in fields[1:]]
            if len(face) != 3 or not all(0 <= j < len(vertices) for j in face):
                raise ValueError('Invalid source triangle')
            objects[-1].append(face)
    assert len(objects) == 1654 and all(len(obj) == 12 for obj in objects)
    ring, joint = (0,2450,-719), (0,2688,-23)
    groups = {k:({},[]) for k in ('body','tracks','wheels','turret','gun')}
    for i, obj in enumerate(objects):
        kind = ('gun' if 1309 <= i < 1375 else 'turret' if 1110 <= i < 1309 else
                'wheels' if any(a <= i < b for a,b,_ in WHEELS) else
                'tracks' if 143 <= i < 230 or 373 <= i < 460 else 'body')
        origin = ring if kind == 'turret' else joint if kind == 'gun' else (0,0,0)
        points, faces = groups[kind]
        for face in obj:
            corners = [tuple(n-o for n,o in zip(vertices[j],origin)) for j in face]
            faces.append(tuple(points.setdefault(p,len(points)) for p in corners))
    mesh = [[kind,encode(points,'<hhh'),encode(faces,'<HHH')] for kind,(points,faces) in groups.items()]
    return dict(id='BOB_SEMPLE', source='bob.obj · Blender 5.1.2', triangles=sum(map(len,objects)),
                color='#747858', tracks='#423f35', pivot=[n/1000 for n in ring],
                gunPivot=[(j-r)/1000 for j,r in zip(joint,ring)], meshes=mesh)


if __name__ == '__main__':
    model = convert(Path(sys.argv[1]))
    (ROOT/'models/bob-semple.mesh.js').write_text('BattleModels.receive(' + json.dumps(model,separators=(',',':')) + ');\n')
