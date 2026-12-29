"""Blender のバックグラウンドプロセスで、静止区間を除いたカットを描く。"""
import json
import runpy
import sys
from pathlib import Path

import bpy

job = json.loads(Path(sys.argv[-1]).read_text(encoding="utf-8"))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES" if job["cycles"] else "BLENDER_EEVEE"
if job["cycles"]:
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.refresh_devices()
    gpus = [device for device in prefs.devices if device.type != "CPU"]
    if gpus:
        backend = next((g.type for g in gpus if g.type == prefs.compute_device_type), gpus[0].type)
        prefs.compute_device_type = backend
        for device in prefs.devices:
            device.use = device.type == backend
        scene.cycles.device = "GPU"
    print("Cycles:", scene.cycles.device, prefs.compute_device_type)
else:
    scene.eevee.taa_render_samples = 16 if job["width"] >= 1920 else 4
    if job["width"] >= 1920:
        scene.eevee.shadow_pool_size = "1024"
scene.render.resolution_x = job["width"]
scene.render.resolution_y = job["width"] * 9 // 16
scene.render.resolution_percentage = 100
scene.render.fps = job["fps"]
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.compression = 15
scene.render.filepath = job["folder"] + "/"
scene.frame_start, scene.frame_end = 1, job["count"]
scene.world = bpy.data.worlds.new("Dusk")
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.055, 0.085, 0.15, 1)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"

stage = Path(__file__).resolve().parents[1] / "sets" / (job["set"] + ".py")
runpy.run_path(str(stage))["build"](scene, job["view"], job["count"])
bpy.ops.render.render(animation=True)
