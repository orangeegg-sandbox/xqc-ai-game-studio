# Developer-only probe. Executed in a temporary Studio export, never shipped.
extends SceneTree

var events := []
var ends := []
var player

func _initialize() -> void:
	_check.call_deferred()

func _record(id: String, screen: String, layer: String) -> void:
	events.append([id, screen, layer, player.elapsed_ms, player.current_frame, player.voice.playing])

func _digest(bytes: PackedByteArray) -> String:
	var hash := HashingContext.new()
	hash.start(HashingContext.HASH_SHA256)
	hash.update(bytes)
	return hash.finish().hex_encode()

func _pose(actor: TextureRect) -> Array:
	var texture: AtlasTexture = actor.texture
	var frame := texture.atlas.get_image().get_region(Rect2i(texture.region))
	return [player.elapsed_ms, player.current_frame, _digest(frame.get_data())]

func _check() -> void:
	var output := OS.get_cmdline_user_args()[0]
	if change_scene_to_file("res://godot/Example.tscn") != OK:
		quit(2)
		return
	await scene_changed
	await process_frame
	var scene := current_scene
	player = scene.get_node("StudioCue")
	var actor: TextureRect = scene.get_node("Actor")
	var button: Button = scene.get_node("Play")
	if player.cue_id.is_empty() or player.voice.stream == null:
		quit(3)
		return
	var first_id: String = player.cue_id
	var sound: AudioStreamWAV = player.voice.stream
	var report := {
		"id": first_id, "trigger":player.trigger_ms, "duration":player.duration_ms,
		"mix":_digest(sound.data), "rate":sound.mix_rate, "stereo":sound.stereo,
		"idle":not player.playing and not player.voice.playing,
		"wrong_event":player.play("wrong", actor),
		"wrong_layer":player.bind_ui(player.screen_id, "wrong", button),
		"wrong_screen":player.bind_ui("wrong", player.layer_id, button),
	}
	# The PCK run uses only the exported project and compiled consumer.
	# No source files at the original project path are available there.
	if OS.get_cmdline_user_args().size() > 1:
		player.triggered.connect(_record)
		button.pressed.emit()
		for step in range(26):
			await process_frame
		report.events = events
		report.pulse = button.scale.x
		report.frame = player.current_frame
		_write(output, report)
		return
	player.triggered.connect(_record)
	player.finished.connect(func(id): ends.append(id))
	button.pressed.emit()
	var poses := [_pose(actor)]
	var last_frame := 0
	var before := false
	var captured := false
	var reset := false
	for step in range(360):
		await process_frame
		await RenderingServer.frame_post_draw
		if player.current_frame != last_frame:
			poses.append(_pose(actor))
			last_frame = player.current_frame
		if not before and player.elapsed_ms >= 175:
			before = true
			report.before = [events.size(), player.voice.playing, button.scale.x]
		if not captured and player.elapsed_ms >= 400:
			captured = true
			report.pulse = [player.elapsed_ms, button.scale.x, button.scale.y, player.voice.playing]
			root.get_texture().get_image().save_png(output.path_join("event.png"))
		if not reset and player.elapsed_ms >= 600:
			reset = true
			report.reset = [button.scale.x, button.pivot_offset.x]
		if not player.playing:
			break
	report.poses = poses
	report.events = events.duplicate(true)
	report.ends = ends.duplicate()
	report.end_time = player.elapsed_ms
	report.finished = not player.playing
	report.final_frame = player.current_frame
	# A replay interrupted during the pulse must restore the supplied control.
	button.pressed.emit()
	for step in range(21):
		await process_frame
	report.replay = [events.size(), button.scale.x]
	scene.get_node("Stop").pressed.emit()
	report.stopped = [player.playing, player.voice.playing, button.scale.x, button.pivot_offset.x]

	# Also use the consumer outside the example with a game-owned control and
	# a Sprite2D. Test screen-wide cues, reduced motion and a standalone loop.
	var target := Control.new()
	target.position = Vector2(19, 33)
	target.size = Vector2(125, 44)
	target.pivot_offset = Vector2(6, 8)
	target.scale = Vector2(0.7, 0.8)
	target.modulate = Color(0.6, 0.4, 0.2, 0.8)
	var base_modulate := target.modulate
	var base_position := target.position
	scene.add_child(target)
	var sprite := Sprite2D.new()
	scene.add_child(sprite)
	var solo: bool = player.open("res://solo") and player.play(player.cue_id, sprite)
	for step in range(44):
		await process_frame
	report.solo = [solo, player.playing, player.loop, player.current_frame, events.size(), ends.size(),
		sprite.texture.region.position.x, player.voice.stream == null]
	var bell: bool = player.open("res://bell") and player.play(player.cue_id)
	report.bell = [bell, player.elapsed_ms, player.voice.playing, player.current_frame, events.back()[3]]
	var flash: bool = player.open("res://flash") and player.bind_ui(player.screen_id, "", target) and player.play(player.cue_id)
	for step in range(10):
		await process_frame
	report.flash = [flash, target.modulate.r > base_modulate.r, target.modulate.a == base_modulate.a]
	player.stop()
	report.flash.append(target.modulate == base_modulate)
	var shake: bool = player.open("res://shake") and player.bind_ui(player.screen_id, player.layer_id, target) and player.play(player.cue_id)
	for step in range(6):
		await process_frame
	report.shake = [shake, target.position.x != base_position.x, target.position.y == base_position.y]
	player.stop()
	report.shake.append(target.position == base_position)
	player.reduce_motion = true
	player.play(player.cue_id)
	for step in range(8):
		await process_frame
	report.reduced = [target.modulate.r > base_modulate.r, target.position == base_position]
	player.stop()
	report.reduced.append(target.modulate == base_modulate)
	report.rejected = []
	for folder in [
		"res://bad-sheet", "res://bad-mix", "res://bad-frame", "res://bad-time", "res://bad-ui",
		"res://bad-wave", "res://bad-png", "res://solo/..", "user://", "res://bad-format",
		"res://bad-media", "res://bad-duration", "res://bad-link", "res://bad-name",
		"res://bad-mix-length", "res://bad-trigger"
	]:
		report.rejected.append([folder, not player.open(folder), not player.play(first_id, sprite)])
	_write(output, report)

func _write(output: String, report: Dictionary) -> void:
	var log_file := FileAccess.open(output.path_join("results.json"), FileAccess.WRITE)
	log_file.store_string(JSON.stringify(report))
	log_file.close()
	quit()
