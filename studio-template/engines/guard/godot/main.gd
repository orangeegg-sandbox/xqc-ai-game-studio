extends Node3D

const Reader = preload("res://addons/studio_values/values.gd")
const SOURCE := "res://assets/Story/studio-values-lantern-guard.json"
const STAGE := "res://assets/Story/studio-stage.json"
const HOLD := 48.0

@export var read_json_at_start := true
@export var windup_ms := 600
@export var window_ms := 160
@export var opens_ms := 440
@export var recovery_ms := 420
@export var damage := 60.0
@export var key_light := Color("#FFC56B")
@export var shadows := Color("#283554")

var data: Dictionary
var nodes := {}
var starts := {}
var materials := {}
var meshes := {}
var camera: Camera3D
var lamp_light: OmniLight3D
var cue: Label
var detail: Label
var metrics: Label
var info: Label
var diamond: Label
var hand: ColorRect
var indicator: ColorRect
var sparks: Array[MeshInstance3D] = []
var fireflies: Array[MeshInstance3D] = []
var started := -1.0
var pressed := -1.0
var counter_at := -1.0
var speed := 1.0
var settled := -1.0
var shock_time := -10000.0
var previous := "ready"
var points := 0
var attempts := 0
var reduced := false
var message_until := -1.0

func _ready() -> void:
	data = Reader.load_data(SOURCE)
	if data.get("plugin") != "lantern-guard" or data.get("version") != 1:
		_fail("Invalid Lantern Guard value file.")
		return
	var fields := Reader.properties(self, data["values"])
	if fields.size() != 7:
		_fail("The seven declared values must match the exported fields.")
		return
	if read_json_at_start:
		for key in fields:
			set(key, fields[key])
	if windup_ms < 120 or windup_ms > 10000 or window_ms <= 0 or opens_ms < 0 or opens_ms + window_ms != windup_ms or recovery_ms < 50 or recovery_ms > 10000 or damage < 0 or damage > 10000:
		_fail("The guard timing does not match the impact.")
		return
	if "--guard-check" in OS.get_cmdline_user_args():
		_verify()
		return
	_build()
	_overlay()
	_tick(0)
	if "--guard-snapshot" in OS.get_cmdline_user_args():
		_capture_test()

func _fail(text: String) -> void:
	set_process(false)
	push_error(text)
	get_tree().quit(1)

func _values() -> Dictionary:
	return {"windup_ms":windup_ms, "window_ms":window_ms, "opens_ms":opens_ms,
		"recovery_ms":recovery_ms, "damage":damage, "key_light":"#" + key_light.to_html(false).to_upper(),
		"shadows":"#" + shadows.to_html(false).to_upper()}

func _phase(t: float) -> String:
	if started < 0:
		return "ready"
	if t < 0:
		return "prepare"
	if t < windup_ms:
		if pressed >= 0:
			return "set" if pressed >= opens_ms else "early"
		return "window" if t >= opens_ms else "windup"
	if pressed < 0:
		return "miss"
	if pressed < opens_ms:
		return "block"
	if counter_at >= 0:
		return "won"
	var elapsed := t - windup_ms - HOLD
	if elapsed < 0:
		return "impact"
	return "counter" if elapsed < recovery_ms else "deflect"

func _act(key: int, now: float) -> void:
	var t := (now - started) * speed
	var state := _phase(t)
	if key == KEY_R or key == KEY_S:
		if key == KEY_S:
			speed = 1.0 if speed <= 0.25 else speed * 0.5
		_reset()
	elif key == KEY_SPACE:
		if started < 0 or (settled >= 0 and now - settled > 320):
			_reset()
			started = now + 550.0
		elif pressed < 0 and t >= 0 and t < windup_ms:
			pressed = t
	elif key == KEY_J and state in ["impact","counter"]:
		counter_at = maxf(0, t - windup_ms - HOLD)

func _reset() -> void:
	started = -1
	pressed = -1
	counter_at = -1
	settled = -1
	shock_time = -10000.0
	previous = "ready"

