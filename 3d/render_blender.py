# KINDER FLOW — rail + handle model setup for Blender (4.2+ / 5.x)
# Run inside Blender: exec(open("/Users/juhui/Documents/KinderFlow/3d/setup_blender.py").read())
import bpy, os, math
from mathutils import Vector

DIR = "/Users/juhui/Documents/KinderFlow/3d"
OBJ = os.path.join(DIR, "kinderflow_rail.obj")

# 1. 빈 장면
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    for b in list(block):
        if b.users == 0:
            block.remove(b)

# 2. 모형 불러오기 (three.js Y-up → Blender Z-up)
bpy.ops.wm.obj_import(filepath=OBJ, forward_axis="NEGATIVE_Z", up_axis="Y")
parts = [o for o in bpy.context.selected_objects if o.type == "MESH"]
col = bpy.data.collections.new("KinderFlow_Rail")
bpy.context.scene.collection.children.link(col)
for o in parts:
    for c in o.users_collection:
        c.objects.unlink(o)
    col.objects.link(o)

# 3. 재질: 흰 점토 / 노란 손잡이 / 반투명 하우징
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if not bsdf:
        continue
    bsdf.inputs["Roughness"].default_value = 0.6
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.3
    if m.name.startswith("housing"):
        bsdf.inputs["Base Color"].default_value = (0.82, 0.80, 0.94, 1)
        bsdf.inputs["Alpha"].default_value = 0.22
        bsdf.inputs["Roughness"].default_value = 0.08
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
        else:
            m.blend_method = "BLEND"
        m.use_backface_culling = False
    if m.name.startswith("handle"):
        bsdf.inputs["Base Color"].default_value = (1.0, 0.55, 0.0, 1)
        bsdf.inputs["Roughness"].default_value = 0.45

# 4. 부드러운 면
for o in parts:
    for p in o.data.polygons:
        p.use_smooth = True

# 5. 중심과 카메라
mn = Vector((1e9, 1e9, 1e9)); mx = Vector((-1e9, -1e9, -1e9))
for o in parts:
    for v in o.bound_box:
        w = o.matrix_world @ Vector(v)
        mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
center = (mn + mx) / 2
target = bpy.data.objects.new("CamTarget", None)
target.location = center
col.objects.link(target)

cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 50
cam = bpy.data.objects.new("Camera", cam_data)
cam.location = center + Vector((0.92, -3.22, 2.3))
col.objects.link(cam)
tr = cam.constraints.new("TRACK_TO")
tr.target = target
tr.track_axis = "TRACK_NEGATIVE_Z"
tr.up_axis = "UP_Y"
bpy.context.scene.camera = cam

# 6. 빛
sun_d = bpy.data.lights.new("Sun", "SUN"); sun_d.energy = 1.4; sun_d.angle = math.radians(12)
sun = bpy.data.objects.new("Sun", sun_d); sun.rotation_euler = (math.radians(50), 0, math.radians(30)); col.objects.link(sun)
fill_d = bpy.data.lights.new("Fill", "AREA"); fill_d.energy = 45; fill_d.size = 3; fill_d.color = (0.95, 0.93, 1.0)
fill = bpy.data.objects.new("Fill", fill_d); fill.location = center + Vector((-2.2, -1.6, 1.2)); col.objects.link(fill)
fill.constraints.new("TRACK_TO").target = target

# 7. 배경 (KINDER FLOW 라벤더)
world = bpy.context.scene.world or bpy.data.worlds.new("World")
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.80, 0.79, 0.86, 1)
    bg.inputs["Strength"].default_value = 0.55

# 8. 렌더 설정
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
sc.render.film_transparent = False
try:
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
except Exception:
    pass

# 9. 뷰포트: 재질 미리보기 + 메시 선
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        sp = area.spaces.active
        sp.shading.type = "MATERIAL"
        sp.overlay.show_wireframes = True
        sp.overlay.wireframe_threshold = 0.6
        sp.overlay.wireframe_opacity = 0.35
        sp.region_3d.view_perspective = "CAMERA"

# 10. 저장 + 한 장 렌더
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(DIR, "kinderflow_rail.blend"))
sc.render.filepath = os.path.join(DIR, "render_blender.png")
bpy.ops.render.render(write_still=True)
print("KINDER FLOW: done ->", sc.render.filepath)
