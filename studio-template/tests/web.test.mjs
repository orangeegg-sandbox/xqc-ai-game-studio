import assert from 'node:assert/strict';
import test from 'node:test';
import { web } from '../library/web.mjs';

const root = 'skills/modern-web-guidance/guides/';

test('reads guide metadata while keeping full Markdown literal and excluding tools', () => {
  const path = root + 'ui-behaviors/2d-panning.md';
  const body =
    '\uFEFF# Panning\r\n\r\n## Overview\r\n\r\nPan in **two**\r\ndirections.\r\n\r\n<div>Example</div>\r\n';
  const files = new Map([
    ['skills/modern-web-guidance/SKILL.md', '# Skill\nInstructions'],
    [root + 'css/SKILL.md', '# Skill\nInstructions'],
    [root + 'css/tool.mjs', 'ignored'],
    ['README.md', 'unrelated'],
    [path, body],
  ]);
  assert.deepEqual(web(files), [
    {
      id: 'ui-behaviors/2d-panning',
      title: 'Panning',
      category: 'ui-behaviors',
      summary: 'Pan in two directions.',
      body,
      path,
    },
  ]);
});

test('keeps a stable source for duplicate guides and preserves unique text with the same title', () => {
  const body = '# Language Model\n\n' + 'Sample text. '.repeat(40);
  const files = new Map([
    [root + 'built-in-ai/prompt-api.md', body],
    [root + 'js/model.md', '# Language Model\n\nOther guidance.'],
    [root + 'built-in-ai/language-model.md', body],
  ]);
  const results = web(files);
  assert.deepEqual(
    results.map((g) => g.id),
    ['built-in-ai/language-model', 'js/model'],
  );
  assert.equal(results[0].summary.length, 240);
  assert.equal(results[0].body, body);
  assert.deepEqual(web(new Map([...files].reverse())), results);
});

test('summarizes the first section after a numbered table of contents', () => {
  const body =
    '# HTML\n\n## Table of Contents\n\n1. Structure\n2. Forms\n\n## Structure\n\n- **DO** use semantic HTML.';
  assert.equal(web(new Map([[root + 'html/html.md', body]]))[0].summary, 'DO use semantic HTML.');
});

test('rejects missing, malformed and misnamed guide data', () => {
  assert.throws(() => web({}), TypeError);
  assert.throws(() => web(new Map()), /No Modern Web Guidance/);
  for (const path of ['css/../forms.md', 'forms.md', 'css/Bad name.md', 'css/nested/file.md']) {
    assert.throws(() => web(new Map([[root + path, '# Sample\n\nA guide.']])), /path/);
  }
  for (const body of [
    null,
    '',
    'No title',
    '# Heading only',
    '# Title\n## Only a heading',
    '# Title\n\nBad\0text',
  ]) {
    assert.throws(() => web(new Map([[root + 'css/sample.md', body]])), /guide/);
  }
});
