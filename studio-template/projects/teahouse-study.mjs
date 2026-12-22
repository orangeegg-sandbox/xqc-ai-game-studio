// Validated once with the isolated Studio Codex adapter. The reference is
// authored locally by scripts/render-teahouse.mjs. Reusing it is offline.
export const studyHash = '246c63012fcaf68329f264c371a915a942b4339ab5628b433100339070a2c91e';
export const teahouseStudy = {
  reply:
    'Reference A uses dark cedar panels with amber trim, a grouped quest tracker at upper left, circular controls at upper right, key hints at lower left and a cream action prompt centered near the bottom. The draft will use the four existing layers, preserve all Chinese text and avoid duplicate controls. Scale estimates are in 5% increments. The ornate lantern emblem, fine gold borders, circular button artwork and contrasting cream prompt need custom styling beyond the available settings. The cedar theme applies across all screens.',
  checks: [
    'Compare the quest tracker’s width and two-line text hierarchy with reference A.',
    'Check that all three existing controls remain grouped at upper right.',
    'Verify the key hints and centered action prompt clear the screen edges.',
    'Review other screens affected by the shared cedar theme.',
  ],
  edits: {
    theme: 'cedar',
    accent: null,
    textScale: null,
    positions: [
      {
        id: 'objective',
        x: 1,
        y: 1,
        scale: 105,
      },
      {
        id: 'tools',
        x: 99,
        y: 1,
        scale: 100,
      },
      {
        id: 'hint',
        x: 1,
        y: 99,
        scale: 100,
      },
      {
        id: 'action',
        x: 50,
        y: 97,
        scale: 105,
      },
    ],
    copy: [],
    add: [],
  },
};
