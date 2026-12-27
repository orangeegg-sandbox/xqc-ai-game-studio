import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageEvents, parseEvent } from '../projects/codex.mjs';

function item(tool, id = '1', phase = 'started') {
  return { type: 'item.' + phase, item: { type: 'tool_call', tool, id } };
}
test('Codex Code Mode can wrap one image while normal chat rejects the same tool sequence', () => {
  const receive = imageEvents();
  for (const event of [
    item('exec'),
    item('image_generation', '2'),
    item('image_generation', '2', 'completed'),
    item('exec', '1', 'completed'),
  ]) {
    assert.equal(receive(event), true);
    if (event.type === 'item.started') assert.throws(() => parseEvent(JSON.stringify(event), () => {}));
  }
  assert.throws(() => receive(item('image_generation', '3')));
  assert.throws(() => receive(item('exec', '4')));
});
test('image handling preserves legacy image events, blocks duplicate starts, unrelated calls and mismatched IDs', () => {
  const legacy = imageEvents();
  assert.ok(legacy({ type: 'item.started', item: { type: 'imageGeneration', id: '2' } }));
  assert.ok(legacy({ type: 'item.completed', item: { type: 'imageGeneration', id: '2' } }));
  assert.throws(() => legacy(item('image_generation', 'new')));
  const receive = imageEvents();
  assert.throws(() => receive(item('wait')));
  assert.ok(receive(item('exec')));
  assert.throws(() => receive(item('image_generation', '1', 'completed')));
  assert.ok(receive(item('image_generation', '3')));
  assert.throws(() => receive(item('image_generation', '3')));
  assert.ok(receive(item('wait', '4')));
  for (const event of [
    { type: 'item.started', item: { type: 'command_execution' } },
    item('shell'),
    item('exec_command'),
    item('mcp_tool_call'),
    item('web_search'),
  ]) {
    assert.equal(receive(event), false);
    assert.throws(() => parseEvent(JSON.stringify(event), () => {}));
  }
});