func _verify() -> void:
	var cases := []
	if opens_ms > 0:
		_act(KEY_SPACE, 0)
		_act(KEY_SPACE, started + opens_ms - 1)
		cases.append(_phase(windup_ms))
		if cases.back() != "block":
			_fail("Early input failed.")
			return
	for at in [opens_ms, windup_ms - 1]:
		_reset()
		_act(KEY_SPACE, 0)
		_act(KEY_SPACE, started + at)
		if _phase(windup_ms) != "impact" or _phase(windup_ms + HOLD + recovery_ms) != "deflect":
			_fail("Guard or recovery boundary failed.")
			return
		_act(KEY_J, started + windup_ms + HOLD + recovery_ms - 1)
		cases.append(_phase(windup_ms + HOLD + recovery_ms))
		if cases.back() != "won":
			_fail("Counter failed.")
			return
	_reset()
	_act(KEY_SPACE, 0)
	_act(KEY_SPACE, started + windup_ms)
	cases.append(_phase(windup_ms))
	if cases.back() != "miss":
		_fail("Late input failed.")
		return
	var report: String = Reader.report(data, _values())
	if report.is_empty():
		_fail("Failed to write runtime report.")
		return
	print("STUDIO_GUARD_OK ", JSON.stringify({"cases":cases, "values":_values(), "report":report}))
	get_tree().quit()

func _input(e: InputEvent) -> void:
	if not e is InputEventKey or not e.pressed or e.echo:
		return
	var now := Time.get_ticks_usec() / 1000.0
	match e.keycode:
		KEY_P:
			var path := Reader.report(data, _values())
			_show_path(path, now)
		KEY_C:
			var path := "user://lantern-guard.png"
			if get_viewport().get_texture().get_image().save_png(path) == OK:
				_show_path(ProjectSettings.globalize_path(path), now)
		KEY_M:
			reduced = not reduced
		_:
			_act(e.keycode, now)

func _show_path(path: String, now: float) -> void:
	if info == null:
		return
	info.text = "Saved  " + path if not path.is_empty() else "Unable to save report"
	message_until = now + 6500

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_reset()

func _vec(items: Array) -> Vector3:
	return Vector3(float(items[0]), float(items[1]), float(items[2]))

func _shape(kind: String) -> Mesh:
	if meshes.has(kind):
		return meshes[kind]
	var result: Mesh
	if kind == "peak":
		var peak := CylinderMesh.new()
		peak.top_radius = 0
		peak.bottom_radius = 0.5
		peak.radial_segments = 6
		peak.height = 1
		result = peak
	elif kind in ["rock", "light"]:
		var oval := SphereMesh.new()
		oval.radial_segments = 10 if kind == "light" else 7
		oval.rings = 4 if kind == "light" else 3
		result = oval
	else:
		result = BoxMesh.new()
	meshes[kind] = result
	return result

func _piece(parent: Node3D, shape: String, tint: String, pos: Vector3, dim: Vector3, rot: Vector3) -> MeshInstance3D:
	var obj := MeshInstance3D.new()
	var unlit := shape == "light" or pos.z < -5.0
	var key := tint + str(unlit)
	if not materials.has(key):
		var mat := StandardMaterial3D.new()
		if tint == "$light":
			mat.albedo_color = key_light
		elif tint == "$shadow":
			mat.albedo_color = shadows
		else:
			mat.albedo_color = Color.html(tint)
		if unlit:
			mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.roughness = 0.88
		materials[key] = mat
	parent.add_child(obj)
	obj.mesh = _shape(shape)
	obj.material_override = materials[key]
	obj.position = pos
	obj.rotation_order = EULER_ORDER_ZYX
	obj.rotation = rot
	obj.scale = dim
	return obj

func _build() -> void:
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(STAGE))
	for joint in layout.nodes:
		var node := Node3D.new()
		nodes[joint.name] = node
		if joint.parent == "":
			add_child(node)
		else:
			nodes[joint.parent].add_child(node)
		node.position = _vec(joint.at)
		starts[joint.name] = node.position
	for p in layout.parts:
		_piece(nodes[p.parent], p.shape, p.color, _vec(p.at), _vec(p.size), _vec(p.rotation))
	camera = Camera3D.new()
	camera.fov = 35
	add_child(camera)
	camera.current = true
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#eddffa")
	env.ambient_light_energy = 0.65
	camera.environment = env
	for j in [0,1]:
		var sun := DirectionalLight3D.new()
		sun.light_color = Color("#c6e8ff") if j == 0 else Color("#ffceb3")
		sun.light_energy = 1.65 if j == 0 else 0.88
		add_child(sun)
		sun.position = Vector3(-3,6,-4) if j == 0 else Vector3(4,2,4)
		sun.look_at(Vector3.ZERO)
	lamp_light = OmniLight3D.new()
	lamp_light.light_color = key_light
	lamp_light.omni_range = 2.5
	nodes.lamp.add_child(lamp_light)
	lamp_light.position = Vector3(0,-0.25,0.26)
	for i in range(21):
		sparks.append(_piece(self,"light","#fff1ad",Vector3.ZERO,Vector3.ONE,Vector3.ZERO))
	for i in range(31):
		fireflies.append(_piece(self,"light","#ffd379",Vector3.ZERO,Vector3.ONE * 0.028,Vector3.ZERO))

