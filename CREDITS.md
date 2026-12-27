# Credits and licences

This independent fork builds on the work of **teovg**, the authors of the reference guides, and the open-source communities behind Studio. The terms below distinguish the code you can redistribute from the examples and references you should check before using in a game.

## Studio and upstream

[orangeegg-sandbox/xqc-ai-game-studio](https://github.com/orangeegg-sandbox/xqc-ai-game-studio) extends [teovg/xqc-ai-game-studio](https://github.com/teovg/xqc-ai-game-studio/tree/d1836f835ca475ff0a197e51583a58497780656e). The original project supplied the `OPEN_STUDIO` workbench, demonstration projects, visual references and game direction playbook. The fork adds saved local projects, linked design records, editing, agent integrations, offline references and engine handoffs.

The repository retains the [MIT licence](LICENSE) and its original copyright notice, **Copyright (c) 2026**. Keep that notice and the permission text with copies or substantial portions of the software. Separate terms apply to the collections, software, fonts and media credited below.

The project name reflects its origins. This fork is independent of xQc, the original author and the organisations and creators mentioned here.

## Offline reference library

Studio ships selected material under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). These versions describe the files included in the repository. The Library also shows the source and revision for each article in your installed copy.

- **[TexelAtlas](https://texelatlas.wrong.systems/)** by wrong-nebula and the cited authors. The [source and licence at f5d644c](https://github.com/wrong-nebula/texelatlas/blob/f5d644ca2193f9e645f7302bd2813f210fed18f1/README.md) cover Texel's own text and data. Studio reformats 451 techniques for offline reading and retains references. Interactive demos, shader presets and third-party code are excluded.
- **[Blueprint Bin](https://blueprintbin.com/browse)** by [portons](https://github.com/portons) and the Blueprint Bin contributors. The [content licence at 9c92af8](https://github.com/portons/blueprintbin/blob/9c92af8ae5edf0f63315767fa0020e7639bb4e99/CONTENT-LICENSE.md) covers the authors’ writing and images. Studio reformats 203 implementation guides and 13 packs, retaining source and revision details. The code described by those guides keeps its own licences.
- **[Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)** by the project contributors, stewarded by the Chrome, Edge, Firefox and MDN teams with the web development community. Studio deduplicates 216 distinct guides and adds search summaries. The [licence at f86bda7](https://github.com/GoogleChrome/modern-web-guidance/blob/f86bda736bdb4cf7391e097b74adb0c2c8b700d0/README.md) covers the guide content under CC BY 4.0. Portions derive from [MDN Web Docs](https://developer.mozilla.org/) by Mozilla Contributors and specifications from [W3C](https://www.w3.org/), [WHATWG](https://whatwg.org/) and [IETF](https://www.ietf.org/).

When sharing or adapting guide text, credit the relevant source and authors, retain the source and licence links and describe your changes. Check the terms of linked papers, code, images and examples individually.

## Software and fonts

The [runtime notices](studio-template/public/third-party-licenses.txt) and [editor and font notices](studio-template/public/editor-licenses.txt) contain the copyright and licence texts. Versions come from the [npm lockfile](studio-template/package-lock.json).

| Component | Studio use | Licence |
| --- | --- | --- |
| [React, React DOM and Scheduler](https://github.com/facebook/react) | Workspace and interface state | MIT |
| [D3 Hierarchy](https://github.com/d3/d3-hierarchy) by Mike Bostock | Game Bible document tree layout | ISC |
| [Three.js](https://threejs.org/) and its example modules | GLB previews, WebGL scenes, captures and Three.js exports | MIT |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) by Arseny Kapoulkine | MeshoptDecoder 0.18 supplied with Three.js | MIT |
| [Lucide](https://lucide.dev/) and [Feather](https://feathericons.com/) by Cole Bemis | Interface icons | ISC, with MIT for the original Feather portions |
| [Tailwind CSS](https://tailwindcss.com/), [Zod](https://zod.dev/) and [fflate](https://github.com/101arrowz/fflate) | Styling, validation and ZIP handling | MIT |
| [pngjs](https://github.com/pngjs/pngjs) | Local PNG and sprite candidate edits in Studio | MIT |
| [Tiptap](https://tiptap.dev/) and [ProseMirror](https://prosemirror.net/) | Direct editing in Game Bible and Canvas | MIT |
| [Marked](https://marked.js.org/), [Linkify](https://linkify.js.org/) and the editing utilities listed in the notices | Markdown, links and editing support | MIT |
| [Inter](https://rsms.me/inter/), [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) via [Fontsource](https://fontsource.org/) | Interface, Chinese text and code | SIL Open Font License 1.1 |

Development and verification use [Node.js](https://nodejs.org/), [npm](https://www.npmjs.com/), [TypeScript](https://www.typescriptlang.org/), [Vite](https://vite.dev/), the React and Tailwind Vite plugins, [Playwright](https://playwright.dev/) and an installed Chrome browser. Their packages and distributions carry their own terms.

The [Windows desktop package](docs/windows-desktop.md) redistributes the [Node.js runtime](https://nodejs.org/), [Microsoft .NET and Windows Desktop runtimes](https://dotnet.microsoft.com/), [Microsoft WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2) components and the [Playwright](https://playwright.dev/) libraries for local captures. Their licence and attribution files are included under `runtime/LICENSE`, `Notices/` and `studio-template/node_modules/` in the package. The Evergreen WebView2 Runtime is supplied separately by Microsoft.

## Artwork and examples

- The nine [original Studio screenshots](docs/upstream-gallery.md) and the [three JPEG references](https://github.com/teovg/xqc-ai-game-studio/tree/d1836f835ca475ff0a197e51583a58497780656e/studio-template/public/assets) came from teovg's repository. The JPEGs show a studio office and two Canvas workflow references. The demo preview service also displays crops of the original screenshots where assets were missing.
- The upstream credits identify [kevintngo](https://kevintngo.github.io/game-dev-guide/) for the game development guide and the *Space Hoops*, *Cinderwatch*, *Handcraft* and *The Last Lantern* material shown in the previews. [Thariq (@trq212)](https://x.com/trq212) is credited for the visual iteration workflow. The original credits do not establish a separate redistribution licence for every pictured asset. Treat these as references and check with the relevant rights holder before reusing them.
- **Ferry Gate** uses a [procedurally drawn scene](studio-template/projects/ferry/world.mjs) and a local Three.js target render. **Harbour Sprint** uses locally produced diagrams. Other walkthrough screenshots document the fork's example projects and may show example media or simulated agent replies.
- **Lantern Harbour** uses the Ferry Gate render, an [original lantern icon](examples/lantern-harbour/lantern.png) generated with OpenAI Codex and reduced to 96 pixels, a local textured extrusion, and [procedural sprite and audio fixtures](studio-template/scripts/creative-fixture.mjs). The [reference frame](examples/lantern-harbour/before.png) is a local Godot render of the included event player. The [walkthrough kit](examples/lantern-harbour/README.md) carries its own copy of the repository licence.
- **Hotaru Crossing** uses an original concept and character poses created with OpenAI image generation. The [teahouse study](examples/hotaru-ui/design/teahouse-study.md) is a local scene render with a separate stylesheet. A Codex design analysis produced the saved Cedar layout suggestion. The [adapter](examples/hotaru-ui/README.md) in this repository requires a separately supplied game for the live workflow.

## Research and inspiration

The original playbook acknowledges the following public work. These are design references. Inclusion here does not imply that a tool is installed, bundled or endorsed.

- **Game direction and playtesting** — [@poteto](https://www.twitch.tv/potetochipz) for the streamed UE5 workflow and Markdown Game Bible, [@trq212](https://x.com/trq212) for the animation lab, spatial canvas and HTML playgrounds, and [@addyosmani](https://x.com/addyosmani/status/2132737146096353512) for Pick & Tune cards, moment bookmarks and fresh-eyes QA.
- **Design and production** — [GameDev Cheatsheet](https://gamedev-cheatsheet.com/), [gamedev-craft](https://github.com/ndragun92/gamedev-craft), [OpenAI *Afterlight*](https://developers.openai.com/blog/building-afterlight-with-astra), [*Void Explorer*](https://developers.openai.com/blog/how-to-build-games-with-astra) and [OhMyGame](https://github.com/WhiteTowerAI/ohmygame).
- **Animation and characters** — [Google GNM](https://github.com/google/GNM), [Angelo](https://angelo.studio/), [GameFactory-3A](https://github.com/OpenDCAI/GameFactory-3A), [ozz-animation](https://github.com/guillaumeblanc/ozz-animation), [charpipe](https://github.com/bakboem/ai-3d-character-pipeline), [humanoit](https://github.com/azakhary/humanoit), [Motion Lab by @BlendiByl](https://patch.gg/blendi/motion-lab), @0xMovez, @offsyntax and @Stefan_3D_AI.
- **Physics, navigation and water** — [JoltPhysics](https://github.com/jrouwe/JoltPhysics), [Recast Navigation](https://github.com/recastnavigation/recastnavigation), [AnyWater](https://github.com/apekshik/anywater).
- **Speech and sound** — [Chatterbox](https://github.com/resemble-ai/chatterbox), [Seed-VC](https://github.com/Plachtaa/seed-vc), [Voicebox](https://github.com/jamiepine/voicebox), [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS).
- **Pixel offices and agent presence** — [pixel-agents](https://github.com/pixel-agents-hq/pixel-agents), [claw-empire](https://github.com/GreenSheep01201/claw-empire), [claude-office](https://github.com/paulrobello/claude-office), [bulletproof-sh.ctrl](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl), [xikhar/pixelcore](https://github.com/xikhar/pixelcore).
- **Studio and testing patterns** — [satura-space](https://github.com/saturadev/satura-space), [playtest-lab](https://github.com/miandbits/playtest-lab), [draum](https://github.com/prometheion/draum), [ludo-npc-ai](https://github.com/koronto11/ludo-npc-ai), [Juicee](https://github.com/Kelpekk/Juicee), [theisegoria](https://github.com/theisegoria/game-development-studio), [GATalk](https://github.com/WrayMark/GATalk), [glitchless](https://github.com/glitchless-gg/glitchless).

## Optional tools and services

Internet collaboration uses a separately installed [cloudflared](https://github.com/cloudflare/cloudflared) client and [Cloudflare Quick Tunnels](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/). Studio does not bundle the client. Cloudflare's terms apply to traffic routed through the service.

Studio can connect to [OpenAI Codex](https://developers.openai.com/codex/), [Claude Code](https://code.claude.com/), [Google Antigravity](https://antigravity.google/), [Gemini](https://ai.google.dev/) and [DeepSeek](https://api-docs.deepseek.com/). Account access, usage limits, charges and output terms depend on the provider you choose.

The optional [Meshy CLI](https://github.com/meshy-dev/meshy-cli) is installed separately. Studio uses its documented task and download commands. [Meshy usage and pricing](https://docs.meshy.ai/en/api/pricing) depend on the account, operation and model. No Meshy-generated artwork is included in the example kit.

[Aseprite](https://www.aseprite.org/) and [Blender](https://www.blender.org/) support local asset workflows. The Studio Aseprite extension is included under MIT. Studio also provides examples and export helpers for [Godot](https://godotengine.org/), [Unity](https://unity.com/) and [Unreal Engine](https://www.unrealengine.com/). Each application or engine has its own licence.

## Before shipping a game

In **Assets → Asset library**, use **Source and licence** to record the creator, source URL, licence and changes for each asset version you choose. Keep attribution notices with the files you distribute. Studio's Three.js starter exports include a vendor licence. For material you import or generate, review the terms that apply to that specific version and its intended use.
