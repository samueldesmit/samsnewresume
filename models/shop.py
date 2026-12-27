"""Builds the shop on the home page and exports it to models/shop.raw.glb.

Run: /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python models/shop.py
Then: npx @gltf-transform/cli meshopt --quantize-position 16 models/shop.raw.glb public/media/shop.glb
Street side is -Y, the shop interior runs from y=0 to y=9. Sizes in metres.
Objects named door, letter_*, bell, item_* and lamp_* stay separate so the site can move them.
"""
import math, os, random
import bpy, bmesh
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'shop.raw.glb')
random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

MATS = {}
for name, grey in dict(white=.92, light=.7, mid=.42, dark=.14, spot=.5, glow=1, glass=.8, brick=.42, wet=.3, bricklight=.7, brickdark=.14).items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (grey, grey, grey, 1)
    MATS[name] = m


def add(name, mesh, mat, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0, smooth=False, segs=2):
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    mesh.materials.clear()
    mesh.materials.append(MATS[mat])
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method = bevel, segs, 'ANGLE'
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    return o


def box(name, size, loc, mat, bevel=.012, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bm.to_mesh(me); bm.free()
    return add(name, me, mat, loc, rot, bevel)


def lathe(name, pts, loc, mat, segs=28, rot=(0, 0, 0), flat=False):
    """Turns a (radius, height) profile around the z axis."""
    verts, faces = [], []
    for r, z in pts:
        for i in range(segs):
            a = 2 * math.pi * i / segs
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(pts) - 1):
        for i in range(segs):
            k = (i + 1) % segs
            faces.append((j * segs + i, j * segs + k, (j + 1) * segs + k, (j + 1) * segs + i))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces); me.update()
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    return add(name, me, mat, loc, rot, 0, not flat)


def tube(name, pts, r, mat, loc=(0, 0, 0), rot=(0, 0, 0), cyclic=False, res=5):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = '3D', r, 2, True
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    sp.use_cyclic_u = cyclic
    o = bpy.data.objects.new(name, cu)
    me = bpy.data.meshes.new_from_object(o)
    bpy.data.objects.remove(o)
    return add(name, me, mat, loc, rot, 0, True)


def ring(name, R, r, loc, mat, rot=(0, 0, 0), n=40, arc=1.0):
    pts = [(R * math.cos(2 * math.pi * arc * i / n), R * math.sin(2 * math.pi * arc * i / n), 0) for i in range(n if arc == 1 else n + 1)]
    return tube(name, pts, r, mat, loc, rot, cyclic=arc == 1)


