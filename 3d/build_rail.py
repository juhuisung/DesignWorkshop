# KINDER FLOW — 레일·손잡이 실제 구현 검증 (Blender 4.2+ / 5.x)
# 1) 웹에서 보낸 부품(parts.json)으로 장면 구성  2) 하우징에 틈·문을 실제로 뚫음
# 3) 한 바퀴 동작을 프레임마다 키로 굽기  4) 프레임마다 충돌 검사  5) rail.glb로 내보내기
import bpy, bmesh, json, math, os
from mathutils import Vector, Quaternion, Matrix
from mathutils.bvhtree import BVHTree

DIR = "/Users/juhui/Documents/KinderFlow/3d"
D = json.load(open(os.path.join(DIR, "parts.json")))
M = D["meta"]
L, R, ST, STA, HZ, QEND, SX0, SX1 = M["L"], M["R"], M["ST"], M["STA"], M["HZ"], M["QEND"], M["SX0"], M["SX1"]
XA, XB, HY, GAP, STEP_OUT = M["XA"], M["XB"], M["HY"], M["GAP"], M["STEP_OUT"]
V_UP, V_RET, ZR = M["V_UP"], M["V_RET"], M["ZR"]
P = 2 * L + 2 * math.pi * R
FPS = 30
log = []

# ── 0. 장면 비우기 ─────────────────────────────────
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for blk in (bpy.data.meshes, bpy.data.actions, bpy.data.cameras, bpy.data.lights):
    for b in list(blk):
        if b.users == 0:
            blk.remove(b)
col = bpy.data.collections.get("KinderFlow") or bpy.data.collections.new("KinderFlow")
if col.name not in bpy.context.scene.collection.children:
    bpy.context.scene.collection.children.link(col)

# ── 1. 부품 만들기 (좌표는 웹과 똑같이: 축 변환 없음) ──
OB = {}
for n in D["nodes"]:
    me = None
    if "v" in n:
        v = n["v"]; ix = n["i"]; nr = n["n"]
        verts = [tuple(v[k:k + 3]) for k in range(0, len(v), 3)]
        faces = [tuple(ix[k:k + 3]) for k in range(0, len(ix), 3)]
        me = bpy.data.meshes.new(n["name"])
        me.from_pydata(verts, [], faces)
        me.update()
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        try:
            me.normals_split_custom_set_from_vertices([tuple(nr[k:k + 3]) for k in range(0, len(nr), 3)])
        except Exception:
            pass
    o = bpy.data.objects.new(n["name"], me)
    if me is None:
        o.empty_display_size = 0.03
    o.rotation_mode = "QUATERNION"
    o.location = n["p"]
    q = n["q"]; o.rotation_quaternion = Quaternion((q[3], q[0], q[1], q[2]))
    o.scale = n["s"]
    col.objects.link(o)
    if n["parent"]:
        o.parent = OB[n["parent"]]
    OB[n["name"]] = o
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()

# ── 2. 하우징: 속 빈 껍데기(3mm) + 브러시 틈 ──
def box_obj(name, x0, x1, y0, y1, z0, z1, parent):
    me = bpy.data.meshes.new(name)
    vs = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    fs = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new(name, me); col.objects.link(o); o.parent = parent
    return o

# 화면용 하우징은 웹에서 속 빈 껍데기(앞판 틈 + 옆벽 + 뒤판)로 만들어 옴 — 불리언 없음

# ── 3. 동작 규칙 (웹과 같은 식) ─────────────────────
SEG = [[0, 2.2], [1, (L - STA - ST) / V_UP], [2, (QEND - (L - ST)) / V_UP], [3, (P - QEND + STA) / V_RET], [4, 1.5]]
acc = 0
for s in SEG:
    s.append(acc); acc += s[1]
LOOP = acc
ease = lambda u: u * u * (3 - 2 * u)
cl = lambda v: min(1.0, max(0.0, v))

def state(t):
    s = next((g for g in SEG if g[2] <= t < g[2] + g[1]), SEG[4])
    u = min(1.0, (t - s[2]) / s[1]); st = s[0]
    if st == 0: return dict(q=STA, tele=0.0, step=0, u=u)
    if st == 1: return dict(q=STA + u * (L - STA - ST), tele=0.0, step=1, u=u)
    if st == 2: return dict(q=L - ST + u * (QEND - (L - ST)), tele=ease(u), step=2, u=u)
    if st == 3:
        e = 2 * u * u if u < 0.5 else 1 - 2 * (1 - u) ** 2
        return dict(q=QEND + e * (P - QEND + STA), tele=1.0, step=3, u=u)
    return dict(q=STA, tele=1 - ease(u), step=4, u=u)

def path(u):
    u = u % P; Hh = L / 2
    if u < L: return Vector((-Hh + u, 0, ZR)), Vector((1, 0, 0))
    u -= L
    if u < math.pi * R:
        a = u / R; return Vector((Hh + R * math.sin(a), -R + R * math.cos(a), ZR)), Vector((math.cos(a), -math.sin(a), 0))
    u -= math.pi * R
    if u < L: return Vector((Hh - u, -2 * R, ZR)), Vector((-1, 0, 0))
    u -= L; a = u / R
    return Vector((-Hh - R * math.sin(a), -R - R * math.cos(a), ZR)), Vector((-math.cos(a), math.sin(a), 0))

