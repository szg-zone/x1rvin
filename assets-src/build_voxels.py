"""Build, render (Cycles RGBA), and export (GLB + JSON) 6 original beveled voxel sculptures in Blender 5.3.1."""
import os
import json
import math
import bpy
import bmesh
import mathutils

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "assets", "voxel")
BLEND_OUT = os.path.join(ROOT, "assets-src", "voxel-studio.blend")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)

# Clean existing objects cleanly (never call read_factory_settings on a running MCP thread)
for col in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.collections):
    for item in list(col):
        if item.users == 0 or col in (bpy.data.objects,):
            col.remove(item, do_unlink=True) if col in (bpy.data.objects,) else None

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 64
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 2
scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 4
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_x = 900
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Punchy'
except Exception:
    try:
        scene.view_settings.look = 'AgX - High Contrast'
    except Exception:
        scene.view_settings.look = 'None'
scene.view_settings.exposure = -0.15

# Set up moody purple ambient bounce (transparent film keeps background alpha = 0)
if scene.world is None:
    scene.world = bpy.data.worlds.new("VoxelStudioWorld")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.10, 0.04, 0.20, 1.0)
    bg.inputs["Strength"].default_value = 0.7


def make_mat(name, base_color, roughness=0.28, metallic=0.06, emission=None, emission_strength=0.0, coat=0.45):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


MATS = {
    "violet":       make_mat("VoxelViolet",      (0.36, 0.05, 0.94), roughness=0.26, metallic=0.10, coat=0.60),
    "violet_light": make_mat("VoxelVioletLight", (0.56, 0.16, 1.00), roughness=0.22, metallic=0.08, coat=0.68),
    "violet_deep":  make_mat("VoxelVioletDeep",  (0.14, 0.02, 0.38), roughness=0.34, metallic=0.22, coat=0.45),
    "obsidian":     make_mat("VoxelObsidian",    (0.025, 0.015, 0.055), roughness=0.18, metallic=0.68, coat=0.90),
    "charcoal":     make_mat("VoxelCharcoal",    (0.09, 0.05, 0.16), roughness=0.38, metallic=0.30, coat=0.30),
    "glass_lens":   make_mat("VoxelLens",        (0.01, 0.005, 0.03), roughness=0.04, metallic=0.96, coat=1.0),
    "lime":         make_mat("VoxelLime",        (0.76, 1.00, 0.00), roughness=0.26, metallic=0.04, emission=(0.74, 1.00, 0.00), emission_strength=0.42, coat=0.45),
    "lime_matte":   make_mat("VoxelLimeMatte",   (0.68, 0.92, 0.00), roughness=0.32, metallic=0.04, coat=0.35),
    "paper":        make_mat("VoxelPaper",       (0.95, 0.94, 0.91), roughness=0.34, metallic=0.00, coat=0.22),
}

MAT_HEX = {
    "violet": "#6216f5",
    "violet_light": "#9338ff",
    "violet_deep": "#250861",
    "obsidian": "#0a0514",
    "charcoal": "#1f1233",
    "glass_lens": "#05020d",
    "lime": "#d4ff00",
    "lime_matte": "#b5e600",
    "paper": "#f2f0e8",
}


def dedup(voxels):
    m = {}
    for x, y, z, mat in voxels:
        m[(int(x), int(y), int(z))] = mat
    return [(x, y, z, mat) for (x, y, z), mat in m.items()]


def build_voxel_mesh(name, voxels, voxel_size=0.30, bevel=0.022):
    voxels = dedup(voxels)
    bm = bmesh.new()
    mat_keys = list(dict.fromkeys([m for _, _, _, m in voxels]))
    mat_idx = {k: i for i, k in enumerate(mat_keys)}

    for (x, y, z, mkey) in voxels:
        ret = bmesh.ops.create_cube(bm, size=voxel_size * 1.002)
        verts = ret["verts"]
        for v in verts:
            v.co.x += x * voxel_size
            v.co.y += y * voxel_size
            v.co.z += z * voxel_size
        vset = set(verts)
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = mat_idx[mkey]

    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel,
        segments=2,
        affect='EDGES',
        clamp_overlap=True,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = False

    obj = bpy.data.objects.new(name, mesh)
    for k in mat_keys:
        obj.data.materials.append(MATS[k])
    scene.collection.objects.link(obj)
    # Center geometry around origin
    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    cx, cy, cz = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2, (min(zs)+max(zs))/2
    for v in mesh.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= cz
    mesh.update()
    return obj, voxels


