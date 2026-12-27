extends Control

@onready var cue = $StudioCue
var _last_ms := -1
var _wave: Array[float] = []

func _ready() -> void:
	if not cue.open():
		$Title.text = "Cannot open this cue"
		$Detail.text = "Check cue.json and its original local media. Extract the entire ZIP into an empty folder."
		$Play.disabled = true
		$Stop.disabled = true
		set_process(false)
		return
	$Title.text = cue.title
	$Title.tooltip_text = cue.title
	$Play.text = "Play event" if cue.trigger_ms >= 0 else "Play clip"
	$Detail.text = "Trigger at %d ms" % cue.trigger_ms if cue.trigger_ms >= 0 else ("Looping clip" if cue.loop else "Plays once")
	if cue.voice.stream:
		$Detail.text += "   ·   Mixed WAV"
	if not cue.screen_id.is_empty():
		# Replace the sample button with your own mapped Control.
		cue.bind_ui(cue.screen_id, cue.layer_id, $Play)
		$Detail.text += "\nUI feedback on the Play button"
	if not cue.draw_first($Actor) and cue.voice.stream:
		# Measure the exported mix once, never on the playback path.
		var pcm: PackedByteArray = cue.voice.stream.data
		var samples := pcm.size() >> 1
		for i in range(64):
			var a := samples * i >> 6
			var b := samples * (i + 1) >> 6
			var peak := 0
			for j in range(a, b, maxi(1, (b - a) >> 8)):
				peak = maxi(peak, absi(pcm.decode_s16(j * 2)))
			_wave.append(peak / 32768.0)
	$Progress.max_value = cue.duration_ms
	cue.triggered.connect(func(_id, _screen, _layer): $State.text = "Triggered")
	cue.finished.connect(func(_id): $State.text = "Finished")
	$Play.pressed.connect(_start)
	$Stop.pressed.connect(_stop)
	$Stop.disabled = true
	$Play.grab_focus()

func _start() -> void:
	$State.text = "Playing"
	cue.play(cue.cue_id, $Actor)

func _stop() -> void:
	cue.stop()
	queue_redraw()
	$State.text = "Stopped"
	$Play.grab_focus()

func _process(_delta: float) -> void:
	$Stop.disabled = not cue.playing
	var time := mini(cue.elapsed_ms, cue.duration_ms)
	if time == _last_ms:
		return
	_last_ms = time
	$Progress.value = time
	$Time.text = "%d / %d ms" % [time, cue.duration_ms]
	if $Actor.texture:
		$Frame.text = "Frame %d" % maxi(1, cue.current_frame + 1)
	else:
		$Frame.text = "Audio event" if cue.voice.stream else "UI event"
		queue_redraw()

func _draw() -> void:
	var stage := StyleBoxFlat.new()
	stage.bg_color = Color("212126")
	stage.set_corner_radius_all(18)
	draw_style_box(stage, Rect2(44, 81, 472, 413))
	for x in range(72, 508, 22):
		for y in range(112, 446, 22):
			draw_circle(Vector2(x, y), 1, Color("34343b"))
	if not _wave.is_empty():
		for i in range(_wave.size()):
			var played: bool = i * cue.duration_ms < _last_ms * _wave.size()
			var color := Color("c7baff") if played else Color("777283")
			var height := 2.0 + 128.0 * _wave[i]
			var x := 91 + i * 6
			draw_line(Vector2(x, 267 - height), Vector2(x, 267 + height), color, 4.0)
	elif not $Actor.texture and not cue.cue_id.is_empty():
		draw_circle(Vector2(280, 267), 55.0, Color("c7baff") if cue.playing else Color("777283"), false, 5.0, true)
