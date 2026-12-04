"""Measured, model-specific corrections applied once on import, in the export's mm frame.
The depot, thumbnail studio, battle meshes, hit boxes and muzzle all consume the result.
"""
import base64
import struct


def triples(encoded, fmt):
    return list(struct.iter_unpack(fmt, base64.b64decode(encoded, validate=True)))


def encode(rows, fmt):
    return base64.b64encode(b''.join(struct.pack(fmt, *row) for row in rows)).decode('ascii')


def box_faces(lo, hi):
    """Closed box as (vertices, triangles) in mm. Every face is wound so its normal points away from the centre."""
    corners = [(x, y, z) for z in (lo[2], hi[2]) for y in (lo[1], hi[1]) for x in (lo[0], hi[0])]
    quads = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    centre = [(a + b) / 2 for a, b in zip(lo, hi)]
    tris = []
    for q in quads:
        a, b, c, d = q
        face = [sum(corners[i][k] for i in q) / 4 for k in range(3)]
        for t in ((a, b, c), (a, c, d)):
            p, r, s = (corners[i] for i in t)
            n = [(r[1]-p[1])*(s[2]-p[2])-(r[2]-p[2])*(s[1]-p[1]), (r[2]-p[2])*(s[0]-p[0])-(r[0]-p[0])*(s[2]-p[2]), (r[0]-p[0])*(s[1]-p[1])-(r[1]-p[1])*(s[0]-p[0])]
            if sum(n[k]*(face[k]-centre[k]) for k in range(3)) < 0:
                t = (t[0], t[2], t[1])
            tris.append(t)
    return corners, tris


def append_part(data, kind, corners, tris):
    """Add one closed part to the exported mesh list. It goes last, so existing omit/wheel indices stay valid."""
    data['meshes'].append([kind, encode(corners, '<hhh'), encode(tris, '<HHH')])
    data['triangles'] = data.get('triangles', 0) + len(tris)


def fit_toldi_gun(data):
    # In this export the gun vertices carry their own height above the old
    # hinge. Rebase to the barrel axis and close the small gap at rest.
    delta = (10, 1537, 0)
    gun = next(m for m in data['meshes'] if m[0] == 'gun')
    gun[1] = encode((tuple(v-o for v,o in zip(p,delta)) for p in triples(gun[1], '<hhh')), '<hhh')
    data['gunPivot'] = [v+d/1000 for v,d in zip(data['gunPivot'], delta)]
    data['gunPivot'][2] -= .035


def fit_turan(data):
    # Hull ring: centre (3, 1511, 444). The centroid of the turret's six lower
    # skirt corners is (1, 21, 149) in the old pivot frame. Move the local gun
    # joint with that skirt so it still meets the mantlet at every yaw/pitch.
    turret = next(m for m in data['meshes'] if m[0] == 'turret')
    seat = (1, 21, 149)
    turret[1] = encode((tuple(n-d for n, d in zip(p, seat))
                        for p in triples(turret[1], '<hhh')), '<hhh')
    data['pivot'] = [.003, 1.511, .444]
    data['gunPivot'] = [v-d/1000 for v, d in zip(data['gunPivot'], seat)]


def fit_t55(data):
    # The exported tyres were wide solid cylinders, evenly spaced even over the
    # sloped belt ends. Seat each assembly on its hull axle and leave a channel
    # between its two tyre faces for the track's raised central guide. Keep the
    # original hubs, track links, hull, ground contact and both gun joints.
    wheels = next(m for m in data['meshes'] if m[0] == 'wheels')
    positions, faces = triples(wheels[1], '<hhh'), triples(wheels[2], '<HHH')
    # old axle Z -> fitted Z, height and tyre radius (measured inside both belts).
    axles = {-2222: (-1838, 550, 370), -1027: (-748, 474, 397),
             168: (103, 476, 399), 1363: (953, 474, 399), 2558: (2094, 520, 388)}
    verts, paired = [], {}
    for i, (x, y, z) in enumerate(positions):
        cx = 1310 if x > 0 else -1318
        axle = min(axles, key=lambda a: abs(a-z))
        nz, ny, radius = axles[axle]
        yz = (round(ny + (y-560)*radius/440), round(nz + (z-axle)*radius/440))
        offset = x-cx
        if abs(offset) == 280:  # full-width tyre in the original export
            verts.append((cx + (-248 if offset < 0 else -45), *yz))
            paired[i] = (cx + (45 if offset < 0 else 248), *yz)
        elif abs(offset) == 320:  # small hub through the guide channel
            verts.append((cx + (-262 if offset < 0 else 262), *yz))
        else:
            raise ValueError('Unexpected T-55AM wheel profile')
    second = {old: len(verts)+i for i, old in enumerate(paired)}
    extra = [tuple(second[i] for i in face) for face in faces if face[0] in paired]
    wheels[1] = encode([*verts, *paired.values()], '<hhh')
    wheels[2] = encode(faces + extra, '<HHH')
    data['triangles'] += len(extra)