def make_studio_lights():
    for o in list(scene.objects):
        if o.type in ('LIGHT', 'CAMERA'):
            bpy.data.objects.remove(o, do_unlink=True)

    def add_area(name, loc, energy, color, size=4.0, aim=(0, 0, 0)):
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.color = color
        ld.size = size
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        direction = mathutils.Vector(aim) - lo.location
        lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    add_area("KeyLight",     ( 6.4, -5.8,  6.8), 640, (0.98, 0.92, 1.00), size=3.6)
    add_area("VioletFill",   (-6.5, -2.5,  2.6), 440, (0.55, 0.12, 1.00), size=5.0)
    add_area("LimeRim",      (-3.8,  6.2,  4.8), 360, (0.72, 1.00, 0.02), size=3.2)
    add_area("MagentaKick",  ( 5.0,  4.6, -2.0), 260, (0.78, 0.10, 1.00), size=3.8)
    add_area("BottomBounce", ( 0.8, -4.6, -5.2), 110, (0.36, 0.08, 0.94), size=5.8)


def frame_and_render(obj, filename, azimuth_deg=34, elevation_deg=20, margin=1.34, lens=52):
    # Ensure only target mesh is visible during render
    for o in scene.objects:
        if o.type == 'MESH':
            o.hide_render = (o != obj)

    az = math.radians(azimuth_deg)
    el = math.radians(elevation_deg)
    # Compute bounding sphere radius from evaluated world bounds
    corners = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
    center = sum(corners, mathutils.Vector((0, 0, 0))) / 8.0
    radius = max((c - center).length for c in corners)

    cd = bpy.data.cameras.new("RenderCam")
    cd.lens = lens
    fov = cd.angle
    dist = (radius * margin) / math.sin(fov / 2.0)

    co = bpy.data.objects.new("RenderCam", cd)
    scene.collection.objects.link(co)
    cx = center.x + dist * math.cos(el) * math.sin(az)
    cy = center.y - dist * math.cos(el) * math.cos(az)
    cz = center.z + dist * math.sin(el)
    co.location = (cx, cy, cz)
    direction = center - co.location
    co.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co

    out_png = os.path.join(OUT_DIR, filename)
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)

    # Export GLB
    glb_name = filename.replace(".png", ".glb")
    out_glb = os.path.join(OUT_DIR, glb_name)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    try:
        bpy.ops.export_scene.gltf(filepath=out_glb, use_selection=True, export_format='GLB')
    except Exception as ex:
        print("GLB_WARN:", filename, ex)

    bpy.data.objects.remove(co, do_unlink=True)
    bpy.data.cameras.remove(cd, do_unlink=True)
    print(f"RENDERED {filename} -> {out_png} (dist={dist:.2f}, radius={radius:.2f})")


