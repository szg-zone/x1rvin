"""Build the bright plush/fuzzy 3D creative traveler character in Blender 5.3.1 (editable .blend + studio check render)."""
import os
import math
import bpy
import mathutils

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLEND_OUT = os.path.join(ROOT, "assets-src", "plush-hero.blend")
CHECK_PNG = os.path.join(ROOT, "assets-src", "plush-hero-check.png")
os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)

for col in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
    for item in list(col):
        if col is bpy.data.objects:
            col.remove(item, do_unlink=True)

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = 900
scene.render.resolution_y = 900
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Punchy'
except Exception:
    pass
scene.view_settings.exposure = 0.35

if scene.world is None:
    scene.world = bpy.data.worlds.new("PlushStudio")
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.95, 0.94, 0.98, 1.0)
    bg.inputs["Strength"].default_value = 0.95


def make_plush_mat(name, color, roughness=0.78, sheen=1.0, bump_scale=42.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        bsdf.inputs["Sheen Roughness"].default_value = 0.42
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.12

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = bump_scale
    noise.inputs["Detail"].default_value = 8.0
    noise.inputs["Roughness"].default_value = 0.75
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.48
    bump.inputs["Distance"].default_value = 0.03
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_smooth_mat(name, color, roughness=0.18, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


M_CORAL = make_plush_mat("PlushCoral", (0.98, 0.24, 0.34), roughness=0.84, bump_scale=52.0)
M_GREEN = make_plush_mat("PlushEmerald", (0.04, 0.76, 0.16), roughness=0.82, bump_scale=55.0)
M_PEACH = make_plush_mat("PlushPeach", (1.00, 0.62, 0.38), roughness=0.72, bump_scale=44.0)
M_BLUE = make_plush_mat("PlushCobalt", (0.08, 0.18, 0.92), roughness=0.80, bump_scale=48.0)
M_YELLOW = make_plush_mat("PlushYellow", (1.00, 0.74, 0.04), roughness=0.78, bump_scale=46.0)
M_BROWN = make_smooth_mat("LeatherBrown", (0.34, 0.14, 0.06), roughness=0.42)
M_PAPER = make_plush_mat("FeltPaper", (0.95, 0.95, 0.93), roughness=0.85, sheen=0.4, bump_scale=38.0)
M_BLACK = make_smooth_mat("MatteBlack", (0.04, 0.04, 0.06), roughness=0.22)
M_WHITE = make_smooth_mat("GlossWhite", (0.98, 0.98, 0.98), roughness=0.08)
M_RED = make_smooth_mat("ButtonRed", (0.94, 0.12, 0.12), roughness=0.22)
M_HAT = make_plush_mat("HatPlaid", (0.12, 0.09, 0.13), roughness=0.76, bump_scale=32.0)


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if hasattr(obj.data, "polygons"):
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def add_sphere(name, loc, scale, mat, segs=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=20, radius=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    return assign(o, mat)


def add_curve_tube(name, pts, radius, mat):
    cd = bpy.data.curves.new(name, type='CURVE')
    cd.dimensions = '3D'
    cd.bevel_depth = radius
    cd.bevel_resolution = 8
    cd.use_fill_caps = True
    sp = cd.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for i, (x, y, z) in enumerate(pts):
        sp.points[i].co = (x, y, z, 1.0)
    sp.use_endpoint_u = True
    o = bpy.data.objects.new(name, cd)
    scene.collection.objects.link(o)
    return assign(o, mat)


# Coral plush wide curved legs
add_curve_tube("LegLeft", [(-0.4, 0.0, 0.35), (-1.2, -0.35, -0.1), (-2.1, -0.15, 0.25)], 0.56, M_CORAL)
add_curve_tube("LegRight", [(0.45, 0.0, 0.25), (1.35, -0.25, -0.05), (1.9, -0.05, -0.35)], 0.58, M_CORAL)
# Chunky brown soles + green toe caps
add_sphere("SoleLeft", (-2.25, -0.12, 0.28), (0.58, 0.66, 0.34), M_BROWN)
add_sphere("ToeLeft", (-2.38, -0.12, 0.42), (0.42, 0.44, 0.24), M_GREEN)
add_sphere("SoleRight", (2.05, -0.05, -0.58), (0.64, 0.68, 0.32), M_BROWN)
add_sphere("ToeRight", (2.15, -0.2, -0.35), (0.44, 0.46, 0.25), M_GREEN)

# Emerald green fuzzy sweater torso & arm
add_sphere("Torso", (-0.18, 0.0, 0.92), (0.76, 0.62, 0.68), M_GREEN)
add_curve_tube("ArmLeft", [(-0.75, -0.15, 1.15), (-0.98, -0.45, 0.72), (-0.32, -0.68, 0.65)], 0.34, M_GREEN)

# Peach head + hands
add_sphere("Head", (-0.08, -0.05, 1.72), (0.54, 0.50, 0.50), M_PEACH)
# Round black glasses + white glossy lenses
for side in (-1, 1):
    bpy.ops.mesh.primitive_torus_add(major_radius=0.19, minor_radius=0.045, location=(-0.18 + side * 0.21, -0.48, 1.82), rotation=(math.radians(82), 0, math.radians(-12)))
    assign(bpy.context.active_object, M_BLACK)
    add_sphere(f"Lens{side}", (-0.18 + side * 0.21, -0.47, 1.82), (0.16, 0.06, 0.16), M_WHITE)

# Bucket hat crown + brim
bpy.ops.mesh.primitive_cylinder_add(radius=0.62, depth=0.46, location=(-0.06, 0.02, 2.08), rotation=(math.radians(-12), math.radians(-8), 0))
assign(bpy.context.active_object, M_HAT)
bpy.ops.mesh.primitive_cylinder_add(radius=0.98, depth=0.07, location=(-0.06, 0.0, 1.92), rotation=(math.radians(-12), math.radians(-8), 0))
assign(bpy.context.active_object, M_HAT)

# Cobalt backpack + yellow bedroll
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-1.12, 0.18, 0.96), rotation=(0, math.radians(-6), 0))
bp = bpy.context.active_object
bp.scale = (0.48, 0.56, 0.68)
assign(bp, M_BLUE)
bpy.ops.mesh.primitive_cylinder_add(radius=0.25, depth=1.05, location=(-1.14, 0.18, 1.72), rotation=(math.radians(86), math.radians(-6), 0))
assign(bpy.context.active_object, M_YELLOW)
add_sphere("BedrollDot", (-1.14, -0.35, 1.72), (0.07, 0.07, 0.07), M_BLACK)
add_sphere("PackBtn", (-1.36, -0.36, 0.80), (0.11, 0.08, 0.11), M_RED)

# Crisp white felt receipt/poster scroll tilted in hands
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.56, -0.78, 0.82), rotation=(math.radians(16), math.radians(16), math.radians(8)))
sc = bpy.context.active_object
sc.scale = (0.64, 0.05, 0.92)
assign(sc, M_PAPER)

