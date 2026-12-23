import { z } from 'zod';

export const agents = z.enum(['codex', 'claude', 'agy', 'deepseek', 'local']);
export const agentNames = {
  codex: 'Codex',
  claude: 'Claude Code',
  agy: 'Antigravity (AGY)',
  deepseek: 'DeepSeek',
  local: 'Local planner',
};
export const effort = z.enum([
  'default',
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
  'ultra',
]);
export const modelId = z
  .string()
  .max(90)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/);
export const choice = z.strictObject({ model: modelId, effort });
export const standardEfforts = ['default', 'low', 'medium', 'high'];
export const chatDefault = (provider) => ({
  model: provider === 'deepseek' ? 'deepseek-flash' : 'default',
  effort: provider === 'codex' ? 'low' : 'default',
});
export function defaultRow(images = true, efforts = standardEfforts) {
  return { id: 'default', name: 'Default', images, efforts, recommended: 'default' };
}

export const builtInModels = {
  local: [],
  codex: [defaultRow()],
  claude: [
    defaultRow(true, [...standardEfforts, 'xhigh', 'max']),
    ...['opus', 'sonnet', 'haiku', 'fable'].map((id) => ({
      id,
      name: id[0].toUpperCase() + id.slice(1),
      rolling: true,
      images: true,
      efforts:
        id === 'haiku'
          ? ['default']
          : id === 'sonnet'
            ? [...standardEfforts, 'xhigh']
            : [...standardEfforts, 'xhigh', 'max'],
      recommended: 'default',
    })),
  ],
  agy: [defaultRow(false, ['default', 'none', 'low', 'medium', 'high', 'xhigh', 'max'])],
  deepseek: [
    {
      id: 'deepseek-flash',
      name: 'DeepSeek Flash',
      rolling: true,
      images: true,
      efforts: ['default', 'none', 'low', 'high', 'max'],
      recommended: 'high',
    },
    {
      id: 'deepseek-v4-pro',
      name: 'DeepSeek V4 Pro',
      images: false,
      efforts: ['default', 'none', 'low', 'high', 'max'],
      recommended: 'high',
    },
  ],
};

// An exact model ID and its effort must be a pair the provider offered. In
// particular, changing providers must never silently reroute a saved choice.
export function findModel(rows, selection) {
  return rows.find((row) => row.id === selection.model && row.efforts.includes(selection.effort));
}
export function forModel(row, oldEffort) {
  return { model: row.id, effort: row.efforts.includes(oldEffort) ? oldEffort : row.recommended };
}