# ── 1) VOXEL CINEMA CAMERA ───────────────────────────────────────────────────
def make_camera_voxels():
    v = []
    # Main body
    for x in range(-3, 4):
        for y in range(-2, 3):
            for z in range(0, 4):
                if abs(x) == 3 and z == 3:
                    continue
                m = "violet_light" if z == 3 else ("violet_deep" if z == 0 else "violet")
                if x == -3 and y in (-1, 0, 1) and z in (1, 2):
                    m = "charcoal"
                v.append((x, y, z, m))
    # Lens barrel + matte box (-Y)
    for x in range(-1, 2):
        for z in range(1, 3):
            v.append((x, -3, z, "violet_deep"))
            v.append((x, -4, z, "obsidian"))
    for x, z in [(-2,1),(-2,2),(2,1),(2,2),(-1,0),(0,0),(1,0),(-1,3),(0,3),(1,3)]:
        v.append((x, -5, z, "obsidian" if abs(x) <= 1 and z in (0,3) else "violet_deep"))
    v.append((0, -4, 1, "glass_lens"))
    v.append((0, -4, 2, "glass_lens"))
    v.append((-1, -4, 1, "obsidian"))
    v.append((1, -4, 2, "obsidian"))
    # Acid-lime tally & REC markers
    v.append((2, -3, 3, "lime"))
    v.append((3, -2, 2, "lime"))
    # Top handle + cassette film reel ears
    for y in (-1, 0, 1, 2):
        v.append((0, y, 5, "violet_light"))
    v.append((0, -1, 4, "charcoal"))
    v.append((0, 2, 4, "charcoal"))
    v.append((0, -2, 6, "lime"))
    v.append((1, -2, 6, "lime"))
    for ry, rz in [(1, 4), (1, 5), (2, 4), (2, 5)]:
        v.append((-1, ry, rz, "obsidian"))
        v.append((1, ry, rz, "obsidian"))
    # Flip-out side pixel monitor (+X)
    for mx in (4, 5):
        for mz in (1, 2, 3):
            v.append((mx, 0, mz, "obsidian" if mx == 5 else "violet_deep"))
    v.append((4, -1, 2, "lime"))
    v.append((5, -1, 2, "violet_light"))
    # Stepped solid tripod center collar + 3 connected staircase legs (zero floating gaps!)
    for z in (-1, -2):
        for x in (-1, 0, 1):
            v.append((x, 0, z, "charcoal" if z == -1 else "violet_deep"))
    v.append((0, -1, -1, "charcoal"))
    v.append((0,  1, -1, "charcoal"))
    # Center column
    for step in range(1, 5):
        v.append((0, 0, -step, "charcoal" if step < 4 else "obsidian"))
    # Front-left leg (-X, -Y)
    for px, py, pz in [(-1,0,-2),(-1,-1,-2),(-1,-1,-3),(-2,-1,-3),(-2,-1,-4),(-2,-2,-4),(-2,-2,-5)]:
        v.append((px, py, pz, "violet_deep" if pz > -5 else "obsidian"))
    # Front-right leg (+X, -Y)
    for px, py, pz in [(1,0,-2),(1,-1,-2),(1,-1,-3),(2,-1,-3),(2,-1,-4),(2,-2,-4),(2,-2,-5)]:
        v.append((px, py, pz, "violet_deep" if pz > -5 else "obsidian"))
    # Back leg (+Y)
    for px, py, pz in [(0,1,-2),(0,1,-3),(0,2,-3),(0,2,-4),(0,3,-4),(0,3,-5)]:
        v.append((px, py, pz, "violet_deep" if pz > -5 else "obsidian"))
    return v


# ── 2) VOXEL IDEATION BULB WITH ACID-LIME "!" ────────────────────────────────
def make_bulb_voxels():
    v = []
    # Stepped rectangular-octagonal bulbous shell with open front recess (-Y)
    for x in range(-3, 4):
        for y in range(-2, 3):
            for z in range(-1, 7):
                # Carve corners for crisp faceted bulb silhouette
                if abs(x) == 3 and (z <= 0 or z >= 5):
                    continue
                if abs(x) == 3 and abs(y) == 2:
                    continue
                if z == 6 and (abs(x) >= 2 or abs(y) >= 2):
                    continue
                if z == -1 and (abs(x) >= 2 or abs(y) >= 2):
                    continue
                # Front glowing cavity facing -Y
                if y == -2 and abs(x) <= 2 and 1 <= z <= 4:
                    continue
                if y == -1 and abs(x) <= 1 and 1 <= z <= 4:
                    continue
                if y == 0 and x == 0 and 1 <= z <= 4:
                    continue
                m = "violet_light" if (z >= 4 or y == -2) else ("violet_deep" if z <= 0 else "violet")
                if abs(x) == 3 or (y == 2 and z in (2, 3)):
                    m = "violet_deep"
                v.append((x, y, z, m))
    # Floating bold acid-lime "!" inside cavity
    for z in (2, 3, 4, 5):
        v.append((0, -1, z, "lime"))
    v.append((0, -1, 0, "lime"))
    # Trim stepped dark rim bezel on front
    for x in (-2, 2):
        for z in (1, 2, 3, 4):
            v.append((x, -2, z, "violet_light"))
    for x in (-1, 0, 1):
        v.append((x, -2, 5, "violet_light"))
        v.append((x, -2, 0, "violet_deep"))
    # Ribbed obsidian screw base
    for z, r in [(-2, 2), (-3, 1), (-4, 2), (-5, 1)]:
        for x in range(-r, r + 1):
            for y in range(-r, r + 1):
                if abs(x) + abs(y) <= r + 1:
                    v.append((x, y, z, "obsidian" if z % 2 == 0 else "charcoal"))
    v.append((0, 0, -6, "obsidian"))
    return v


