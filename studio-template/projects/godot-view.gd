# Studio runs this script from outside a trusted Godot 4 project. It never
# installs a plugin, saves a scene or reads pixels from the desktop.
extends SceneTree

func _initialize() -> void:
	_load_view.call_deferred()

func _load_view() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 7:
		quit(2)
		return
	var packed := load(args[0]) as PackedScene
	if not packed:
		quit(3)
		return
	if change_scene_to_packed(packed) != OK:
		quit(3)
		return
	await scene_changed
	var scene := current_scene
	var camera: Node
	if args[1] != "":
		camera = scene.get_node_or_null(NodePath(args[1]))
		if camera is Camera2D:
			camera.enabled = true
			camera.make_current()
		elif camera is Camera3D:
			camera.make_current()
		else:
			quit(4)
			return
	if args[2] == "play":
		return
	var size := Vector2i(int(args[3]), int(args[4]))
	root.size = size
	for frame in range(int(args[5])):
		await process_frame
	await RenderingServer.frame_post_draw
	if current_scene != scene or (args[1] != "" and (
			not is_instance_valid(camera)
			or (camera != root.get_camera_2d() and camera != root.get_camera_3d()))):
		quit(4)
		return
	var picture := root.get_texture().get_image()
	if not picture or root.size != size:
		quit(5)
		return
	# Godot exposes the viewport texture before its window transform. Preserve
	# the project's actual aspect policy, including letterboxing and integer fit.
	if picture.get_size() != size:
		var to_window := root.get_final_transform() * root.get_stretch_transform().affine_inverse()
		var content := Vector2i((Vector2(picture.get_size()) * to_window.get_scale()).round())
		var margin := Vector2i(to_window.origin.round())
		if content.x <= 0 or content.y <= 0 or content.x > size.x + 1 or content.y > size.y + 1:
			quit(5)
			return
		if picture.get_size() != content:
			picture.resize(content.x, content.y, Image.INTERPOLATE_NEAREST if root.content_scale_stretch == Window.CONTENT_SCALE_STRETCH_INTEGER else Image.INTERPOLATE_BILINEAR)
		var screen := Image.create_empty(size.x, size.y, false, picture.get_format())
		screen.fill(Color.BLACK)
		screen.blit_rect(picture, Rect2i(Vector2i.ZERO, content), margin)
		picture = screen
	if picture.save_png(args[6]) != OK:
		quit(6)
		return
	quit(0)