func _label(root: Control, text: String, x: int, y: int, w: int, size: int, tint: Color, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_CENTER) -> Label:
	var node := Label.new()
	root.add_child(node)
	node.position = Vector2(x,y)
	node.size = Vector2(w, int(size * 1.7))
	node.horizontal_alignment = align
	node.add_theme_font_size_override("font_size",size)
	node.add_theme_color_override("font_color",tint)
	node.add_theme_color_override("font_shadow_color",Color("#0a1324"))
	node.add_theme_constant_override("shadow_offset_y",2)
	node.text = text
	return node

func _bar(parent: Control, x: int,y: int,w: int,h: int,tint: Color) -> ColorRect:
	var bar := ColorRect.new()
	parent.add_child(bar)
	bar.position = Vector2(x,y)
	bar.size = Vector2(w,h)
	bar.color = tint
	return bar

func _overlay() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	layer.add_child(root)
	root.size = Vector2(1280,720)
	_bar(root,0,0,1280,84,Color("#0d1225b8"))
	_label(root,"HOTARU     /     TRAINING",44,14,320,13,key_light,HORIZONTAL_ALIGNMENT_LEFT)
	_label(root,"Lantern Guard",42,31,320,27,Color.WHITE,HORIZONTAL_ALIGNMENT_LEFT)
	info = _label(root,"",300,32,938,14,Color("#e3eaff"),HORIZONTAL_ALIGNMENT_RIGHT)
	cue = _label(root,"",0,100,1280,36,Color.WHITE)
	detail = _label(root,"",0,151,1280,18,Color.WHITE)
	diamond = _label(root,"◆",0,0,82,40,Color("#ffe294"))
	_bar(root,0,588,1280,132,Color("#0c172af4"))
	metrics = _label(root,"",60,603,1160,17,Color.WHITE)
	_bar(root,268,642,744,6,Color("#45566c"))
	var k := 744.0 / (windup_ms + recovery_ms)
	_bar(root,268 + int(k * opens_ms),642,int(k * window_ms),6,key_light)
	hand = _bar(root,268,637,4,17,Color.WHITE)
	indicator = _bar(root,268,637,5,17,Color("#44fbd5"))
	_label(root,"SPACE   Start / guard             J   Counter             R   Reset             S   Practice speed",0,668,1280,16,Color("#ecf1ff"))

func _process(_delta: float) -> void:
	if camera != null and not "--guard-snapshot" in OS.get_cmdline_user_args():
		_tick(Time.get_ticks_usec()/1000.0)