# ── 3) VOXEL LETTERPRESS "GD" MONOLITH ───────────────────────────────────────
def make_typeblock_voxels():
    v = []
    # Acid-lime stepped registration plinth base
    for x in range(-5, 6):
        for y in range(-2, 3):
            if abs(x) == 5 and abs(y) == 2:
                continue
            v.append((x, y, -2, "obsidian"))
            if abs(x) <= 4 and abs(y) <= 1:
                v.append((x, y, -1, "lime_matte" if (x + y) % 2 == 0 else "lime"))
    # Sculpted 3D "G" (left, x=-4..-1, z=0..4)
    g_pts = [
        (-4,0),(-3,0),(-2,0),(-1,0),
        (-4,1),(-1,1),
        (-4,2),(-2,2),(-1,2),
        (-4,3),
        (-4,4),(-3,4),(-2,4),(-1,4),
    ]
    for x, z in g_pts:
        v.append((x, -1, z, "violet_light" if z == 4 else "violet"))
        v.append((x,  0, z, "violet_deep"))
        v.append((x,  1, z, "obsidian"))
    # Sculpted 3D "D" (right, x=1..4, z=0..4)
    d_pts = [
        (1,0),(2,0),(3,0),
        (1,1),(4,1),
        (1,2),(4,2),
        (1,3),(4,3),
        (1,4),(2,4),(3,4),
    ]
    for x, z in d_pts:
        v.append((x,  0, z, "paper" if x == 1 else "violet_light"))
        v.append((x,  1, z, "violet"))
        v.append((x,  2, z, "violet_deep"))
    # Floating acid-lime pixel registration dots
    v.append((-4, -2, 5, "lime"))
    v.append((4, -1, 5, "lime"))
    v.append((0, -1, 3, "lime"))
    return v


# ── 4) VOXEL PRINTMAKER'S LOUPE / VIEWFINDER ─────────────────────────────────
def make_loupe_voxels():
    v = []
    # Chunky octagonal frame ring (x=-3..3, z=-3..3)
    for x in range(-3, 4):
        for z in range(-3, 4):
            dist = max(abs(x), abs(z))
            manh = abs(x) + abs(z)
            if (dist == 3 and manh <= 5) or (dist == 2 and manh == 4):
                m = "violet_light" if z >= 2 else ("violet_deep" if z <= -2 else "violet")
                v.append((x, 0, z, m))
                v.append((x, 1, z, "obsidian"))
            elif dist <= 2 and manh <= 3:
                v.append((x, 1, z, "glass_lens"))
    # Acid-lime pixel crosshair corners
    for cx, cz in [(-2, 2), (2, 2), (-2, -2), (2, -2)]:
        v.append((cx, -1, cz, "lime"))
    v.append((0, 0, 0, "lime"))
    # Solid connected stepped diagonal handle down-right (zero floating gaps!)
    for s in range(1, 6):
        hx, hz = 2 + s, -2 - s
        m = "violet_deep" if s < 4 else "obsidian"
        v.append((hx, 0, hz, m))
        v.append((hx, 1, hz, "obsidian"))
        v.append((hx - 1, 0, hz, "violet"))
        v.append((hx, 0, hz + 1, m))
        if s == 2:
            v.append((hx, -1, hz, "lime"))
    return v


# ── 5) VOXEL RETRO CRT STUDIO MONITOR ────────────────────────────────────────
def make_monitor_voxels():
    v = []
    # Main blocky cube CRT shell
    for x in range(-3, 4):
        for y in range(-2, 4):
            for z in range(0, 5):
                if abs(x) == 3 and z == 4 and y >= 2:
                    continue
                if y == -2 and abs(x) <= 2 and 1 <= z <= 3:
                    continue  # recessed screen cavity
                m = "violet_light" if z == 4 else ("violet_deep" if (y >= 2 or z == 0) else "violet")
                v.append((x, y, z, m))
    # Dark glossy screen glass
    for x in range(-2, 3):
        for z in range(1, 4):
            v.append((x, -1, z, "glass_lens"))
    # Glowing acid-lime stepped pixel waveform on screen
    for x, z in [(-2, 2), (-1, 3), (0, 2), (1, 1), (2, 2)]:
        v.append((x, -1, z, "lime"))
    # Bottom chin knobs & lime power LED
    v.append((-2, -2, 0, "obsidian"))
    v.append((-1, -2, 0, "charcoal"))
    v.append((2, -2, 0, "lime"))
    # Chunky side vent slats
    for vy in (0, 1, 2):
        v.append((3, vy, 2, "obsidian"))
        v.append((-3, vy, 2, "obsidian"))
    # Stepped swivel pedestal stand
    for x in (-1, 0, 1):
        for y in (0, 1):
            v.append((x, y, -1, "obsidian"))
    for x in range(-2, 3):
        for y in range(-1, 3):
            v.append((x, y, -2, "charcoal" if abs(x) < 2 else "violet_deep"))
    return v