def face_forward(data):
    # These Blitz exports look down -Z. Rotate, don't mirror: triangle
    # winding and left/right details stay intact. Rebase the pitch joint onto
    # the bore so the barrel does not orbit an offset origin when elevated.
    for key in ('pivot', 'gunPivot'):
        x, y, z = data[key]
        data[key] = [-x, y, -z]
    for part in data['meshes']:
        pts = [(-x, y, -z) for x, y, z in triples(part[1], '<hhh')]
        if part[0] == 'gun':
            tip = max(z for x, y, z in pts)
            rim = [p for p in pts if p[2] >= tip-12]
            dx, dy = (round((min(c)+max(c))/2) for c in list(zip(*rim))[:2])
            pts = [(x-dx, y-dy, z) for x, y, z in pts]
            data['gunPivot'][0] += dx/1000
            data['gunPivot'][1] += dy/1000
        part[1] = encode(pts, '<hhh')


def lower_chassis_bounds(data):
    # Both G.W. Tigers carry a long, raised rear platform. It remains visible and
    # hittable, but its overhang isn't part of the chassis on the ground. Keep
    # all the belt vertices and the lower half-belt-height slice of the body.
    parts = {m[0]:m for m in data['meshes']}
    tracks = triples(parts['tracks'][1], '<hhh')
    mid = (min(y for _,y,_ in tracks) + max(y for _,y,_ in tracks))/2
    points = tracks + [p for p in triples(parts['body'][1], '<hhh') if p[1] <= mid]
    x, _, z = zip(*points)
    data['contactXZ'] = [v/1000 for v in (min(x), min(z), max(x), max(z))]


def fit_m24(data):
    # The Blitz viewer stores assembled chassis-space vertices, down -Z. Its
    # generic pivots would put the turret off the ring and swing the barrel in
    # an orbit. Rebase around the lower turret ring and measured breech axis;
    # join the rear face of the gun to the mantlet. Rotate, never mirror faces.
    ring = (0,1232,-510)
    joint = (0,1566,340)
    for part in data['meshes']:
        pts = [(-x,y,-z) for x,y,z in triples(part[1], '<hhh')]
        origin = ring if part[0]=='turret' else (0,1566,538) if part[0]=='gun' else (0,0,0)
        part[1] = encode((tuple(c-d for c,d in zip(p,origin)) for p in pts), '<hhh')
    data['pivot'] = [a/1000 for a in ring]
    data['gunPivot'] = [(a-b)/1000 for a,b in zip(joint,ring)]


def prepare(data, slug):
    import national_models
    import polish_models
    if data['source'].startswith(polish_models.ARCHIVE+' / '):
        return polish_models.prepare(data)
    if data['source'].startswith(national_models.ARCHIVE+' / '):
        return national_models.prepare(data)
    if data['id'].startswith('GBS-'):
        return 'british-special-' + data['id'][4:]  # already +Z, keep the authored pivots
    if data['id'] == 'TOLDI1':
        fit_toldi_gun(data)
    if data['id'] == 'AMX13M24':
        fit_m24(data)
    if data['id'] in ('BC15555','BC15558'):
        slug = slug.replace('â','a')  # consistent ASCII package paths
    if slug in ('gw-tiger-p', 'gw-tiger'):
        lower_chassis_bounds(data)
    if slug == 'grille' and data['id'] == 'GRILLE':
        data['id'] = 'GRILLE-SPG'  # GRILLE in older saves is the tier-X Grille 15 TD.
    if slug in ('stug-iii-ausf-b','stuig-33-b','brummbaer','sturmpanzer-ii','sturmtiger-p','baer'):
        from assault_running_gear import fit_export
        fit_export(data, slug)
    if data['id'] in ('T18', 'T82', 'T70-GMC'):
        face_forward(data)
    if data['id'] == 'TURAN1':
        fit_turan(data)
    elif data['id'] == 'T55AM1':
        fit_t55(data)
    elif data['id'] == 'T70-GMC':
        # This export is built from the Blitz Hellcat, not a distinct T70 model.
        # Keep its V loadout separate from the M18 Hellcat PC export at VI.
        data['id'], slug = 'HELLCAT-V', 'hellcat-v'
    return slug
