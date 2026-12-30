"""set に指定したファイルの build を呼ぶ。カメラと発話に同期する動きの最小例。"""
import bpy
from mathutils import Vector


def build(scene, view, count):
    def aim(obj, position, target=(0, 0, 1.45)):
        obj.location = position
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    aim(scene.camera, (0, -12.5, 4.5) if view == "wide" else (7, -9, 4))
    for position, tint, power in [((-3, -4, 6), (1, .85, .68), 850), ((2, 3, 5), (.6, .77, 1), 650)]:
        bpy.ops.object.light_add(type="AREA")
        lamp = bpy.context.object
        aim(lamp, position)
        lamp.data.color, lamp.data.energy, lamp.data.size = tint, power, 4

    def color(name, rgb):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*rgb, 1)
        bpy.context.object.data.materials.append(mat)

    bpy.ops.mesh.primitive_plane_add(size=80)
    color("Floor", (.04, .06, .11))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.55)
    color("Ball", (.95, .52, .08))
    bpy.ops.object.shade_smooth()
    ball = bpy.context.object
    for frame in range(1, count + 1):
        t = (frame - 1) / max(1, count - 1)
        ball.location.z = .55 + 2.4 * (1 - t * t)
        ball.keyframe_insert("location", frame=frame)