# ── 6) VOXEL GRAPHIC PEN NIB + FLOATING INK DROP ─────────────────────────────
def make_nib_voxels():
    v = []
    # Diagonal stepped fountain pen nib pointing down-left
    # Upper collar / barrel
    for y in (-1, 0):
        for x in (-1, 0, 1):
            v.append((x, y, 5, "obsidian"))
        for x in (-2, -1, 0, 1, 2):
            v.append((x, y, 4, "violet_deep" if abs(x) == 2 else "obsidian"))
    # Mid flared shoulders (z=3..1)
    for z, w in [(3, 3), (2, 3), (1, 2), (0, 2), (-1, 1), (-2, 1), (-3, 0)]:
        for x in range(-w, w + 1):
            # Center ink slit cutout
            if x == 0 and -2 <= z <= 1:
                continue
            m = "violet_light" if x < 0 else "violet"
            if abs(x) == w:
                m = "violet_deep"
            v.append((x, 0, z, m))
            v.append((x, 1, z, "obsidian"))
    # Breather hole in glowing acid-lime!
    v.append((0, 0, 2, "lime"))
    v.append((0, -1, 2, "lime"))
    # Sharp acid-lime tip pixel
    v.append((0, 0, -4, "lime"))
    # Floating stepped ink drops below nib tip
    v.append((0, 0, -6, "lime"))
    v.append((1, -1, -7, "violet_light"))
    v.append((-1, 0, -5, "violet"))
    return v


BUILDERS = [
    ("VoxelCamera",    make_camera_voxels,    "voxel-camera.png",     0.28, 36, 19, 1.08, True),
    ("VoxelBulb",      make_bulb_voxels,      "voxel-bulb.png",       0.27, -28, 16, 1.08, False),
    ("VoxelTypeblock", make_typeblock_voxels, "voxel-typeblock.png",  0.26, 28, 20, 1.08, False),
    ("VoxelLoupe",     make_loupe_voxels,     "voxel-loupe.png",      0.28, -24, 16, 1.10, False),
    ("VoxelMonitor",   make_monitor_voxels,   "voxel-monitor.png",    0.29, -32, 16, 1.08, False),
    ("VoxelNib",       make_nib_voxels,       "voxel-nib.png",        0.27, 24, 12, 1.12, False),
]

make_studio_lights()

built_objs = []
for name, fn, png, vsize, az, el, margin, save_json in BUILDERS:
    obj, voxels = build_voxel_mesh(name, fn(), voxel_size=vsize, bevel=0.022)
    # Give Nib a dynamic editorial tilt
    if name == "VoxelNib":
        obj.rotation_euler = (math.radians(8), math.radians(-26), math.radians(10))
    elif name == "VoxelLoupe":
        obj.rotation_euler = (math.radians(6), math.radians(10), math.radians(-8))
    elif name == "VoxelBulb":
        obj.rotation_euler = (math.radians(-6), math.radians(12), math.radians(-6))
    bpy.context.view_layer.update()

    if save_json:
        with open(os.path.join(OUT_DIR, "hero-voxels.json"), "w") as f:
            json.dump({"voxelSize": vsize, "palette": MAT_HEX, "voxels": voxels}, f)
        print(f"SAVED hero-voxels.json ({len(voxels)} voxels)")

    frame_and_render(obj, png, azimuth_deg=az, elevation_deg=el, margin=margin, lens=52)
    built_objs.append(obj)

# Restore visibility & lay objects out neatly inside voxel-studio.blend
for idx, obj in enumerate(built_objs):
    obj.hide_render = False
    obj.location = ((idx - 2.5) * 4.5, 0, 0)
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print("SAVED_BLEND:", BLEND_OUT)
print("ALL_6_VOXELS_COMPLETE")
