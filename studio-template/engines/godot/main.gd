extends Node3D

# A data-driven walkthrough for a separate Godot 4 project.
# The manifest contains no executable instructions.
var graph := {}
var assets := {}
var route: Array[String] = []
var choices: Array[Button] = []
var actors := Node3D.new()
var panel := VBoxContainer.new()
var backdrop := TextureRect.new()
var voice := AudioStreamPlayer.new()
var initial := ""
var checking := false

func _ready() -> void:
    checking = "--studio-test" in OS.get_cmdline_user_args()
    var file := FileAccess.open("res://studio-game.json", FileAccess.READ)
    var data: Dictionary = JSON.parse_string(file.get_as_text())
    file.close()
    assert(data.format == "studio-game-1")
    initial = data.story.start
    for info in data.story.scenes:
        graph[info.id] = info
    for entry in data.files:
        if entry.has("asset") and entry.kind != "timings":
            assets[entry.asset] = entry

    var scenery := CanvasLayer.new()
    scenery.layer = -2
    add_child(scenery)
    scenery.add_child(backdrop)
    backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    backdrop.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
    backdrop.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
    backdrop.modulate = Color(0.52, 0.58, 0.64, 1)
    var camera := Camera3D.new()
    camera.position = Vector3(0, 1.65, 5.2)
    camera.fov = 40
    camera.environment = Environment.new()
    camera.environment.background_mode = Environment.BG_CANVAS
    camera.environment.background_canvas_max_layer = -2
    camera.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    camera.environment.ambient_light_color = Color(0.76, 0.81, 0.96)
    add_child(camera)
    camera.current = true
    var sun := DirectionalLight3D.new()
    sun.rotation_degrees = Vector3(-42, -36, 0)
    sun.light_color = Color(1, .86, .66)
    sun.light_energy = 1.7
    add_child(sun)
    add_child(actors)
    add_child(voice)

    var ui := CanvasLayer.new()
    add_child(ui)
    var card := PanelContainer.new()
    ui.add_child(card)
    card.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE)
    card.offset_left = 44
    card.offset_right = 526
    card.offset_top = 44
    card.offset_bottom = -44
    var style := StyleBoxFlat.new()
    style.bg_color = Color(.038, .076, .126, .93)
    style.set_corner_radius_all(20)
    style.set_content_margin_all(26)
    card.add_theme_stylebox_override("panel", style)
    var scroll := ScrollContainer.new()
    card.add_child(scroll)
    scroll.add_child(panel)
    panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
    panel.alignment = BoxContainer.ALIGNMENT_CENTER
    panel.add_theme_constant_override("separation", 15)
    _visit(initial)
    if checking:
        _verify(data.files)

func _process(dt: float) -> void:
    actors.rotation.y = sin(Time.get_ticks_msec() * .00045) * .25

func _label(value: String, size: int, color: Color) -> void:
    if value.is_empty():
        return
    var label := Label.new()
    label.text = value
    label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    label.add_theme_font_size_override("font_size", size)
    label.add_theme_color_override("font_color", color)
    panel.add_child(label)

func _button(text: String, callback: Callable) -> Button:
    var button := Button.new()
    button.text = text
    button.clip_text = true
    button.custom_minimum_size.y = 42
    button.pressed.connect(callback)
    panel.add_child(button)
    return button

func _visit(id: String) -> void:
    route.push_back(id)
    _draw_page()

func _back() -> void:
    if route.size() > 1:
        route.pop_back()
        _draw_page()

func _restart() -> void:
    route.clear()
    _visit(initial)

func _inventory() -> Dictionary:
    var items := {}
    for id in route:
        if graph[id].grants != "":
            items[graph[id].grants] = true
    return items