# Chunky peach fingers gripping top & side of scroll
for i in range(4):
    add_sphere(f"TopFinger{i}", (0.58 + i * 0.16, -0.72, 1.62 - i * 0.06), (0.11, 0.14, 0.24), M_PEACH)
for i in range(4):
    add_sphere(f"SideFinger{i}", (-0.18, -0.72, 1.02 - i * 0.14), (0.20, 0.13, 0.095), M_PEACH)

# Foreground yellow speaker card + blue vinyl square
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.18, -0.82, -0.45), rotation=(math.radians(12), math.radians(-12), math.radians(10)))
spk = bpy.context.active_object
spk.scale = (0.34, 0.11, 0.66)
assign(spk, M_YELLOW)
for sz in (-0.28, -0.62):
    add_sphere(f"Cone{sz}", (-0.16, -0.94, sz), (0.15, 0.05, 0.15), M_WHITE)
    add_sphere(f"Dome{sz}", (-0.16, -0.97, sz), (0.06, 0.04, 0.06), M_BLACK)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(1.15, -0.58, -0.52), rotation=(0, 0, math.radians(-8)))
vin = bpy.context.active_object
vin.scale = (0.44, 0.08, 0.44)
assign(vin, M_BLUE)
bpy.ops.mesh.primitive_cylinder_add(radius=0.30, depth=0.06, location=(1.15, -0.66, -0.52), rotation=(math.radians(90), 0, 0))
assign(bpy.context.active_object, M_BLACK)
bpy.ops.mesh.primitive_cylinder_add(radius=0.09, depth=0.08, location=(1.15, -0.68, -0.52), rotation=(math.radians(90), 0, 0))
assign(bpy.context.active_object, M_RED)

# Bright airy studio lighting
for name, loc, energy, color, sz in [
    ("Key", (5.5, -6.5, 6.2), 680, (1.0, 0.99, 0.96), 5.0),
    ("Fill", (-6.0, -4.5, 3.0), 420, (0.94, 0.96, 1.0), 6.0),
    ("Rim", (0.0, 6.5, 5.2), 380, (1.0, 0.94, 0.88), 5.5),
]:
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.color = color
    ld.size = sz
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (mathutils.Vector((0, 0, 0.7)) - lo.location).to_track_quat('-Z', 'Y').to_euler()

cd = bpy.data.cameras.new("Cam")
cd.lens = 48
co = bpy.data.objects.new("Cam", cd)
scene.collection.objects.link(co)
co.location = (0.2, -8.2, 1.35)
co.rotation_euler = (mathutils.Vector((0.0, 0.0, 0.72)) - co.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = co

scene.render.filepath = CHECK_PNG
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print("SAVED_PLUSH_HERO:", BLEND_OUT)
