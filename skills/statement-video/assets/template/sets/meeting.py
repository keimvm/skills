"""会議室。全景、横顔、俯瞰の三つの視点を同じセットで撮る。"""
from math import pi
from random import Random

import bpy
from mathutils import Vector


def paint(name, color, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    if glow:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = glow
    return mat


def shape(center, size, mat, parent=None, radius=0, ball=False):
    if ball:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16)
        bpy.ops.object.shade_smooth()
    else:
        bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.parent = parent
    obj.location = center
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if radius:
        bevel = obj.modifiers.new("Rounded edges", "BEVEL")
        bevel.width, bevel.segments = radius, 3
    return obj


def joint(parent, pos):
    obj = bpy.data.objects.new("Joint", None)
    bpy.context.collection.objects.link(obj)
    obj.parent, obj.location = parent, pos
    return obj


def light(pos, target, color, power, size):
    bpy.ops.object.light_add(type="AREA", location=pos)
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.color, lamp.data.size = power, color, size
    lamp.rotation_euler = (Vector(target) - lamp.location).to_track_quat("-Z", "Y").to_euler()


def build(scene, view, count):
    rand = Random(73)
    ink = paint("Indigo", (.011, .024, .046))
    blue = paint("Twilight", (.045, .115, .19))
    cyan = paint("Sky", (.055, .19, .41), 1.3)
    timber = paint("Elm", (.28, .115, .054))
    gold = paint("Brass", (.73, .37, .105))
    amber = paint("Windows", (1, .48, .14), 3)
    paper = paint("Ivory", (.92, .82, .61))
    oxide = paint("Vermilion", (.67, .058, .017))
    fabric = paint("Teal", (.02, .14, .16))
    glass = paint("Screen", (.18, .59, .7), 1.8)
    skin = [paint("Clay", c) for c in [(.6, .28, .14), (.88, .52, .3), (.37, .15, .078)]]

    # 窓の向こうの光を、テーブルの長辺の先まで続ける。
    shape((0, 0, -.1), (15, 14, .2), ink)
    shape((0, 14, 2), (48, .2, 18), cyan)
    for i in range(-10, 11):
        x, y, top = i * 1.28, rand.uniform(7, 11), rand.uniform(1.2, 5.3)
        shape((x, y, top - 4), (1.21, 1, 8), rand.choice([ink, blue]))
        for j in range(10):
            for dx in [-.36, 0, .36]:
                if rand.random() < .35:
                    shape((x + dx, y - .51, top - .3 - j * .38), (.19, .03, .12), amber)
    for x in range(-6, 7, 2):
        shape((x, 4.9, 2.5), (.085, .16, 5), ink)
    for z in [.4, 3.6]:
        shape((0, 4.9, z), (14, .15, .1), ink)
    for side in [-1, 1]:
        shape((side * 5, 0, 2.25), (.18, 10, 4.5), blue)
        for y in range(-4, 5):
            shape((side * 4.88, y, 2.25), (.1, .035, 4.5), ink)
        shape((side * 4.85, 0, 1.5), (.1, 10, .025), amber)

    shape((0, 0, .78), (1.93, 5.35, .12), timber, radius=.055)
    shape((0, 0, .706), (1.87, 5.28, .034), gold, radius=.015)
    for y in [-1.95, 1.95]:
        shape((0, y, .35), (1.5, .13, .7), ink)
    if view != "overhead":
        for y in [-1.6, 0, 1.6]:
            shape((0, y, 2.64), (1.42, .18, .085), ink, radius=.035)
            shape((0, y, 2.59), (1.37, .142, .022), amber)
            for x in [-.55, .55]:
                shape((x, y, 3.68), (.016, .016, 2), ink)

    for i in range(6):
        side, y = (-1 if i % 2 == 0 else 1), (i // 2 - 1) * 1.6
        p = joint(None, (side * 1.30, y, 0))
        p.rotation_euler.z = pi if side > 0 else 0
        suit = [blue, ink, oxide, fabric, ink, blue][i]
        face = skin[[1, 0, 0, 2, 1, 0][i]]
        shape((0, 0, .47), (.52, .56, .12), ink, p, .045)
        shape((-.245, 0, .84), (.11, .57, .78), fabric, p, .05)
        shape((0, 0, .22), (.095, .095, .44), ink, p)
        shape((0, 0, .06), (.54, .5, .05), ink, p, .024)
        shape((0, 0, .861), (.31, .45, .64), suit, p, .11)
        shape((.148, 0, 1.026), (.026, .15, .21), paper, p, .012)
        shape((0, 0, 1.2), (.12, .12, .18), face, p, .05)
        head = joint(p, (0, 0, 1.22))
        shape((.01, 0, .14), (.31, .284, .365), face, head, ball=True)
        shape((-.028, 0, .213), (.327, .31, .27), ink, head, ball=True)
        shape((-.102, 0, .126), (.145, .298, .258), ink, head, ball=True)
        if i in [1, 2, 5]:
            shape((-.178, 0, .179), (.165, .178, .19), ink, head, ball=True)
        for sign in [-1, 1]:
            shape((.01, sign * .14, .12), (.065, .044, .09), face, head, ball=True)
            shape((.195, sign * .123, .59), (.45, .175, .17), suit, p, .07)
            shape((.384, sign * .123, .333), (.164, .157, .52), suit, p, .07)
            shape((.44, sign * .123, .07), (.3, .157, .13), ink, p, .06)
            shape((.053, sign * .246, .969), (.169, .153, .35), suit, p, .072).rotation_euler.y = -.41
            shape((.286, sign * .246, .902), (.38, .135, .14), suit, p, .055)
            shape((.515, sign * .246, .895), (.17, .112, .083), face, p, ball=True)
        shape((.63, 0, .85), (.35, .43, .018), paper, p, .008)
        for k in range(5):
            shape((.72 - k * .041, 0, .861), (.009, .32, .003), blue, p)
        shape((.74, .42, .922), (.132, .132, .16), paper, p, .034)
        if i == 2:
            shape((.83, 0, .99), (.025, .45, .29), ink, p, .012)
            shape((.814, 0, .99), (.01, .42, .263), glass, p)
        for f, angle in [(1, .02), (count, .46)]:
            head.rotation_euler.y = angle
            head.keyframe_insert(data_path="rotation_euler", frame=max(1, f - (i % 4) * 2))

    light((0, 0, 3.2), (0, 0, .8), (1, .72, .46), 445, 3)
    light((0, 4.5, 3), (0, -.4, 1), (.22, .55, 1), 725, 4)
    light((-3.8, -2, 3), (0, 0, .9), (.41, .6, 1), 230, 3)
    eye, target, lens = {
        "wide": ((0, -5.45, 1.80), (0, .7, 1.33), 32),
        "side": ((-2.5, -2.35, 1.55), (-1.15, 0, 1.22), 44),
        "overhead": ((0, 0, 7.5), (0, 0, 0), 23),
    }[view]
    bpy.ops.object.camera_add(location=eye)
    cam = scene.camera = bpy.context.object
    cam.data.lens = lens
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    if view == "overhead":
        cam.rotation_euler.z = pi / 2
    if view == "side":
        cam.data.dof.use_dof = True
        cam.data.dof.focus_distance = (Vector(target) - cam.location).length
        cam.data.dof.aperture_fstop = 1.8
    if count > 1:
        cam.keyframe_insert(data_path="location", frame=1)
        cam.location = cam.location.lerp(Vector(target), .08)
        cam.keyframe_insert(data_path="location", frame=count)