car = OB["car"]
segs = [OB["p3__seg%d" % i] for i in (1, 2, 3, 4, 5)]

def pose(t):
    s = state(t)
    p, tg = path(s["q"]); z = Vector((0, 0, 1)); y = z.cross(tg)
    car.location = p
    q = Matrix((tg, y, z)).transposed().to_quaternion()   # 반원에서 레일을 따라 돎
    if pose.prev is not None: q.make_compatible(pose.prev)
    pose.prev = q.copy(); car.rotation_quaternion = q
    e = 1 - s["tele"]
    for i, c in enumerate(segs):
        c.location = (0, 0, STEP_OUT * i * e)
    return s
pose.prev = None

# ── 4. 키 굽기 ─────────────────────────────────────
sc = bpy.context.scene
N = int(round(LOOP * FPS))
sc.render.fps = FPS; sc.frame_start = 0; sc.frame_end = N
try:
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
except Exception:
    pass
for f in range(N + 1):
    t = min(f / FPS, LOOP - 1e-6)
    pose(t)
    car.keyframe_insert("location", frame=f); car.keyframe_insert("rotation_quaternion", frame=f)
    for c in segs[1:]:
        c.keyframe_insert("location", frame=f)
log.append("frames: %d (%.2fs)" % (N + 1, LOOP))

# ── 5. 프레임마다 충돌 검사 ─────────────────────────
def tree(o):
    me = o.data; mw = o.matrix_world
    vs = [mw @ v.co for v in me.vertices]
    return BVHTree.FromPolygons(vs, [tuple(p.vertices) for p in me.polygons])

def is_mesh(o): return o.type == "MESH"
HANDLE = [o for o in OB.values() if is_mesh(o) and o.name.startswith("p3__")]
CAR = [o for o in OB.values() if is_mesh(o) and (o.name.startswith("p2__") or o.name.startswith("roller__"))]
FLAPS = []
MOVING = set(HANDLE + CAR + FLAPS)
STATIC = [o for o in OB.values() if is_mesh(o) and o not in MOVING and not o.name.startswith(("plate__", "pline__", "p7__", "field__"))]   # 하우징은 x__ 검사용 껍데기로
ALLOW = {("car", "p0__rail_loop"), ("car", "p1__rail_lower"), ("handle", "brush__brush_up"), ("handle", "brush__brush_dn")}
def kind(o):
    return "car" if o in CAR else "flap" if o in FLAPS else "handle"

sc.frame_set(0); bpy.context.view_layer.update()
static_trees = [(o, tree(o)) for o in STATIC]
hits = {}; diag = []
for f in range(N + 1):
    sc.frame_set(f)
    mt = [(o, tree(o)) for o in MOVING]
    fl_trees = [(o, t) for o, t in mt if o in FLAPS]
    for o, t in mt:
        k = kind(o)
        for so, st_ in static_trees:
            if (k, so.name) in ALLOW: continue
            ov = t.overlap(st_)
            if ov:
                key = "%s ↔ %s" % (o.name, so.name)
                if key not in hits:
                    mw = so.matrix_world.inverted() if so.parent else Matrix()
                    sample = []
                    for ia, ib in ov[:4]:
                        pl = so.data.polygons[ib]; c = pl.center
                        loc = so.parent.matrix_world.inverted() @ (so.matrix_world @ c) if so.parent else c
                        sample.append([round(loc.x, 3), round(loc.y, 3), round(loc.z, 3), [round(x, 2) for x in pl.normal]])
                    diag.append({"pair": key, "frame": f, "q": round(state(min(f / FPS, LOOP - 1e-6))["q"], 3), "faces": sample})
                hits.setdefault(key, []).append(f)
        if k != "flap":
            for fo, ft in fl_trees:
                if t.overlap(ft):
                    hits.setdefault("%s ↔ %s" % (o.name, fo.name), []).append(f)
report = {"frames": N + 1, "fps": FPS, "loop_s": LOOP, "collisions": {k: {"count": len(v), "first_s": v[0] / FPS, "last_s": v[-1] / FPS} for k, v in hits.items()}, "log": log, "diag": diag}
json.dump(report, open(os.path.join(DIR, "collision_report.json"), "w"), ensure_ascii=False, indent=1)
sc.frame_set(0)

# ── 6. 내보내기 ─────────────────────────────────────
bpy.ops.export_scene.gltf(filepath=os.path.join(DIR, "rail.glb"), export_format="GLB", export_yup=False,
                          export_apply=True, export_animations=True, export_animation_mode="SCENE",
                          export_force_sampling=True, export_materials="NONE", export_normals=True)
UNITY = "/Users/juhui/Documents/KinderFlow/unity/KFVerify/Assets/KinderFlow"
os.makedirs(UNITY, exist_ok=True)
bpy.ops.export_scene.fbx(filepath=os.path.join(UNITY, "kinderflow_rail.fbx"), apply_unit_scale=True, bake_anim=True,
                         bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, bake_anim_force_startend_keying=True,
                         bake_anim_step=1.0, bake_anim_simplify_factor=0.0, add_leaf_bones=False, object_types={"EMPTY", "MESH"})
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(DIR, "kinderflow_rail.blend"))
print("KINDER FLOW build: collisions =", len(hits), "->", os.path.join(DIR, "rail.glb"))