func _draw_page() -> void:
    voice.stop()
    voice.stream = null
    choices.clear()
    for holder in [panel, actors]:
        for child in holder.get_children():
            holder.remove_child(child)
            child.queue_free()
    var scene: Dictionary = graph[route.back()]
    var items := _inventory()
    _label("STUDIO   /   " + String(scene.kind).to_upper(), 14, Color("#edba72"))
    _label(scene.title, 35, Color("#fff5df"))
    _label(scene.action, 21, Color.WHITE)
    _label(scene.outcome, 17, Color("#c0cfda"))
    if not items.is_empty():
        _label("◆  " + "     ◆  ".join(items.keys()), 15, Color("#f5d595"))
    for edge in scene.exits:
        var disabled: bool = edge.requires != "" and not items.has(edge.requires)
        var caption: String = graph[edge.to].title if edge.label == "" else edge.label
        if disabled:
            caption += "  ·  " + edge.requires
        var button := _button(str(choices.size()+1) + "    " + caption, _visit.bind(edge.to))
        button.disabled = disabled
        choices.append(button)
    if scene.exits.is_empty():
        _label("End of this route" if scene.kind == "ending" else "No outgoing route", 16, Color("#ffce84"))
    _button("Back", _back).disabled = route.size() <= 1
    _button("Restart", _restart)
    backdrop.texture = null
    for key in scene.assets:
        if not assets.has(key):
            continue
        var f: Dictionary = assets[key]
        var path: String = "res://" + f.path
        if f.kind == "image" and not backdrop.texture:
            var img := Image.new()
            if img.load_png_from_buffer(FileAccess.get_file_as_bytes(path)) == OK:
                backdrop.texture = ImageTexture.create_from_image(img)
        if f.kind == "model" and actors.get_child_count() < 3:
            _model(path)
        if f.kind == "audio" and not voice.stream:
            voice.stream = AudioStreamWAV.load_from_buffer(FileAccess.get_file_as_bytes(path))
            _button("Play sound", voice.play)
    print("STUDIO_SCENE ", scene.title, " models=", actors.get_child_count())

func _model(path: String) -> void:
    var doc := GLTFDocument.new()
    var state := GLTFState.new()
    if doc.append_from_file(path, state) != OK:
        push_error("Invalid model: " + path)
        return
    var root: Node3D = doc.generate_scene(state)
    if not root:
        return
    var holder := Node3D.new()
    actors.add_child(holder)
    holder.add_child(root)
    var dims := AABB()
    var first := true
    for piece in root.find_children("*", "MeshInstance3D", true, false):
        var aabb: AABB = holder.global_transform.affine_inverse() * piece.global_transform * piece.get_aabb()
        dims = aabb if first else dims.merge(aabb)
        first = false
    var factor: float = minf(2.75 / maxf(dims.size.y, .01), 3.2 / maxf(.01,maxf(dims.size.x,dims.size.z)))
    holder.scale = Vector3.ONE * factor
    holder.position = Vector3(1.45, 1.55, 0) - dims.get_center() * factor
    holder.position.x += (actors.get_child_count()-1)*.55

func _unhandled_key_input(event: InputEvent) -> void:
    if not event.pressed or event.echo:
        return
    if event.keycode == KEY_R:
        _restart()
    elif event.keycode == KEY_BACKSPACE:
        _back()
    elif event.keycode >= KEY_1 and event.keycode <= KEY_9:
        var index: int = event.keycode - KEY_1
        if index < choices.size() and not choices[index].disabled:
            choices[index].pressed.emit()

func _verify(files: Array) -> void:
    for info in files:
        if not FileAccess.file_exists("res://" + info.path):
            get_tree().quit(1)
            return
    var seen := {}
    for step in range(graph.size()+1):
        if seen.has(route.back()):
            break
        seen[route.back()] = true
        var next: Button = null
        for button in choices:
            if not button.disabled:
                next = button
                break
        if not next:
            break
        next.pressed.emit()
    print("STUDIO_VERIFIED ", seen.size(), " scene(s), ", files.size(), " file(s)")
    get_tree().quit()
