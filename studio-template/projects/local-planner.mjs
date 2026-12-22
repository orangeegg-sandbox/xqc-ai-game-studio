// An explicitly selected, deterministic offline planner. It never calls a model.
// Unrecognised requests are clarification prompts, not guesses at a target.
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
  const focused = scenes.find((r) => project.selected.includes(r.id));
  return focused ?? (scenes.length === 1 ? scenes[0] : null);
}
export function localPlan({ prompt, context, placement }) {
  const project = context.project;
  const zh = isZh(prompt),
    say = (en, tc) => (zh ? tc : en);
  const ask = (en, tc) => ({ decision: 'clarify', reply: say(en, tc), checks: [], operations: null });
  if (!project) return ask('Choose Project to plan across tabs.', '選擇「企劃」即可跨分頁規劃。');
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
        /\b(?:scene|chapter|branch|task|asset|model|image|section|bible|card)\b|場景|场景|分支|一幕|任務|素材|模型|段落|圖卡/i,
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
  if (!placement && names.length > 1)
    return ask('Choose one new name at a time.', '請每次只指定一個新名稱。');
  if (placement || (subject && /scene|chapter|branch|場景|场景|分支|一幕/i.test(subject))) {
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
      const linked = /scene|場景|场景/i.test(command) ? (anchorFor(project, anchorText)?.id ?? null) : null;
      const op = task
        ? { tool: 'task', title: label, note: prompt, criteria: '', subject: linked }
        : /asset|model|image|素材|模型/i.test(subject)
          ? {
              tool: 'asset',
              kind: /model|3d|模型/i.test(command) ? 'model' : 'image',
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
  return ask(
    'This offline planner can add scenes or named cards, tasks, assets and Bible sections. Try “Add a scene after the temple” or choose Codex for other requests.',
    '離線規劃可新增場景，或加上指定名稱的卡片、任務、素材和設計段落。可試「在神殿後加一幕」，其他要求可選用 Codex。',
  );
}
