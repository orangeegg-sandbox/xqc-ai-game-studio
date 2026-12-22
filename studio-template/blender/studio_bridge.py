"""Studio asset bridge. Runs only in a fresh Blender process owned by Studio."""
import sys
import json
import math
from pathlib import Path

import bpy

ROOT = Path.cwd()
request = json.loads((ROOT / "request.json").read_text(encoding="utf-8"))
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metallic=0.0, light=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    rgba = tuple((int(color[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)
    mat.diffuse_color = rgba
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = 0.38 if metallic else 0.62
    shader.inputs["Metallic"].default_value = metallic
    if light:
        shader.inputs["Emission Color"].default_value = rgba
        shader.inputs["Emission Strength"].default_value = light
    return mat


def finish(name, mat, bevel):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new(name="Edge glints", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.harden_normals = True
    return obj


def box(name, pos, dims, mat, bevel=0.012, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.z = angle
    return finish(name, mat, bevel)


def cone(name, pos, r, top, h, mat, n=12, bevel=0.006):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=top, depth=h, location=pos)
    return finish(name, mat, bevel)


def ring(name, pos, radius, tube, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=tube, major_segments=20, minor_segments=8, location=pos)
    return finish(name, mat, 0)


def sphere(name, pos, radius, mat):
    bpy.ops.mesh.primitive_ico_sphere_add(radius=radius, subdivisions=2, location=pos)
    return finish(name, mat, 0)


def build():
    hue, dark, accent = {
        "cedar": ("76452d", "23453b", "c83923"),
        "indigo": ("425578", "1b253c", "709cb3"),
        "vermilion": ("b63b1d", "282439", "e45922"),
    }[request["palette"]]
    wood = material("Lacquered timber", hue)
    roof = material("Deep glaze", dark, 0.22)
    cord = material("Silk cord", accent)
    gold = material("Worn brass", "e5af55", 0.68)
    stone = material("River stone", "788186")
    paper = material("Amber washi", "ffbb58", light=0.82)
    kind = request["shape"]
    if kind == "lantern":
        cone("Foot", (0, 0, .09), .44, .38, .18, stone, 8)
        cone("Foot collar", (0, 0, .22), .36, .23, .1, roof, 8)
        cone("Stem", (0, 0, .62), .19, .155, .74, stone, 8)
        for z in (.31, .94):
            ring("Stem band", (0, 0, z), .19, .024, gold)
        cone("Platform", (0, 0, 1.02), .25, .48, .12, roof, 8)
        cone("Gold trim", (0, 0, 1.1), .46, .46, .045, gold, 8)
        box("Lamp", (0, 0, 1.43), (.54, .54, .63), paper)
        for x in (-.29, .29):
            for y in (-.29, .29):
                box("Pillar", (x, y, 1.43), (.065, .065, .67), wood)
                sphere("Rivet", (x, y, 1.16), .042, gold)
        for z in (1.22, 1.64):
            box("Window frame", (0, 0, z), (.582, .582, .042), roof)
        for i in range(4):
            a = i * math.pi / 2
            x, y = .288 * math.cos(a), .288 * math.sin(a)
            medallion = box("Diamond", (x, y, 1.43), (.045, .166, .166), gold, .008, a)
            medallion.rotation_euler.x = math.pi / 4
        cone("Eaves", (0, 0, 1.776), .582, .56, .08, roof, 8)
        cone("Roof edge", (0, 0, 1.825), .575, .565, .025, gold, 8)
        cone("Hip roof", (0, 0, 1.95), .566, .127, .25, roof, 8)
        cone("Spire", (0, 0, 2.13), .13, .07, .125, wood, 8)
        sphere("Finial", (0, 0, 2.245), .093, gold)
    elif kind == "gate":
        for side in (-1, 1):
            x = side * 1.4
            cone("Plinth", (x, 0, .16), .32, .295, .32, stone, 8)
            cone("Pillar", (x, 0, 1.85), .2, .15, 3.18, wood, 16)
            for z, radius in ((.35, .225), (.62, .213), (3.28, .192)):
                cone("Collar", (x, 0, z), radius, radius, .095, roof, 16)
                ring("Trim", (x, 0, z + .053), radius, .014, gold)
        box("Tie beam", (0, 0, 2.76), (3.93, .22, .2), wood)
        box("Lintel", (0, 0, 3.46), (4.32, .35, .19), wood)
        box("Tablet border", (0, -.15, 3.1), (.54, .11, .68), gold)
        box("Tablet", (0, -.22, 3.1), (.46, .06, .6), roof)
        box("Crest", (0, -.26, 3.1), (.2, .04, .2), gold).rotation_euler.y = math.pi / 4
        for i in range(-4, 5):
            z = 3.61 + (i / 4) ** 2 * .175
            obj = box("Curved cap", (i * .53, 0, z), (.555, .55, .18), roof)
            obj.rotation_euler.y = -i * .041
            if abs(i) == 4:
                box("End cap", (i * .59, 0, z + .04), (.072, .565, .2), gold).rotation_euler.y = -i * .041
        for i in range(-6, 7):
            z = 2.48 + i * i * .005
            obj = box("Twisted rope", (i * .2, -.11, z), (.218, .076, .068), gold, .02)
            obj.rotation_euler.y = -i * .05
            if i % 2 == 0 and abs(i) < 6:
                box("Ribbon", (i * .2, -.11, z - .13), (.076, .032, .24), cord, .004)
    elif kind == "altar":
        # A compact stage with a deep offering recess, paper lattice, a
        # gilt sun crest and two hanging lanterns. X is across the facade.
        box("Foundation", (0, 0, .08), (4.5, 2.68, .16), stone, .035)
        for i in range(12):
            box("Floorboard", ((i - 5.5) * .347, .08, .24), (.341, 2.37, .15), wood)
        box("Threshold", (0, -1.13, .22), (4.26, .14, .28), roof)
        box("Step", (0, -1.33, .11), (2.39, .38, .22), stone)
        box("Wall", (0, 1.04, 1.91), (4.08, .21, 3.12), roof)
        for side in (-1, 1):
            x = 1.445 * side
            box("Shoji screen", (x, .9, 1.92), (.86, .07, 2.54), paper)
            for i in range(5):
                box("Lattice", (x + .207 * (i - 2), .834, 1.9), (.033, .062, 2.55), wood, .005)
            for i in range(8):
                box("Rail", (x, .817, .68 + .354 * i), (.91, .068, .046), wood, .005)
            for y in (-.79, .87):
                x = side * 1.94
                cone("Pillar", (x, y, 1.87), .151, .145, 3.15, wood, 16)
                for z in (.46, 3.21):
                    cone("Gilt collar", (x, y, z), .177, .177, .12, gold, 16)
                    box("Column block", (x, y, z + .12), (.4, .4, .12), roof)
            x = side * 1.42
            cone("Hanging cord", (x, -.72, 2.96), .022, .025, .71, gold)
            cone("Paper lamp", (x, -.72, 2.28), .231, .231, .67, paper, 12)
            for z in (1.94, 2.62):
                cone("Lamp trim", (x, -.72, z), .206, .206, .09, roof)
                ring("Brass", (x, -.72, z), .214, .012, gold)
            for z in (2.06, 2.49):
                ring("Lacquer", (x, -.72, z), .233, .013, wood)
            cone("Silk knot", (x, -.72, 1.8), .057, .04, .21, cord)
            for i in range(3):
                box("Railing", (side * 1.77, -.7 + i * .6, .66), (.1, .1, .74), wood)
                sphere("Rail cap", (side * 1.77, -.7 + i * .6, 1.04), .079, gold)
            box("Hand rail", (side * 1.77, -.1, .92), (.16, 1.54, .114), wood)
        for r, z in ((.715, .805), (.644, .788)):
            ring("Sun nimbus", (0, z, 2.28), r, .025, gold).rotation_euler.x = math.pi / 2
        cone("Sun", (0, .774, 2.28), .56, .56, .048, paper, 48).rotation_euler.x = math.pi / 2
        for i in range(8):
            angle = i * math.pi / 4
            petal = box("Crest", (.261 * math.sin(angle), .731, 2.28 + .261 * math.cos(angle)), (.13, .04, .319), gold, .02)
            petal.rotation_euler.y = angle
        sphere("Crest centre", (0, .697, 2.28), .135, cord)
        for x in (-.79, .79):
            for y in (-.57, .21):
                box("Altar leg", (x, y, .73), (.12, .16, .86), wood)
                box("Gold ferrule", (x, y, .428), (.15, .18, .145), gold)
        box("Frieze", (0, -.17, .927), (1.78, .8, .265), wood)
        box("Offering table", (0, -.17, 1.123), (2.06, 1.064, .13), roof)
        box("Table trim", (0, -.17, 1.15), (2.085, 1.08, .047), gold)
        for side in (-1, 1):
            x = side * .695
            cone("Votive", (x, -.27, 1.32), .145, .051, .31, gold)
            cone("Cup", (x, -.27, 1.49), .083, .155, .127, gold)
            cone("Flame", (x, -.27, 1.66), .08, .003, .219, paper)
        cone("Bowl base", (0, -.28, 1.23), .185, .176, .08, gold, 20)
        cone("Bowl", (0, -.28, 1.39), .154, .343, .237, roof, 24)
        ring("Bowl trim", (0, -.28, 1.5), .337, .024, gold)
        sphere("Fire", (0, -.28, 1.568), .13, paper)
        for z, w, mat in [(3.38, 4.29, wood), (3.51, 4.55, gold), (3.62, 4.7, roof)]:
            box("Canopy", (0, .014, z), (w, 2.56, .13), mat)
        for i in range(-5, 6):
            z = 3.766 + (i / 5) ** 2 * .23
            for y, mat in ((0, roof), (-1.365, gold)):
                tile = box("Roof", (i * .461, y, z), (.487, 2.766 if y == 0 else .07, .18 if y == 0 else .095), mat)
                tile.rotation_euler.y = -i * .04
            box("Bracket", (i * .388, -1.13, 3.305), (.163, .395, .175), wood)
    else:
        box("Chest body", (0, 0, .345), (1.34, .8, .69), wood, .035)
        for z in (.08, .62, .77):
            box("Binding", (0, 0, z), (1.397, .842, .079), roof)
        box("Lid", (0, 0, .78), (1.35, .81, .18), wood, .034)
        for x in (-.53, .53):
            box("Strap", (x, 0, .46), (.095, .86, .864), gold)
            for y in (-.44, .44):
                for z in (.12, .57, .78):
                    sphere("Rivet", (x, y, z), .026, roof)
        box("Hasp", (0, -.45, .59), (.25, .055, .306), gold, .024)
        box("Keyhole", (0, -.487, .59), (.055, .024, .12), roof)
        box("Seal", (0, 0, .89), (.34, .34, .043), cord, .006, math.pi / 4)
    objects = list(bpy.context.scene.objects)
    bpy.context.view_layer.update()
    scale = request["height"] / max(o.location.z + o.dimensions.z / 2 for o in objects)
    for obj in objects:
        obj.location *= scale
        obj.scale *= scale


def export(path, selected=False):
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_animations=False,
        export_skins=False, export_morph=False, export_apply=True,
        export_cameras=False, export_lights=False, use_selection=selected,
        export_extras=False, export_yup=True, export_image_format='AUTO')


if request['mode'] == 'fbx':
    bpy.ops.import_scene.gltf(filepath=str(ROOT / 'input.glb'))
    bpy.ops.export_scene.fbx(filepath=str(ROOT / 'candidate.fbx'), object_types={'MESH', 'EMPTY'},
                             use_mesh_modifiers=True, bake_anim=False, add_leaf_bones=False,
                             use_custom_props=False, path_mode='COPY', embed_textures=True,
                             axis_forward='-Z', axis_up='Y', apply_unit_scale=True)
elif request['mode'] == 'build':
    build()
    # Apply the generated bevels, then batch repeated pieces by material.
    # The origin stays on the ground. Imported artist meshes are never joined.
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    bpy.context.object.name = request['shape'].title()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    export(ROOT / 'candidate.glb')
else:
    bpy.ops.import_scene.gltf(filepath=str(ROOT / 'input.glb'))
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'working.blend'))

    class STUDIO_OT_send(bpy.types.Operator):
        bl_idname = "studio.export_candidate"
        bl_label = "Export candidate to Studio"
        def execute(self, context):
            if not any(o.type == 'MESH' for o in context.selected_objects):
                self.report({'WARNING'}, "Select at least one mesh")
                return {'CANCELLED'}
            export(ROOT / 'candidate.glb', True)
            self.report({'INFO'}, "In Studio, choose Collect GLB to review this candidate.")
            return {'FINISHED'}

    class STUDIO_PT_assets(bpy.types.Panel):
        bl_label = "Studio"
        bl_idname = "STUDIO_PT_assets"
        bl_space_type = 'VIEW_3D'
        bl_region_type = 'UI'
        bl_category = "Studio"
        def draw(self, context):
            self.layout.operator('studio.export_candidate')

    bpy.utils.register_class(STUDIO_OT_send)
    bpy.utils.register_class(STUDIO_PT_assets)
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == 'VIEW_3D':
            area.spaces.active.show_region_ui = True
            with bpy.context.temp_override(area=area, region=next(r for r in area.regions if r.type=='WINDOW')):
                bpy.ops.view3d.view_selected()