func _tick(now: float) -> void:
	var t := (now-started)*speed if started >= 0 else -5000.0
	var phase := _phase(t)
	var clock := now / 1000.0
	var elapsed := t - windup_ms
	var counter := elapsed - HOLD
	if previous != phase:
		if phase in ["impact","block","won","miss"]:
			shock_time = now
		if settled < 0 and phase in ["won","block","miss","deflect"]:
			attempts += 1
			if phase == "won":
				points += 1
			settled = now
		previous = phase
	var text: Array = {
		"ready":["Read the lantern","Guard when the diamond appears."],
		"prepare":["Ready","Watch the guard’s hand."],
		"windup":["Wait","The blade is rising."],
		"window":["Guard now","Space"],
		"early":["Early guard","You’re protected."],
		"set":["Guard set","Hold your ground."],
		"impact":["Perfect guard","Counter with J."],
		"counter":["Counter now","J   ·   Strike before recovery."],
		"miss":["Hit taken","−%s HP" % damage],
		"block":["Blocked","Too early to counter."],
		"won":["Clean counter","Excellent timing."],
		"deflect":["Deflected","Press J after the clash."]
	}[phase]
	cue.text = text[0]
	cue.add_theme_color_override("font_color",key_light if phase in ["window","counter"] else Color.WHITE)
	detail.text = text[1]
	if settled >= 0 and pressed >= 0:
		detail.text += "    ·    %s ms" % roundi(pressed)
	metrics.text = "%s×       •       %s–%s ms guard       •       %s ms counter       •       %s / %s counters" % [speed,opens_ms,windup_ms,recovery_ms,points,attempts]
	if now >= message_until:
		info.text = "C   Capture          P   Save report          M   Reduce motion"
	var k := 744.0/(windup_ms+recovery_ms)
	hand.position.x = 268 + clampf(t if t < windup_ms else maxf(0,counter)+windup_ms,0,windup_ms+recovery_ms)*k
	indicator.visible = pressed >= 0
	indicator.position.x = 268+pressed*k
	var lift := smoothstep(-150,windup_ms*0.78,t)
	var span := minf(140,windup_ms*0.38)
	var lunge := smoothstep(-span,0,elapsed)
	var recoil := smoothstep(0,290,counter)
	var relax := smoothstep(150,450,counter)
	var cover := smoothstep(pressed-22,pressed+44,t)*(1-smoothstep(160,330,counter)) if pressed>=0 else 0.0
	var strike := smoothstep(0,78,counter-counter_at)*(1-smoothstep(80,350,counter-counter_at)) if counter_at>=0 else 0.0
	var shock := clampf(1-(now-shock_time)/330,0,1)
	for tag in ["hero","guard"]:
		var foe: bool = tag == "guard"
		var d := -1.0 if foe else 1.0
		var movement := (0.89*lunge*(1-recoil)-0.29*strike) if foe else (0.28*cover+0.83*strike-(0.28*shock if phase=="miss" else 0.0))
		nodes[tag].position.x = starts[tag].x + d*movement
		var body: Node3D = nodes[tag+"body"]
		body.position.y = 0.55+0.022*sin(clock*3.4+d)-0.077*absf(movement)
		body.rotation.z = -d*movement*0.24
		nodes[tag+"head"].rotation.z = 0.019*sin(clock*3.7+d)
		nodes[tag+"scarf"].rotation.z = 0.12*sin(clock*3+2*d)-d*movement*0.4
		nodes[tag+"frontLeg"].rotation.z = d*movement*0.46
		nodes[tag+"backLeg"].rotation.z = -d*movement*0.41
		var arm: Node3D = nodes[tag+"arm"]
		arm.rotation.z = -0.91*lift+1.02*lunge-0.11*relax if foe else 0.14+0.63*cover-0.66*strike
		nodes[tag+"blade"].rotation.z = 0.46-0.28*lift+1.12*lunge-0.84*relax if foe else -0.42-0.35*cover-0.57*strike
		if foe:
			nodes.lamp.rotation.z=-arm.rotation.z+0.12*sin(clock*2.9)
	lamp_light.light_energy = 2.2 if phase in ["window","set"] else 0.6
	for i in range(sparks.size()):
		var part := sparks[i]
		part.visible = shock>0
		if not part.visible:
			continue
		var a := i*2.39
		var r := (1-shock)*(0.54+(i%4)*0.18)
		part.scale = Vector3(0.047,0.2,0.04)*shock
		part.rotation.z=a-PI/2
		part.position=Vector3((0.4 if phase=="won" else -0.48)+r*cos(a),1.11+r*sin(a)-0.16*r*r,0.63)
	for i in range(fireflies.size()):
		var f:=fireflies[i]
		f.position=Vector3(-5+fmod(i*1.72,10)+0.18*sin(clock+i),0.21+fmod(i*1.91,2.2)+0.1*cos(clock*0.8+i),-1-(i%4)*0.74)
	var kick:=0.0 if reduced else 0.029*shock*shock*sin(now*0.095)
	camera.position=Vector3(kick,2.48+kick*0.6,8.55-(0.0 if reduced else 0.16*shock))
	camera.look_at(Vector3(0,1.25,0))
	diamond.visible = phase=="window"
	diamond.position = camera.unproject_position(nodes.lamp.global_position)+Vector2(-41,-109)

func _capture_test() -> void:
	_act(KEY_SPACE,0)
	for moment in [0,opens_ms + window_ms * 0.5,windup_ms+100,windup_ms+220]:
		if moment==windup_ms+100:
			_act(KEY_SPACE,started+opens_ms+window_ms*0.6)
		if moment==windup_ms+220:
			_act(KEY_J,started+windup_ms+120)
		_tick(started+moment)
		await RenderingServer.frame_post_draw
		var png:=get_viewport().get_texture().get_image()
		if png.save_png("user://guard-%s.png" % roundi(moment)) != OK:
			_fail("Could not save test frame.")
			return
	print("STUDIO_CAPTURE_OK ", ProjectSettings.globalize_path("user://"))
	get_tree().quit()
