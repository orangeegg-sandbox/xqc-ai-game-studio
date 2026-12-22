# Hotaru Crossing · Teahouse study

[Local reference](../../../studio-template/public/teahouse-study.png) · [Cedar layout](ui-cedar.json) · [Original layout](../ui.json)

The reference is a local render of the existing Three.js scene with an independent [design stylesheet](teahouse-study.css). The image service returned a rate limit on the one submitted request. No image from that request was used. The reference has a wider quest plaque, a hanging tassel, fine brass lines and a red keycap on a cream button. It uses the existing game characters.

The Studio Codex adapter studied that one local reference with the four visible UI layers and their text. Its structured suggestion selects Cedar, enlarges the teahouse quest tracker and action prompt to 105%, and keeps the control and key-hint positions. The model suggested retaining all text. The Cedar palette affects the other screens as well. The plaque artwork, tassel and keycap treatment are still specific to the reference.

To see the remaining differences, load the sample draft in Studio and use **Compare & mark**. Reusing the saved suggestion is local. **Study & draft** prepares a new chat message. The model only runs after Send.

## Design brief submitted to the image service

```text
Create one finished 16:9 in-game HUD concept for the original Japanese fantasy RPG Hotaru Crossing, using the supplied gameplay frame as the exact background. Preserve its framing, proportions, autumn colours, people, bridge, foliage, shrine, lighting and detailed pixel art as closely as possible. No new world objects or characters. This is a single gameplay screenshot with precisely drawn overlay UI, no surrounding editor, explanation, watermark or extra graphics. Aim for carefully crafted Japanese lacquerwork, quiet and restrained, like handmade stationery in a playable HD-2D game. Favour readable typography, crisp pixel-sized borders and simple geometry that a UI programmer can reproduce. Do not cover the action, the characters, the waterfall or the bridge.
At the upper left with a small safe margin place an exquisite compact horizontal dark teal-green lacquer quest plaque, roughly 22 percent of the screen width and 11 percent of its height. Fine double pale brass inset border with small clipped stepped corners. On the left a glowing miniature traditional hanging lantern emblem in a little gold diamond frame, then a hairline gold separator, then two clearly legible lines: smaller warm gold title “螢火橋” and larger ivory “到茶屋找燈婆婆”. Three tiny diamond progress indicators on the title row, first filled. A single restrained vermilion cord and tassel hangs from one corner. Keep all text exactly as specified.
At upper right, three equal small dark forest-green round buttons edged with gold. Simple camera, muted speaker, and question mark icons, in that order. At bottom left a matching very slim compact dark teal help strip with ivory bordered keycaps and gold letters “WASD 移動   E 互動   R 重來”. At bottom centre a luminous warm ivory washi paper action lozenge with brass and vermilion trim, a dark square keycap “E”, dark readable text “前往目標” and a small chevron. These are the only four overlays. Light and airy, deliberate negative space. No health or inventory bars, dialogue, logos, portraits or extra words. Full bleed landscape 16:9.
```

## Design analysis

Reference A uses dark cedar panels with amber trim, a grouped quest tracker at upper left, circular controls at upper right, key hints at lower left and a cream action prompt centered near the bottom. The draft will use the four existing layers, preserve all Chinese text and avoid duplicate controls. Scale estimates are in 5% increments. The ornate lantern emblem, fine gold borders, circular button artwork and contrasting cream prompt need custom styling beyond the available settings. The cedar theme applies across all screens.

- Compare the quest tracker’s width and two-line text hierarchy with reference A.
- Check that all three existing controls remain grouped at upper right.
- Verify the key hints and centered action prompt clear the screen edges.
- Review other screens affected by the shared cedar theme.
