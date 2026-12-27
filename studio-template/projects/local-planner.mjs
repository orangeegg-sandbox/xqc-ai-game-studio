// An explicitly selected, deterministic offline planner. It never calls a model.
// Unrecognised requests are clarification prompts, not guesses at a target.
import { inputWithUnit } from './values.mjs';
import { memoryQuery } from './recall.mjs';
import { guidanceAnswer } from './project-skills.mjs';
import { progressNames } from './board-data.mjs';
import { parseOutline } from './outline.mjs';
const isZh = (s) => /[\p{Script=Han}]/u.test(s);
function anchorFor(project, prompt) {
  const scenes = project.rows.filter((r) => r.kind === 'scene');
  const q = prompt.toLowerCase();
  const exact = scenes.filter((r) => r.title && q.includes(r.title.toLowerCase()));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const hints = [
    /temple|shrine|torii|寺廟|寺院|神社|神殿|鳥居/i,
    /teahouse|tea house|tea shop|茶屋|婆婆/i,
    /bridge|過橋|朱橋/i,
  ];
  for (const hint of hints) {
    if (!hint.test(prompt)) continue;
    const matches = scenes.filter((r) => hint.test(r.title));
    const candidates = matches.length ? matches : scenes.filter((r) => hint.test(r.summary));
    return candidates.length === 1 ? candidates[0] : null;
  }
  if (/\b(?:after|before|from)\s+(?!(?:this|the selected|here|it|the current|current)\b)\S+/i.test(prompt))
    return null;
  const focused =
    scenes.find((r) => project.selected.includes(r.id)) ??
    scenes.find(
      (r) =>
        r.id === project.rows.find((f) => project.selected.includes(f.id) && f.kind === 'feature')?.scene,
    );
  return focused ?? (scenes.length === 1 ? scenes[0] : null);
}
export function localPlan({ prompt, context, placement }) {
  const project = context.project;
  const zh = isZh(prompt),
    say = (en, tc) => (zh ? tc : en);
  const ask = (en, tc) => ({ decision: 'clarify', reply: say(en, tc), checks: [], operations: null });
  if (!placement && project?.assessment)
    return { decision: 'answer', reply: project.assessment, checks: [], operations: null };
  if (!project) return ask('Choose Project to plan across tabs.', '選擇「企劃」即可跨分頁規劃。');
  if (!placement) {
    if (context.selection?.kind === 'task' && context.selection.progress &&
        /^(?:Continue this implementation plan|繼續此實作計劃)/iu.test(prompt.trim())) {
      const p = context.selection.progress;
      return { decision: 'answer', reply: [
        '**' + context.selection.title + '** · ' + p.completed + '/' + p.total,
        p.next ? say('Next step', '下一步') + ' · ' + p.next : say('All steps checked.', '所有步驟已勾選。'),
        context.selection.criteria,
        guidanceAnswer(context.guidance, zh),
      ].filter(Boolean).join('\n\n').slice(0,5900), checks: [], operations: null };
    }
    const guidance = guidanceAnswer(context.guidance, zh);
    if (guidance && (memoryQuery(prompt) || /^(?:show (?:project )?(?:skills|rules)|\$[a-z0-9-]+|what (?:is|are) (?:our|the) (?:project )?rules?|顯示(?:企劃|專案)?(?:規則|技能))[.?!。？！]?$/iu.test(prompt.trim()))) {
      const notes = memoryQuery(prompt) ? context.memory?.map((v) => '- ' + v.title + ' · ' + v.note).join('\n') : '';
      return { decision: 'answer', reply: [guidance, notes].filter(Boolean).join('\n\n').slice(0, 5900), checks: [], operations: null };
    }
    // Even a direct question can only use memories included in this reviewed message.
    if (memoryQuery(prompt)) {
      const reply = context.memory?.length
        ? context.memory
            .map((v) => '• ' + v.title + ' · ' + v.note)
            .join('\n')
            .slice(0, 3000)
        : say('No project memories included in this message.', '這則訊息未包含專案記憶。');
      return { decision: 'answer', reply, checks: [], operations: null };
    }
    const targets = project.rows.filter((r) => project.selected.includes(r.id));
    const focus = targets.length === 1 ? targets[0] : null;
    const command = prompt.trim();
    const proposal = (operations, en, tc) => ({
      decision: 'project',
      reply: say(en, tc),
      checks: [],
      operations,
    });
    const retime = command.match(
      /^(?:(?:set|retime)\s+frames?|設定第?)\s*(\d{1,3})(?:\s*(?:[-–]|to|至)\s*(\d{1,3}))?\s*(?:to|幀為)\s*(\d{1,4})\s*(?:ms|毫秒)[.。]?$/iu,
    );
    if (retime && focus?.kind === 'clip') {
      const from = +retime[1], to = +(retime[2] || retime[1]), ms = +retime[3];
      if (!focus.frameCount || from < 1 || to < from || to > focus.frameCount || ms < 16 || ms > 5000)
        return ask('Choose frames in this clip and 16–5000 ms each.', '請指定片段內的幀，每幀 16–5000 毫秒。');
      return proposal(
        [{ tool: 'retimeClip', clip: focus.id, from, to, ms }],
        'Set frames ' + from + '–' + to + ' to ' + ms + ' ms each.',
        '將第 ' + from + '–' + to + ' 幀設為每幀 ' + ms + ' 毫秒。',
      );
    }
    const volume = command.match(
      /^(?:set\s+(?:track\s+(\d+)|master)\s+volume\s+to|設定(?:音軌\s*(\d+)|總)\s*音量為)\s*(\d{1,3})\s*[%％][.。]?$/iu,
    );
    if (volume && focus?.kind === 'cue') {
      const number = volume[1] || volume[2], gain = +volume[3];
      const track = number ? focus.tracks?.find((t) => t.number === +number)?.id : null;
      if (!focus.tracks || (number && !track) || gain > 100)
        return ask('Use an existing track and a volume from 0 to 100%.', '請指定現有音軌，音量為 0–100%。');
      return proposal(
        [{ tool: 'mixEvent', event: focus.id, track, change: { gain } }],
        'Set ' + (number ? 'track ' + number : 'master') + ' volume to ' + gain + '%.',
        '將' + (number ? '音軌 ' + number : '總') + '音量設為 ' + gain + '%。',
      );
    }
    const unique = (kind, title) => {
      const found = project.rows.filter(
        (r) => r.kind === kind && r.title.toLowerCase() === title.trim().toLowerCase(),
      );
      return found.length === 1 ? found[0] : undefined;
    };
    const addLayer = command.match(
      /^(?:add (?:a )?(button|text)(?: layer)?|新增(按鈕|文字)(?:圖層)?)\s*["“「]([^"”」\n]{1,100})["”」][.。]?$/iu,
    );
    const setText = command.match(
      /^(?:set (?:the )?(?:selected )?layer text to|設定(?:選取的)?圖層文字為)\s*["“「]([^"”」\n]{1,500})["”」][.。]?$/iu,
    );
    if (addLayer || setText) {
      if (!focus?.layout) return ask('Select a screen in Game UI.', '請在遊戲介面中選取畫面。');
      if (addLayer) {
        const button = /button|按鈕/i.test(addLayer[1] ?? addLayer[2]);
        const name = addLayer[3].trim();
        if (!name) return ask('Enter the display text.', '請輸入顯示文字。');
        return proposal(
          [
            {
              tool: 'addLayer',
              screen: focus.id,
              name,
              bounds: null,
              content: button ? { kind: 'button', text: name, target: null } : { kind: 'text', text: name },
            },
          ],
          'Add a layer to ' + focus.title + '.',
          '在「' + focus.title + '」加入圖層。',
        );
      }
      const l = focus.layout.layers.find((l) => l.id === focus.layout.selected);
      if (!l || l.locked || !['text', 'button'].includes(l.kind) || !setText[1].trim())
        return ask(
          'Select an unlocked text or button layer and enter its new text.',
          '請選取已解鎖的文字或按鈕圖層，並輸入新文字。',
        );
      return proposal(
        [{ tool: 'editLayer', screen: focus.id, layer: l.id, change: { text: setText[1] } }],
        'Update the selected layer in ' + focus.title + '.',
        '修改「' + focus.title + '」中選取的圖層。',
      );
    }
    // Offline compilation copies reviewed text only. A model can rewrite,
    // reconcile or summarise the same material through the project tools.
    const collect = command.match(
      /^(?:collect|organize|organise|summari[sz]e|整理|彙整)\s*(?:(?:the )?(?:board|白板)\s*["“「]([^"”」\n]+)["”」]|(this board|這張白板|(?:these|selected) cards|選取的圖卡))\s*(?:into|in|to|到|至)\s*(?:a |the )?(?:game bible|遊戲設計文件)\s*(?:document|page|as|名為)?\s*["“「]([^"”」\n]{1,130})["”」][.。]?$/iu,
    );
    if (collect) {
      const board = collect[1]
        ? unique('board', collect[1])
        : project.rows.find((r) => r.kind === 'board' && r.id === project.board);
      if (!board) return ask('Name a single visible board in quotes.', '請用引號指定一張可見的白板。');
      const selectedOnly = /cards|圖卡/iu.test(collect[2] ?? '');
      const cards = (selectedOnly ? targets : project.rows).filter(
        (r) => r.kind === 'card' && r.board === board.id,
      );
      if (!cards.length)
        return ask(
          'Choose shared cards or a board with visible notes.',
          '請選擇共用圖卡或有可見筆記的白板。',
        );
      const title = collect[3].trim();
      const documents = project.documents.filter((d) => d.title.toLowerCase() === title.toLowerCase());
      if (documents.length > 1) return ask('Choose a unique document title.', '請選擇唯一的文件標題。');
      const text = cards
        .map((c) => {
          const source = project.rows.find((r) => r.id === c.reference);
          return ['### ' + c.title, source?.summary, c.summary].filter(Boolean).join('\n\n');
        })
        .join('\n\n');
      const missing = cards.some(
        (c) => c.excerpt || (c.reference && !project.rows.some((r) => r.id === c.reference && !r.excerpt)),
      );
      if (text.length > 2200 || (!selectedOnly && cards.length !== board.cardCount) || missing)
        return ask('Choose fewer cards to include the complete notes.', '請減少圖卡數目，以便保留完整筆記。');
      const ops = documents.length
        ? []
        : [
            {
              tool: 'document',
              title,
              linkFrom: project.documents.some((d) => d.id === 'overview') ? 'overview' : null,
            },
          ];
      ops.push(
        {
          tool: 'writeSection',
          document: documents[0]?.id ?? '@document',
          title: board.title.slice(0, 150),
          text,
        },
        { tool: 'linkBoard', board: board.id, section: '@section', enabled: true },
      );
      return proposal(
        ops,
        'Group the visible notes by card and link the section to the board.',
        '按圖卡整理可見筆記，並把段落連回白板。',
      );
    }
    const assetEdit = command.match(
      /^(rename asset|update asset brief|prepare image for|重新命名素材|更新素材說明|準備生成圖像)\s*["“「]([^"”」\n]+)["”」]\s*(?:to|as|為|[:：])\s*([\s\S]{1,2200})$/iu,
    );
    if (assetEdit) {
      const item = unique('asset', assetEdit[2]);
      if (!item) return ask('Name one visible asset.', '請指定一項可見素材。');
      const value = assetEdit[3].trim().replace(/^["“「](.+)["”」]$/u, '$1');
      const op = /prepare|準備/iu.test(assetEdit[1])
        ? { tool: 'prepareImage', asset: item.id, prompt: value }
        : {
            tool: 'edit',
            subject: item.id,
            field: /brief|說明/iu.test(assetEdit[1]) ? 'brief' : 'title',
            value,
            append: false,
          };
      return proposal([op], item.title, item.title);
    }
    const useVersion = command.match(
      /^(?:select version|選擇版本)\s*(\d{1,2})\s*(?:of|for|於)\s*(?:asset|素材)?\s*["“「]([^"”」\n]+)["”」][.。]?$/iu,
    );
    if (useVersion) {
      const asset = unique('asset', useVersion[2]);
      const version = asset?.versions?.find((v) => v.number === Number(useVersion[1]));
      if (!version)
        return ask('Choose one visible asset and version number.', '請指定可見的素材及版本編號。');
      return proposal(
        [{ tool: 'chooseVersion', asset: asset.id, version: version.id }],
        asset.title,
        asset.title,
      );
    }
    const resize = command.match(
      /^(?:resize (?:asset )?|調整素材)\s*["“「]([^"”」\n]+)["”」]\s*(?:v|version |版本)\s*(\d{1,2})\s*(?:to|為)\s*(\d{1,4})\s*[x×]\s*(\d{1,4})[.。]?$/iu,
    );
    if (resize) {
      const asset = unique('asset', resize[1]);
      const version = asset?.versions?.find((v) => v.number === Number(resize[2]));
      if (!version || version.format !== 'png')
        return ask('Choose an image or sprite version.', '請指定圖片或精靈圖版本。');
      return proposal(
        [
          {
            tool: 'editMedia',
            asset: asset.id,
            version: version.id,
            change: { kind: 'resize', width: Number(resize[3]), height: Number(resize[4]) },
          },
        ],
        asset.title,
        asset.title,
      );
    }
    const split = command.match(
      /(?:sections?|段落|第)\s*(\d{1,3})\s*(?:-|–|—|to|through|至|到)\s*(\d{1,3})/iu,
    );
    if (split && /split|separate|documents?|pages?|分拆|拆分|文件|獨立/iu.test(command)) {
      const from = Number(split[1]),
        to = Number(split[2]);
      const source = /overview|總覽|核心玩法/iu.test(command) ? 'overview' : (focus?.document ?? 'overview');
      const rows = project.rows
        .filter(
          (r) => r.kind === 'section' && r.document === source && r.position >= from && r.position <= to,
        )
        .sort((a, b) => a.position - b.position);
      if (from < 1 || to < from || to - from >= 6 || rows.length !== to - from + 1)
        return ask(
          'Choose up to six consecutive sections visible in one document.',
          '請選同一份文件內最多六個連續的可見段落。',
        );
      const ops = rows.flatMap((r) => [
        { tool: 'document', title: r.title.replace(/^\s*\d+[.)、]\s*/u, '') || r.title, linkFrom: source },
        { tool: 'moveSection', section: r.id, document: '@document' },
      ]);
      return proposal(
        ops,
        'Move these sections into separate linked documents.',
        '將這些段落移至獨立文件，並在原文件加入連結。',
      );
    }
    const create = command.match(
      /^(?:(?:add|create|make)(?: a)?(?: new)?(?: game bible)? (?:document|page)(?: named| called)?|(?:新增|建立)(?:一份)?(?:文件|頁面))\s*[:：]?\s*["“「]([^"”」\n]{1,150})["”」](.*)$/iu,
    );
    if (create) {
      const parent = /link|連結|关联/iu.test(create[2])
        ? /overview|總覽/iu.test(create[2])
          ? 'overview'
          : (focus?.document ?? 'overview')
        : null;
      return proposal(
        [{ tool: 'document', title: create[1], linkFrom: parent }],
        'Create **' + create[1] + '** in Game Bible.',
        '在 Game Bible 建立「' + create[1] + '」。',
      );
    }
    const move = command.match(
      /^(?:move section|移動段落)\s*["“「]([^"”」\n]+)["”」]\s*(?:to|至|到)\s*(?:document\s*)?["“「]([^"”」\n]+)["”」][.。]?$/iu,
    );
    if (move) {
      const entries = project.rows.filter(
        (r) => r.kind === 'section' && r.title.toLowerCase() === move[1].trim().toLowerCase(),
      );
      const dest = project.documents?.filter((d) => d.title.toLowerCase() === move[2].trim().toLowerCase());
      if (entries.length !== 1 || dest?.length !== 1)
        return ask(
          'Choose one visible section and one document by their exact titles.',
          '請用完整名稱指定一個可見段落和一份文件。',
        );
      return proposal(
        [{ tool: 'moveSection', section: entries[0].id, document: dest[0].id }],
        'Move the section and keep its links.',
        '移動段落並保留連結。',
      );
    }
    const tag =
      command.match(
        /^(tag|untag|標籤|加上標籤|移除標籤)(?: this| selected| these)?(?: document| page)?\s*[:：]?\s*["“「]([^"”」\n]{1,40})["”」](?:\s+(#[a-f0-9]{6}))?[.。]?$/iu,
      ) ??
      command.match(
        /^(tag|untag|標籤|加上標籤|移除標籤)(?: this| selected| these)?(?: document| page)?\s*#([^#\n]{1,40}?)(?:\s+(#[a-f0-9]{6}))?[.。]?$/iu,
      );
    if (tag) {
      const subjects =
        project.currentDocument &&
        (!targets.length || /^(?:tag|untag) (?:this )?(?:document|page)\b/iu.test(command))
          ? [{ id: project.currentDocument }]
          : targets.filter((r) => ['section', 'board', 'card'].includes(r.kind));
      if (!subjects.length || subjects.length > 12)
        return ask('Select a section, board or cards first.', '請先選取段落、白板或圖卡。');
      return proposal(
        subjects.map((r) => ({
          tool: 'tag',
          subject: r.id,
          name: tag[2],
          enabled: !/untag|移除/iu.test(tag[1]),
          color: tag[3] ?? null,
        })),
        'Update the tag **' + tag[2] + '**.',
        '更新標籤「' + tag[2] + '」。',
      );
    }
    if (project.filter?.length && /^(?:#|find|list|show|search|搜尋|列出|尋找)/iu.test(command)) {
      const matches = [
        ...project.documents.filter((d) => project.filter.every((n) => d.tags?.includes(n))),
        ...project.rows,
      ];
      return {
        decision: 'answer',
        reply: (
          matches.map((r) => '- ' + r.title).join('\n') || say('No tagged items found.', '找不到相符項目。')
        ).slice(0, 5800),
        checks: [],
        operations: null,
      };
    }
    const child = prompt.match(
      /^(?:(?:add|create)(?: a)? (?:child board|sub-board)|新增子白板|建立子白板)\s*[“"「『]([^”"」』\n]{1,140})[”"」』][.。]?$/iu,
    );
    if (child && project.board) {
      return {
        decision: 'project',
        reply: (project.boardPath || 'Canvas') + ' / ' + child[1],
        checks: [],
        operations: [
          { tool: 'board', kind: 'freeform', title: child[1] },
          { tool: 'nest', board: '@board', parent: project.board },
        ],
      };
    }
    const state = prompt.match(
      /^(?:(?:set (?:the )?status to |mark (?:this|it|this card|this board) (?:as )?)|(?:狀態設為|標記為))(not started|needs discussion|in progress|partly implemented|implemented|未開始|待討論|進行中|部分完成|已實作|已完成)[.。]?$/iu,
    );
    const comment = prompt.match(/^(?:comment|leave a comment|留言|批註)\s*[:：]\s*([\s\S]{1,2000})$/iu);
    const expand =
      /^(?:develop this idea|expand this idea|elaborate on this idea|展開這個構思|延伸這個構思)[.。]?$/iu.test(
        prompt,
      );
    if (state || comment || expand) {
      const picked =
        state && /^mark this board /iu.test(prompt)
          ? project.rows.find((r) => r.id === project.board && r.kind === 'board')
          : focus;
      if (state && /^mark this card /iu.test(prompt) && picked?.kind !== 'card')
        return ask('Select the idea card first.', '請先選取構思卡片。');
      if (!picked || !['board', 'card'].includes(picked.kind))
        return ask('Select a single board or card.', '請選取一張白板或卡片。');
      if (expand) {
        if (picked.kind !== 'card') return ask('Select the idea card first.', '請先選取構思卡片。');
        const village = /village|hamlet|村莊|村落|漁村|柳岸村/i.test(picked.title + ' ' + picked.summary);
        const ideas = village
          ? [
              [
                say('Arrival & landmark', '入口與地標'),
                say(
                  'Frame the first view from the bridge. Keep the village landmark visible before the first turn.',
                  '從橋上構圖，讓玩家在第一次轉彎前看見村莊地標。',
                ),
              ],
              [
                say('Homes & gathering place', '民居和聚腳點'),
                say(
                  'Cluster homes around a small square. Place the first conversation on the way to the landmark.',
                  '民居圍着小廣場，首次對話安排在前往地標的路上。',
                ),
              ],
              [
                say('Return path', '回程小徑'),
                say(
                  'Test a short path back to the entrance and a slower scenic route. What does each reveal?',
                  '試走一條折返入口的捷徑和一條觀景小路，沿途分別會發現甚麼？',
                ),
              ],
            ]
          : [
              [
                say('First impression', '第一印象'),
                say(
                  'Which visual cue tells the player what to do first?',
                  '哪一個視覺提示能讓玩家知道第一步要做甚麼？',
                ),
              ],
              [
                say('Player choice', '玩家選擇'),
                say(
                  'Compare two ways to interact and record the consequence of each.',
                  '比較兩種互動方式，分別記下後果。',
                ),
              ],
              [
                say('First playtest', '首次試玩'),
                say(
                  'Try the smallest playable version. Record where a new player hesitates.',
                  '試做最小可玩版本，記錄新玩家在哪裏停下來。',
                ),
              ],
            ];
        return {
          decision: 'project',
          reply: say('Text-only starting points for ', '根據文字提供構思方向：') + picked.title,
          checks: [],
          operations: [
            ...ideas.map(([title, text]) => ({
              tool: 'card',
              title,
              text,
              from: picked.id,
              board: picked.board,
            })),
            {
              tool: 'feedback',
              subject: picked.id,
              status: null,
              comment: village
                ? say(
                    'What should the player see first when entering the village?',
                    '玩家進村時第一眼應該看見甚麼？',
                  )
                : say(
                    'What is the one thing the first playtest should confirm?',
                    '第一次試玩最想確認哪一件事？',
                  ),
            },
          ],
        };
      }
      const status = state
        ? (Object.keys(progressNames).find(
            (k) => progressNames[k].toLowerCase() === state[1].toLowerCase(),
          ) ??
          {
            未開始: 'todo',
            待討論: 'discuss',
            進行中: 'doing',
            部分完成: 'partial',
            已實作: 'done',
            已完成: 'done',
          }[state[1]])
        : null;
      return {
        decision: 'project',
        reply: picked.title + ' · ' + (state ? state[1] : say('Comment', '留言')),
        checks: [],
        operations: [{ tool: 'feedback', subject: picked.id, status, comment: comment?.[1] ?? '' }],
      };
    }
  }
  if (
    !placement &&
    /\b(?:do not|don't|never|without|cannot|avoid|should i|can i|could i|what if|how (?:do|can|would))\b|不要|先不|別加|不准|如何|怎樣|可以嗎|[?？]\s*$/iu.test(
      prompt,
    )
  )
    return ask(
      'No changes proposed. Choose a specific action or use Codex for discussion.',
      '沒有提出改動。請指定操作，或選用 Codex 討論。',
    );

  if (!placement) {
    const answer = (op, label) => ({ decision: 'project', reply: label, checks: [], operations: [op] });
    const selected = project.rows.filter((r) => project.selected.includes(r.id));
    const one = selected.length === 1 ? selected[0] : null;
    const cue = prompt.match(
      /^(?:schedule (?:this|this card) at |設定時間為)(\d{1,7})\s*(?:ms|毫秒)(?: for |，持續)(\d{1,7})\s*(?:ms|毫秒)(?: on lane |，軌道)(\d{1,2})[.。]?$/iu,
    );
    if (cue && one?.kind === 'card') {
      return answer(
        { tool: 'cue', card: one.id, timing: { start: +cue[1], duration: +cue[2], lane: +cue[3] } },
        one.title + ' · ' + cue[1] + ' ms',
      );
    }
    const arrow = prompt.match(
      /^(?:connect |連接)[“"「『]([^”"」』\n]{1,140})[”"」』](?: to |到)[“"「『]([^”"」』\n]{1,140})[”"」』](?:(?: with label |，標示為)[“"「『]([^”"」』\n]{1,140})[”"」』])?[.!。]?$/iu,
    );
    if (arrow && project.board) {
      const find = (title) =>
        project.rows.filter(
          (r) =>
            r.kind === 'card' && r.board === project.board && r.title.toLowerCase() === title.toLowerCase(),
        );
      const a = find(arrow[1]),
        b = find(arrow[2]);
      if (a.length !== 1 || b.length !== 1 || a[0].id === b[0].id)
        return ask('Choose two unique card names on this board.', '請選擇此白板上兩個唯一的卡片名稱。');
      return answer(
        { tool: 'wire', from: a[0].id, to: b[0].id, label: arrow[3] ?? '' },
        arrow[1] + ' → ' + arrow[2],
      );
    }
    const match = prompt.match(
      /^(?:(?:create|add|new)(?: a| an)?\s+|新增|建立)(freeform|moodboard|flowchart|spatial|system|timeline|custom|自由|情緒|流程|空間|系統|時間軸|自訂)\s*(?:board|白板|看板)\s*[“"「『]([^”"」』\n]{1,140})[”"」』][.!。]?$/iu,
    );
    if (match) {
      const k = match[1].toLowerCase();
      const kind =
        {
          自由: 'freeform',
          情緒: 'moodboard',
          流程: 'flowchart',
          空間: 'spatial',
          系統: 'system',
          時間軸: 'timeline',
          自訂: 'custom',
        }[k] ?? k;
      return answer({ tool: 'board', kind, title: match[2] }, match[2]);
    }
    const typeMap = {
      敵人: 'enemy',
      角色: 'character',
      道具: 'item',
      地點: 'location',
      機制: 'mechanic',
      技能: 'ability',
      車輛: 'vehicle',
      介面: 'interface',
      自訂: 'custom',
    };
    const kindOf = (s) => typeMap[s] ?? s.toLowerCase();
    const object = prompt.match(
      /^(?:(?:create|add|new)(?: a| an)?\s+|新增|建立)(character|enemy|item|location|mechanic|ability|vehicle|interface|custom|敵人|角色|道具|地點|機制|技能|車輛|介面|自訂)\s*(?:object|物件)\s*[“"「『]([^”"」』\n]{1,140})[”"」』][.!。]?$/iu,
    );
    if (object)
      return answer(
        {
          tool: 'object',
          kind: kindOf(object[1]),
          title: object[2],
          text: '',
          asset: null,
          board: project.board ?? null,
        },
        object[2],
      );
    const promote = prompt.match(
      /^(?:promote (?:this|the selected) card (?:to|as) (?:an? )?|將此卡片轉為)(character|enemy|item|location|mechanic|ability|vehicle|interface|custom|敵人|角色|道具|地點|機制|技能|車輛|介面|自訂)(?: object|物件)?[.!。]?$/iu,
    );
    if (promote && one?.kind === 'card' && !one.reference)
      return answer({ tool: 'promote', card: one.id, kind: kindOf(promote[1]) }, one.title);
    const field = prompt.match(/^(?:set |設定)(.{1,64}?)(?: to | = |為)([^\n]{1,500})$/iu);
    const owner =
      one?.kind === 'section'
        ? one
        : project.rows.find((r) => one?.reference === r.id && r.kind === 'section');
    const calc = prompt.match(/^(?:calculate |計算)([^=]{1,64})=(.+)$/iu);
    const bind = prompt.match(/^(?:link (duration|start) to |連結(時長|起點)至)\[([^\]]+)\]$/iu);
    if (calc || bind) {
      const inputs = [];
      const parse = (label) => {
        const dot = label.lastIndexOf('.');
        const options =
          dot < 0
            ? [owner].filter(Boolean)
            : project.rows.filter(
                (r) =>
                  r.kind === 'section' && r.title.toLowerCase() === label.slice(0, dot).trim().toLowerCase(),
              );
        if (options.length !== 1) return;
        return { object: options[0].id, name: label.slice(dot + 1).trim() };
      };
      if (bind && one?.kind === 'card') {
        const input = parse(bind[3]);
        if (input)
          return answer(
            {
              tool: 'linkTime',
              card: one.id,
              part: /start|起點/i.test(bind[1] || bind[2]) ? 'start' : 'duration',
              input,
            },
            prompt,
          );
      }
      if (calc && owner?.type) {
        let ok = true;
        const expression = calc[2]
          .replace(/\[([^\]]+)\]/gu, (_, label) => {
            const input = parse(label);
            if (!input) {
              ok = false;
              return '?';
            }
            inputs.push(input);
            return String.fromCharCode(64 + inputs.length);
          })
          .trim();
        if (ok && inputs.length && inputs.length <= 8 && expression.length <= 200)
          return answer(
            { tool: 'formula', object: owner.id, name: calc[1].trim(), expression, inputs },
            prompt,
          );
      }
      return ask(
        'Choose one object and reference [Object.Property] or [Property].',
        '請選取一個物件，並使用 [物件.屬性] 或 [屬性]。',
      );
    }
    if (field && owner?.type && owner.kind === 'section') {
      const name = field[1].trim();
      const prior = owner.summary
        .split('\n')
        .find((line) => line.toLowerCase().startsWith(name.toLowerCase() + ' — '));
      const value = inputWithUnit(field[2].trim(), prior?.slice(name.length + 3));
      return answer(
        { tool: 'property', object: owner.id, name, value },
        owner.title + ' · ' + name + ' → ' + value,
      );
    }
    const pin = prompt.match(
      /^(?:pin |放置)[“"「『]([^”"」』\n]{1,140})[”"」』](?: (?:on|to) this board|到這張白板)?[.!。]?$/iu,
    );
    if (pin && project.board) {
      const choices = project.rows.filter(
        (r) =>
          ['section', 'rule', 'asset', 'scene'].includes(r.kind) &&
          r.title.toLowerCase() === pin[1].toLowerCase(),
      );
      if (choices.length === 1)
        return answer({ tool: 'pin', source: choices[0].id, board: project.board }, choices[0].title);
      return ask('Choose a unique source to pin.', '請指定唯一的設計來源。');
    }
  }
  if (!placement && /[→>＞]/u.test(prompt) && !project.rows.some((r) => r.kind === 'scene')) {
    const lines = prompt.split(/\r?\n/);
    const routeLines = lines.filter((t) => /[>→＞]/.test(t));
    const routes = routeLines.join('\n');
    const pitch = lines
      .filter((t) => !/[>→＞]/.test(t))
      .join('\n')
      .trim();
    try {
      const graph = parseOutline(routes);
      if (pitch.length > 2200) throw Error();
      return {
        decision: 'project',
        reply:
          say('Sketch the story and its world', '繪製故事和世界') +
          ' · ' +
          graph.nodes.length +
          say(' rooms, ', ' 個房間，') +
          graph.edges.length +
          say(' routes', ' 條路線'),
        operations: [{ tool: 'outline', pitch, routes, board: project.board ?? null }],
        checks: [say('Walk every branch from the start.', '從起點試走各個分支。')],
      };
    } catch {
      return ask(
        'Use one route per line with the same start, e.g. Gate > Bridge > Temple.',
        '每行寫一條路線，使用相同起點，例如「山門 > 朱橋 > 神殿」。',
      );
    }
  }
  // Match the requested object, not a word in a quoted title or subordinate
  // clause. "Add a task to review the temple scene" must never insert a scene.
  const quotes = [...prompt.matchAll(/[“"「『]([^”"」』\n]{1,130})[”"」』]/gu)];
  const command = quotes.reduce((s, m) => s.replace(m[0], ' '), prompt);
  const create = command.match(
    /\b(?:add|create|insert|extend|design|draft)\b|^(?:please )?new\b|新增|加入|創建|加(?=一)|建立|設計|插入/i,
  );
  const subject =
    create &&
    command
      .slice(create.index + create[0].length)
      .match(
        /\b(?:scene|room|chapter|branch|task|asset|model|image|section|bible|card)\b|場景|房間|场景|分支|一幕|任務|素材|模型|段落|圖卡/i,
      )?.[0];
  const known = (title) =>
    project.rows.some((r) => r.kind === 'scene' && r.title.toLowerCase() === title.toLowerCase());
  const names = quotes.filter((m) => !known(m[1].trim()));
  const named =
    !quotes.length &&
    prompt.match(
      /(?:called|named|名為|取名)\s+([^.,，。\n]{1,130}?)(?=\s+(?:after|before|from)\b|[.,，。]|$)/i,
    );
  const title = names[0]?.[1].trim() || (named ? named[1].trim() : undefined);
  const anchorText = prompt.replace(names[0]?.[0] || (named ? named[0] : ''), '');
  const tile = command.match(
    /(?:\bat\b|\bto\b|在|至|到|座標|@)\s*[(（]?\s*(\d{1,2})\s*[,，]\s*(\d{1,2})\s*[)）]?/iu,
  );
  if (!placement && tile) {
    const coord = { x: Number(tile[1]), y: Number(tile[2]) };
    const focus = project.rows.find((r) => r.kind === 'feature' && project.selected.includes(r.id));
    if (
      /^(?:please )?move\b|^移動|^將.*移到/iu.test(command) &&
      focus &&
      !quotes.length &&
      /^(?:please )?move (?:this|it|the selected(?: object)?) to|^移動(?:至|到)|^將(?:這個|此物件)移到/iu.test(
        command,
      )
    ) {
      return {
        decision: 'project',
        reply: focus.title + ' → ' + coord.x + ', ' + coord.y,
        checks: [],
        operations: [{ tool: 'move', feature: focus.id, ...coord }],
      };
    }
    const kind = Object.entries({
      character: /\b(?:character|npc)\b|角色/i,
      encounter: /\bencounter\b|敵人|遭遇/i,
      objective: /\bobjective\b|目標/i,
      prop: /\bprop\b|擺設|道具/i,
      camera: /\bcamera\b|鏡頭/i,
      wall: /\bwall\b|牆/i,
    }).find(([, regex]) => regex.test(command))?.[0];
    if (kind && /^((please )?(add|place|put|create)\b|新增|放置|在)/iu.test(command)) {
      const scene = anchorFor(project, anchorText);
      if (scene && names.length <= 1) {
        const label = title || kind;
        return {
          decision: 'project',
          reply: scene.title + ' · ' + label + ' @ ' + coord.x + ', ' + coord.y,
          checks: [],
          operations: [
            {
              tool: 'place',
              scene: scene.id,
              title: label,
              kind,
              ...coord,
              asset: null,
              rule: null,
              required: kind === 'objective',
              note: '',
            },
          ],
        };
      }
    }
    return ask('Select a room or object, then specify one placement.', '先選取房間或物件，再指定一個位置。');
  }
  if (!placement && names.length > 1)
    return ask('Choose one new name at a time.', '請每次只指定一個新名稱。');
  if (placement || (subject && /scene|room|chapter|branch|場景|房間|场景|分支|一幕/i.test(subject))) {
    const hasScenes = project.rows.some((r) => r.kind === 'scene');
    const anchor = placement
      ? project.rows.find((r) => r.id === placement.scene && r.kind === 'scene')
      : hasScenes
        ? anchorFor(project, anchorText)
        : null;
    if (hasScenes && !anchor)
      return ask(
        'Which scene should this connect to? Select it in Story & Rules or include its exact title.',
        '要連接哪一幕？請在故事與規則選取場景或寫出完整名稱。',
      );
    const position = placement
      ? placement.position
      : !anchor
        ? 'first'
        : /\bbefore\b|之前|前插|前(?:新增|加入|建立)/i.test(command)
          ? 'before'
          : /\b(?:branch|optional)\b|分支|支線/i.test(command)
            ? 'branch'
            : 'after';
    const ending = anchor?.state === 'ending' && position === 'after';
    if (position === 'branch' && anchor?.state === 'ending')
      return ask(
        'This is an ending. Should I insert the branch before it or continue after it?',
        '這一幕是結局。要在結局前加入分支，還是在結局後延續故事？',
      );
    const temple = /temple|shrine|神殿|鳥居|寺|神社/i.test(prompt + ' ' + (anchor?.title ?? ''));
    const label =
      placement?.title ||
      title ||
      (temple ? say('Inside the temple', '神殿內部') : say('New scene', '新場景'));
    if (known(label))
      return ask('That scene already exists. Choose a new scene name.', '這個場景已經存在。請另選場景名稱。');
    const sample = temple && !title && !placement;
    const draftAction = say('Explore ', '探索') + label + say('.', '。');
    const action = sample
      ? say('Step inside and inspect the offering altar.', '走進神殿，查看供桌。')
      : draftAction;
    const outcome = sample
      ? say('The light reaches the altar.', '燈光照亮供桌。')
      : say('Confirm the outcome in the walkthrough.', '試走時確認結果。');
    const transition = sample ? say('Enter the temple', '走進神殿') : label;
    const ops = [
      {
        tool: 'scene',
        position,
        anchor: anchor?.id ?? null,
        board: project.board ?? null,
        title: label,
        kind: 'explore',
        action,
        intent: sample ? say('A quiet pause after the crossing.', '過橋後靜下來的一刻。') : '',
        outcome,
        transition,
      },
    ];
    if (!/\bonly\b|just the scene|只要|僅/i.test(command)) {
      ops.push({
        tool: 'asset',
        kind: 'image',
        title: label + say(' · Environment', ' · 環境'),
        scene: '@new',
        brief: label + '. ' + action + ' ' + outcome,
      });
      ops.push({
        tool: 'task',
        title: say('Playtest ', '試走 ') + label,
        note: prompt.slice(0, 1500),
        criteria: say(
          'Reach the new scene from the start and verify its exit or ending.',
          '從起點到達新場景，確認出口或結局。',
        ),
        subject: '@new',
      });
    }
    return {
      decision: 'project',
      reply:
        say('Connect ', '連接 ') +
        [anchor?.title, label].filter(Boolean).join(position === 'before' ? ' ← ' : ' → ') +
        (ending
          ? say(
              '. Move the ending to the new scene so the route remains playable.',
              '。將結局移到新場景，確保可以繼續試走。',
            )
          : ''),
      operations: ops,
      checks: [say('Walk the route in Story & Rules.', '在故事與規則試走路線。')],
    };
  }
  if (subject) {
    const task = /task|任務/i.test(subject);
    const label = title || (task && prompt.match(/\btask\s+to\s+(.{1,130}?)[.!]?$/i)?.[1]);
    if (label) {
      const linked = /scene|room|場景|房間|场景/i.test(command)
        ? (anchorFor(project, anchorText)?.id ?? null)
        : null;
      const op = task
        ? { tool: 'task', title: label, note: prompt, criteria: '', subject: linked }
        : /asset|model|image|素材|模型/i.test(subject)
          ? {
              tool: 'asset',
              kind: /model|3d|模型/i.test(command)
                ? 'model'
                : /sprite|精靈圖/i.test(command)
                  ? 'sprite'
                  : /audio|sound|音訊|音效/i.test(command)
                    ? 'audio'
                    : 'image',
              title: label,
              brief: prompt,
              scene: linked,
            }
          : /section|bible|段落/i.test(subject)
            ? { tool: 'section', title: label, text: prompt }
            : /card|圖卡/i.test(subject) && project.board
              ? { tool: 'card', board: project.board, from: null, title: label, text: prompt }
              : null;
      if (op) return { decision: 'project', reply: label, checks: [], operations: [op] };
    }
  }
  const reference = guidanceAnswer(context.guidance, zh);
  if (reference) return { decision: 'answer', operations: null, checks: [], reply:
    say('Relevant project guidance. No edits were made.', '相關的專案指引。未有修改。') + '\n\n' + reference };
  return ask(
    'This offline planner can add scenes or named cards, tasks, assets and Bible sections. Try “Add a scene after the temple” or choose Codex for other requests.',
    '離線規劃可新增場景，或加上指定名稱的卡片、任務、素材和設計段落。可試「在神殿後加一幕」，其他要求可選用 Codex。',
  );
}