def poly(name, pts, depth, y, mat, bevel=.01):
    """A flat outline in the x/z plane, given thickness along +y."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, z)) for x, z in pts])
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [g for g in ex['geom'] if isinstance(g, bmesh.types.BMVert)]:
        v.co.y += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    return add(name, me, mat, bevel=bevel)


def join(name, objs):
    """Bakes modifiers and joins everything that never moves into one object."""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    for o in objs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        o.data = me
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name


# ── Facade ──
W = 4.6                       # half width of the house
S = []
S.append(box('plinth_l', (3.2, .34, .55), (-2.98, .1, .275), 'dark'))
S.append(box('plinth_r', (3.2, .34, .55), (2.98, .1, .275), 'dark'))
for x in (-4.42, 4.42):
    S.append(box('pier', (.36, .3, 3.4), (x, .1, 1.7), 'brick'))
for x in (-.86, .86):
    S.append(box('post', (.16, .3, 3.4), (x, .08, 1.7), 'dark'))
S.append(box('lintel', (9.2, .34, .5), (0, .1, 3.32), 'dark'))
# window frames and panes
for s in (-1, 1):
    S.append(box('sill', (3.4, .5, .08), (s * 2.6, -.02, .58), 'white'))
    for x in (1.0, 2.6, 4.2):
        S.append(box('mullion', (.07, .1, 2.5), (s * x, .06, 1.85), 'white', .008))
    S.append(box('rail', (3.3, .1, .07), (s * 2.6, .06, 2.45), 'white', .008))
    S.append(box('rail', (3.3, .1, .07), (s * 2.6, .06, 3.05), 'white', .008))
S.append(box('fan', (1.6, .1, .07), (0, .06, 2.62), 'white', .008))
# sign board with moulding
S.append(box('board', (9.0, .22, 1.42), (0, -.06, 4.28), 'spot', .02))
S.append(box('mould_b', (9.2, .34, .1), (0, -.08, 3.54), 'white', .02))
S.append(box('mould_t', (9.3, .5, .14), (0, -.12, 5.05), 'white', .03))
S.append(box('mould_t2', (9.2, .36, .08), (0, -.08, 4.95), 'white', .02))
# stepped gable
steps, x, z = [(-W, 5.1)], W, 7.5
left = [(-W, 7.5)]
for i in range(5):
    x -= .68; left += [(-x, z)]; z += .72; left += [(-x, z)]
outline = [(-W, 5.1)] + left + [(-a, b) for a, b in reversed(left)] + [(W, 5.1)]
S.append(poly('gable', outline, .3, -.04, 'brick', .015))
x, z = W, 7.5
for i in range(5):
    w = .68
    for s in (-1, 1):
        S.append(box('cap', (w + .14, .46, .1), (s * (x - w / 2), .1, z + .05), 'white', .015))
    x -= .68; z += .72
S.append(box('cap', (2 * x + .16, .46, .12), (0, .1, z + .05), 'white', .015))
# upstairs windows
def window(x, z, w, h):
    S.append(box('uw', (w, .06, h), (x, -.05, z), 'dark', .005))
    for dx in (-w / 2, 0, w / 2):
        S.append(box('uwf', (.07, .1, h + .07), (x + dx, -.08, z), 'white', .008))
    for dz in (-h / 2, h * .18, h / 2):
        S.append(box('uwf', (w + .07, .1, .07), (x, -.08, z + dz), 'white', .008))
    S.append(box('uws', (w + .35, .26, .09), (x, -.12, z - h / 2 - .08), 'white', .015))
    S.append(box('uwl', (w + .3, .14, .22), (x, -.08, z + h / 2 + .16), 'light', .015))
for x in (-2.75, 0, 2.75):
    window(x, 6.35, 1.25, 1.55)
window(0, 8.85, 1.05, 1.25)

# awning: one strip per stripe, scalloped edge
n, span = 18, 8.9
for i in range(n):
    x0, x1 = -span / 2 + span * i / n, -span / 2 + span * (i + 1) / n
    vs, fs, k = [], [], 8
    for j in range(k + 1):
        t = j / k
        y, z = -.2 - 1.45 * t, 3.5 - .62 * t - .1 * math.sin(math.pi * t)
        vs += [(x0, y, z), (x1, y, z)]
    for j in range(k):
        fs.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2))
    base, m = len(vs), 8
    for j in range(m + 1):
        a = math.pi * j / m
        vs += [((x0 + x1) / 2 - (x1 - x0) / 2 * math.cos(a), -1.66, 2.86 - .14 - .1 * math.sin(a))]
    fs.append(tuple([2 * k, *range(base, base + m + 1), 2 * k + 1]))
    me = bpy.data.meshes.new('awn'); me.from_pydata(vs, [], fs); me.update()
    o = add('awn', me, 'white' if i % 2 else 'spot')
    so = o.modifiers.new('s', 'SOLIDIFY'); so.thickness = .02
    S.append(o)
S.append(tube('awnbar', [(-span / 2, -1.64, 2.87), (span / 2, -1.64, 2.87)], .025, 'dark'))
for x in (-4.3, 4.3):
    S.append(tube('arm', [(x, -1.6, 2.86), (x, -.05, 2.5)], .02, 'dark'))

# neighbours
def neighbour(cx, w, h, mat, kind):
    a, b = cx - w / 2, cx + w / 2
    if kind == 'bell':
        pts = [(a, 0), (a, h)]
        for i in range(13):
            t = i / 12
            pts.append((a + (w / 2 - .75) * (t ** .55), h + 2.3 * t ** 1.8))
        r = [(cx + math.cos(math.pi * (1 - i / 10)) * .75, h + 2.3 + math.sin(math.pi * i / 10) * .5) for i in range(1, 10)]
        pts += r
        pts += [(2 * cx - p[0], p[1]) for p in reversed(pts[2:15])]
        pts += [(b, h), (b, 0)]
        S.append(poly('nb', pts, .3, .12, mat, 0))
    else:
        S.append(poly('nb', [(a, 0), (a, h), (b, h), (b, 0)], .3, .12, mat, 0))
        S.append(box('nbc', (w + .2, .6, .3), (cx, .05, h + .1), 'white', .03))
    for r in range(3):
        for k in range(3):
            z, x = 1.5 + r * 2.35, a + w * (k + .5) / 3
            if r == 0 and k == 1:
                S.append(box('nd', (1.05, .08, 2.5), (x, .08, 1.25), 'dark'))
                S.append(box('ndf', (1.25, .06, 2.7), (x, .1, 1.35), 'white'))
                continue
            S.append(box('nw', (.95, .06, 1.6), (x, .09, z), 'dark', 0))
            for d in (-.475, 0, .475):
                S.append(box('nwf', (.06, .08, 1.66), (x + d, .06, z), 'white', 0))
            for d in (-.8, .25, .8):
                S.append(box('nwf', (1.01, .08, .06), (x, .06, z + d), 'white', 0))
neighbour(-7.5, 5.6, 7.6, 'bricklight', 'bell')
neighbour(7.3, 5.2, 8.6, 'brickdark', 'flat')
neighbour(-13.2, 5.6, 8.9, 'brickdark', 'flat')
neighbour(12.8, 5.6, 7.2, 'bricklight', 'bell')

# ── Street ──
S.append(box('road', (44, 14, .1), (0, -10.4, -.17), 'wet', 0))
S.append(box('walk', (44, 3.5, .1), (0, -1.65, -.05), 'white', 0))
S.append(box('kerb', (44, .2, .16), (0, -3.42, -.06), 'mid', .02))
S.append(box('step', (1.9, .5, .1), (0, -.28, .05), 'mid', .02))
post = [(0, 0), (.13, 0), (.13, .12), (.095, .16), (.085, .72), (.11, .75), (.11, .8), (.08, .83), (.07, .98), (.045, 1.03), (0, 1.05)]
for x in (-6.6, -4.9, 4.9, 6.6, 8.3, -8.3):
    S.append(lathe('bollard', post, (x, -3.1, 0), 'dark', 16))
# street lamp
S.append(lathe('lampfoot', [(0, 0), (.2, 0), (.2, .1), (.12, .2), (.1, .9), (.06, 1), (.05, 4.2), (.09, 4.25), (.05, 4.3), (0, 4.3)], (5.75, -3, 0), 'dark', 14))
S.append(lathe('lamphead', [(.08, 0), (.2, .55), (.2, .58)], (5.75, -3, 4.3), 'glow', 6, flat=True))
S.append(lathe('lamphat', [(.27, 0), (.1, .22), (.04, .3), (0, .4)], (5.75, -3, 4.88), 'dark', 6, flat=True))
# bicycle against the window
def bike(ox, oy):
    B = []
    R = .345
    a, b = (0, 0, R), (1.08, 0, R)
    for c in (a, b):
        B.append(ring('tyre', R, .022, c, 'dark', (math.pi / 2, 0, 0)))
        B.append(lathe('hub', [(0, -.05), (.03, -.05), (.03, .05), (0, .05)], c, 'dark', 10, (math.pi / 2, 0, 0)))
        for i in range(10):
            t = math.pi * i / 10
            B.append(tube('spoke', [(c[0] - R * math.cos(t), 0, R - R * math.sin(t)), (c[0] + R * math.cos(t), 0, R + R * math.sin(t))], .003, 'mid'))
    seat, bb, head, hb = (.33, 0, .82), (.47, 0, .3), (.9, 0, .8), (.96, 0, .62)
    for p in ([a, bb], [a, (.36, 0, .74)], [bb, seat], [bb, hb], [(.42, 0, .5), head], [b, (.99, 0, .52), (.87, 0, .95)]):
        B.append(tube('frame', p, .018, 'spot'))
    B.append(tube('stem', [(.87, 0, .95), (.86, 0, 1.03), (.74, -.24, 1.05), (.6, -.27, 1.04)], .013, 'dark'))
    B.append(tube('stem', [(.86, 0, 1.03), (.74, .24, 1.05), (.6, .27, 1.04)], .013, 'dark'))
    B.append(box('saddle', (.27, .16, .06), (.3, 0, .87), 'dark', .028))
    B.append(tube('rack', [(-.2, -.07, .72), (.3, -.07, .72)], .01, 'dark'))
    B.append(tube('rack', [(-.2, .07, .72), (.3, .07, .72)], .01, 'dark'))
    B.append(tube('crank', [(.47, -.07, .3), (.56, -.07, .17)], .012, 'dark'))
    B.append(ring('chain', .09, .01, (.47, -.04, .3), 'dark', (math.pi / 2, 0, 0), 20))
    for z in (0, .09, .18):
        for d in (-.18, .18):
            B.append(box('crate', (.44, .016, .07), (1.14, d, .84 + z), 'light', 0))
        for d in (-.22, .22):
            B.append(box('crate', (.016, .36, .07), (1.14 + d, 0, .84 + z), 'light', 0))
    B.append(box('crateb', (.44, .36, .016), (1.14, 0, .81), 'light', 0))
    join('bike', B)
    B[0].location += Vector((ox, oy, 0))
    B[0].rotation_euler = (math.radians(-7), 0, 0)
    return B[0]
bike(-3.75, -.62)
# planters
for x in (1.35, 4.0):
    S.append(lathe('pot', [(0, 0), (.19, 0), (.26, .42), (.28, .42), (.28, .48), (.23, .48), (.22, .4), (0, .4)], (x, -.62, 0), 'spot', 20))
    for i in range(46):
        a, t = random.random() * 6.28, random.random()
        h = .25 + .5 * random.random()
        d = .1 + .3 * t
        S.append(tube('leaf', [(x, -.62, .4), (x + d * .4 * math.cos(a), -.62 + d * .4 * math.sin(a), .4 + h * .8), (x + d * math.cos(a), -.62 + d * math.sin(a), .4 + h)], .018, 'dark'))

# ── Interior ──
S.append(box('floor', (9, 9.6, .1), (0, 4.9, -.05), 'light', 0))
for i in range(9):
    for j in range(10):
        if (i + j) % 2:
            S.append(box('tile', (.98, .98, .012), (-4 + i, .75 + j * .98, .006), 'mid', 0))
S.append(box('ceil', (9, 9.6, .1), (0, 4.9, 3.5), 'white', 0))
S.append(box('wall_l', (.1, 9.6, 3.6), (-4.5, 4.9, 1.75), 'white', 0))
S.append(box('wall_r', (.1, 9.6, 3.6), (4.5, 4.9, 1.75), 'white', 0))
S.append(box('wall_b', (9, .1, 3.6), (0, 9.6, 1.75), 'spot', 0))
for y in (2.4, 4.9, 7.4):
    S.append(box('joist', (9, .16, .2), (0, y, 3.36), 'mid', .01))

def shelving(side, y0, y1, levels):
    x = side * 4.22
    n = 3
    for i in range(n + 1):
        S.append(box('upright', (.5, .07, 3.0), (x, y0 + (y1 - y0) * i / n, 1.5), 'dark', .008))
    for z in levels:
        S.append(box('shelf', (.5, y1 - y0, .05), (x, (y0 + y1) / 2, z), 'light', .008))
    S.append(box('back', (.03, y1 - y0, 3.0), (side * 4.44, (y0 + y1) / 2, 1.5), 'mid', 0))
LEVELS = (.35, 1.0, 1.65, 2.3)
shelving(-1, 1.1, 6.6, LEVELS)
shelving(1, 1.1, 6.6, LEVELS)

count = [0]
def item(o):
    """Something the visitor can touch: stays a separate object."""
    o.name = f'item_{count[0]:02d}'
    count[0] += 1
    return o

VASE = [(0, 0), (.07, 0), (.075, .02), (.05, .05), (.12, .17), (.135, .25), (.1, .34), (.045, .38), (.04, .42), (.065, .45), (.05, .45), (.03, .42), (0, .4)]
VASE2 = [(0, 0), (.1, 0), (.14, .08), (.15, .18), (.12, .3), (.07, .35), (.075, .38), (.06, .38), (0, .33)]
BOTTLE = [(0, 0), (.055, 0), (.06, .01), (.06, .24), (.045, .29), (.02, .32), (.02, .36), (.03, .36), (.03, .43), (0, .43)]
JAR = [(0, 0), (.09, 0), (.095, .01), (.095, .1), (.085, .12), (.1, .12), (.1, .17), (0, .175)]
CUP = [(0, 0), (.05, 0), (.075, .05), (.085, .13), (.078, .13), (.065, .05), (0, .02)]
BOWL = [(0, 0), (.06, 0), (.065, .02), (.13, .07), (.16, .14), (.15, .14), (.12, .07), (0, .03)]
CANDLE = [(0, 0), (.09, 0), (.09, .02), (.03, .03), (.025, .1), (.035, .12), (.03, .12), (.028, .36), (.01, .37), (0, .4)]

def fill(side, y, z):
    x, m = side * 4.2, random.choice(['white', 'spot', 'dark', 'white', 'mid'])
    kind = random.choice(['vase', 'vase2', 'bottles', 'boxes', 'jars', 'cups', 'bowl', 'candle', 'books', 'bag', 'bars', 'parcel'])
    if kind == 'vase':
        item(lathe('i', [(r * 1.15, h * 1.15) for r, h in VASE], (x, y, z), m))
    elif kind == 'vase2':
        item(lathe('i', VASE2, (x, y, z), m))
    elif kind == 'candle':
        item(lathe('i', CANDLE, (x, y, z), m))
    elif kind == 'bowl':
        o = [lathe('i', BOWL, (x, y, z + k * .045), m) for k in range(4)]
        join('i', o); item(o[0])
    elif kind == 'bottles':
        o = [lathe('i', [(r, h * s) for r, h in BOTTLE], (x + dx, y + d, z), mm, 18) for d, s, dx, mm in ((-.15, 1, 0, m), (0, .78, -side * .06, 'white'), (.15, .9, 0, m))]
        join('i', o); item(o[0])
    elif kind == 'jars':
        o = [lathe('i', JAR, (x, y + d, z + h), mm, 20) for d, h, mm in ((-.11, 0, m), (.11, 0, 'white'), (0, .176, m))]
        join('i', o); item(o[0])
    elif kind == 'cups':
        o = [lathe('i', CUP, (x, y + d, z), m, 20) for d in (-.19, 0, .19)]
        o += [ring('i', .035, .009, (x, y + d + .085, z + .075), m, (0, math.pi / 2, 0), 16) for d in (-.19, 0, .19)]
        join('i', o); item(o[0])
    elif kind == 'boxes':
        o = [box('i', (.26, .34, .16), (x, y, z + .08), m), box('i', (.27, .35, .05), (x, y, z + .15), 'white'), box('i', (.2, .24, .13), (x, y + .02, z + .24), 'spot', rot=(0, 0, .2))]
        join('i', o); item(o[0])
    elif kind == 'books':
        o, d = [], -.2
        while d < .18:
            t, h = random.uniform(.025, .055), random.uniform(.25, .36)
            o.append(box('i', (.2, t, h), (x, y + d, z + h / 2), random.choice(['white', 'spot', 'dark', 'mid']), .004)); d += t + .003
        join('i', o); item(o[0])
    elif kind == 'bag':
        o = [box('i', (.13, .34, .26), (x, y, z + .13), m, .05), ring('i', .1, .012, (x, y, z + .25), m, (0, math.pi / 2, 0), 18)]
        o += [box('i', (.02, .06, .04), (x - side * .075, y, z + .2), 'white', .008)]
        join('i', o); item(o[0])
    elif kind == 'bars':
        o = [box('i', (.018, .1, .23), (x, y + d, z + .115), mm, .003, (0, side * .12, 0)) for d, mm in ((-.17, 'spot'), (-.055, 'white'), (.06, 'dark'), (.175, 'spot'))]
        join('i', o); item(o[0])
    else:
        o = [box('i', (.28, .36, .28), (x, y, z + .14), 'light', .01), box('i', (.285, .05, .285), (x, y, z + .14), 'white', 0)]
        join('i', o); item(o[0])

for side in (-1, 1):
    for z in LEVELS:
        y = 1.42
        while y < 6.4:
            if min(abs(y - (1.1 + 5.5 * i / 3)) for i in range(4)) > .24:
                fill(side, y, z + .026)
                y += .58
            else:
                y += .1

# window displays
for s in (-1, 1):
    S.append(box('stage', (3.1, .8, .12), (s * 2.6, .62, .52), 'white', .02))
for x, h in ((-3.7, .5), (-2.95, .9), (-2.15, .35), (-1.4, .7), (1.45, .55), (2.2, .95), (3.0, .4), (3.75, .75)):
    S.append(box('plint', (.5, .5, h), (x, .65, .58 + h / 2), 'white' if h < .6 else 'spot', .015))
z = .58
item(lathe('i', [(r * 1.7, h * 1.7) for r, h in VASE], (-3.7, .65, z + .5), 'white', 36))
item(lathe('i', [(r * 1.5, h * 1.5) for r, h in BOTTLE], (-2.95, .65, z + .9), 'dark', 28))
o = [box('i', (.42, .16, .32), (-2.15, .65, z + .35 + .16), 'dark', .06), ring('i', .13, .014, (-2.15, .65, z + .35 + .3), 'dark', (math.pi / 2, 0, 0), 20)]
join('i', o); item(o[0])
item(lathe('i', [(r * 1.8, h * 1.8) for r, h in VASE2], (-1.4, .65, z + .7), 'white', 36))
o = [box('i', (.42, .42, .34), (1.45, .65, z + .55 + .17), 'white', .01), box('i', (.05, .43, .35), (1.45, .65, z + .55 + .17), 'spot', 0), box('i', (.43, .05, .35), (1.45, .65, z + .55 + .17), 'spot', 0)]
join('i', o); item(o[0])
item(lathe('i', [(r * 1.5, h * 1.5) for r, h in CANDLE], (2.2, .65, z + .95), 'dark', 28))
# a chair in the window
c = [box('i', (.42, .4, .04), (3.0, .65, z + .4 + .44), 'spot', .01), box('i', (.42, .03, .16), (3.0, .85, z + .4 + .85), 'spot', .01)]
for dx in (-.18, .18):
    c += [box('i', (.035, .035, .44), (3.0 + dx, .47, z + .4 + .22), 'spot', .005), box('i', (.035, .035, .94), (3.0 + dx, .84, z + .4 + .47), 'spot', .005)]
join('i', c); item(c[0])
item(lathe('i', [(r * 1.9, h * 1.9) for r, h in BOWL], (3.75, .65, z + .75), 'white', 32))

# counter
S.append(box('counter', (4.4, .8, 1.0), (0, 7.3, .5), 'dark', .02))
for i in range(9):
    S.append(box('slat', (.4, .03, .84), (-1.96 + i * .49, 6.885, .48), 'spot', .01))
S.append(box('top', (4.6, .95, .07), (0, 7.3, 1.03), 'white', .02))
# register
R = [box('reg', (.62, .52, .2), (-1.1, 7.35, 1.17), 'mid', .02), box('reg', (.6, .03, .13), (-1.1, 7.08, 1.17), 'light', .006),
     box('reg', (.58, .3, .28), (-1.1, 7.43, 1.4), 'spot', .05), box('reg', (.4, .1, .2), (-1.1, 7.5, 1.64), 'dark', .02), box('reg', (.34, .02, .13), (-1.1, 7.44, 1.64), 'glow', 0)]
for i in range(5):
    for j in range(3):
        R.append(lathe('key', [(0, 0), (.03, 0), (.03, .03), (.02, .04), (0, .04)], (-1.3 + i * .1, 7.24 + j * .07, 1.28 + j * .045), 'white', 12, (.5, 0, 0)))
S += R
# parcels and paper roll
for loc, size, r in (((1.55, 7.35, 1.2), (.5, .4, .28), .1), ((1.5, 7.38, 1.43), (.36, .32, .18), -.2), ((1.52, 7.36, 1.57), (.24, .22, .1), .3)):
    S.append(box('parcel', size, loc, 'light', .01, (0, 0, r)))
    S.append(box('tape', (size[0] * 1.01, .05, size[2] * 1.01), loc, 'spot', 0, (0, 0, r)))
    S.append(box('tape', (.05, size[1] * 1.01, size[2] * 1.01), loc, 'spot', 0, (0, 0, r)))
S.append(lathe('roll', [(0, 0), (.09, 0), (.09, .7), (0, .7)], (.55, 7.55, 1.16), 'white', 24, (0, math.pi / 2, 0)))
# bell: base stays, dome is the object you press
dome = [(.138 * math.cos(math.pi / 2 * i / 16) ** .8, .048 + .1 * math.sin(math.pi / 2 * i / 16)) for i in range(16)] + [(0, .148)]
bell = [lathe('b', [(.132, .044)] + dome, (0, 0, 0), 'white', 72),
        lathe('b', [(0, 0), (.15, 0), (.154, .004), (.156, .012), (.154, .022), (.148, .028), (.02, .03), (.015, .05), (0, .05)], (0, 0, 0), 'dark', 72),
        lathe('b', [(.012, .145), (.012, .165), (.024, .168), (.026, .178), (.018, .186), (0, .188)], (0, 0, 0), 'dark', 24)]
join('bell', bell); bell[0].location = (0, 7.02, 1.066)
# back wall: clock, picture frame and shelf
for dx, dz, w, h in ((0, .53, .94, .07), (0, -.53, .94, .07), (-.435, 0, .07, 1.13), (.435, 0, .07, 1.13)):
    S.append(box('frame', (w, .06, h), (dx, 9.51, 1.72 + dz), 'dark', .012))
S.append(lathe('clock', [(0, 0), (.42, 0), (.42, .06), (.38, .07), (.38, .04), (0, .04)], (0, 9.54, 2.86), 'white', 48, (math.pi / 2, 0, 0)))
S.append(tube('hand', [(0, 9.48, 2.86), (-.14, 9.48, 2.99)], .013, 'dark'))
S.append(tube('hand', [(0, 9.48, 2.86), (.2, 9.48, 3.06)], .009, 'dark'))
for s in (-1, 1):
    S.append(box('bshelf', (2.6, .3, .05), (s * 2.5, 9.4, 2.0), 'white', .01))
    S.append(box('bshelf', (2.6, .3, .05), (s * 2.5, 9.4, 1.35), 'white', .01))
    for zz in (2.026, 1.376):
        for i in range(6):
            prof, m = random.choice([(VASE2, 'white'), (JAR, 'dark'), (BOTTLE, 'white'), (VASE, 'dark'), (BOWL, 'white')])
            S.append(lathe('bi', prof, (s * 2.5 - 1.05 + i * .42, 9.4, zz), m, 18))
# pendant lamps
for i, (x, y) in enumerate(((-1.5, 6.7), (0, 6.7), (1.5, 6.7), (0, 2.2), (0, 4.4))):
    S.append(tube('cord', [(x, y, 3.45), (x, y, 2.62)], .01, 'dark'))
    S.append(lathe('shade', [(.04, .3), (.06, .28), (.09, .22), (.27, .04), (.29, 0), (.27, 0), (.08, .2)], (x, y, 2.32), 'spot', 32))
    S.append(lathe('bulb', [(0, 0), (.05, .02), (.07, .07), (.05, .12), (.03, .16), (0, .16)], (x, y, 2.27), 'glow', 16))

join('static', S)

# door, hinge on the left
D = [box('d', (.12, .06, 2.45), (.06, 0, 1.225), 'spot', .01), box('d', (.12, .06, 2.45), (1.42, 0, 1.225), 'spot', .01),
     box('d', (1.48, .06, .16), (.74, 0, 2.37), 'spot', .01), box('d', (1.48, .06, .62), (.74, 0, .31), 'spot', .01),
     box('d', (1.1, .075, .36), (.74, 0, .33), 'white', .02), tube('d', [(1.33, -.09, .95), (1.33, -.09, 1.4)], .018, 'white'),
     tube('d', [(1.33, -.09, 1), (1.33, 0, 1)], .012, 'white'), tube('d', [(1.33, -.09, 1.35), (1.33, 0, 1.35)], .012, 'white'),
     box('d', (.44, .02, .24), (.74, -.05, 1.75), 'white', .01), tube('d', [(.54, -.05, 1.86), (.74, -.05, 2.1), (.94, -.05, 1.86)], .005, 'dark')]
join('door', D); D[0].location = (-.74, .06, .02)

# ── Letters on the sign ──
font = bpy.data.fonts.load(os.path.join(HERE, 'sign.ttf'))
def glyph(ch):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size, cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.resolution_u = ch, font, 1.3, .07, .012, 1, 5
    o = bpy.data.objects.new('t', cu); scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    return me
text, meshes, cursor, gap = 'SAM DE SMIT', [], 0, .07
for ch in text:
    if ch == ' ':
        cursor += .34; continue
    me = glyph(ch)
    xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    w = max(xs) - min(xs)
    for v in me.vertices:
        v.co.x -= min(xs) + w / 2; v.co.y -= (max(ys) + min(ys)) / 2
    meshes.append((me, cursor + w / 2)); cursor += w + gap
total = cursor - gap
k = 8.35 / total
for i, (me, x) in enumerate(meshes):
    for v in me.vertices:
        v.co.x *= k; v.co.y *= k
    add(f'letter_{i:02d}', me, 'white', ((x - total / 2) * k, -.27, 4.26), (math.pi / 2, 0, 0))
print('LETTERS', len(meshes), 'scale', round(k, 3), 'ITEMS', count[0])

for o in scene.objects:
    if o.modifiers:
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
print('TRIS', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_texcoords=False, export_yup=True, export_animations=False)
print('SIZE', os.path.getsize(OUT) // 1024, 'kB')
