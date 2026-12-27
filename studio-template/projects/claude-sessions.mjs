import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { visibility } from './audience.mjs';
import { digest, directory, readFile, writeAtomic } from './files.mjs';

const record = z.strictObject({ id: z.uuid(), scope: z.string().regex(/^[a-f0-9]{64}$/) });

// Only forget Studio's local pointers. Claude Code owns its transcript files.
export function forgetClaudeSessions(store, projectId) {
  const prefix = z.uuid().parse(projectId) + '-';
  const root = join(store.base, '.claude-links');
  if (!existsSync(root)) return;
  for (const name of readdirSync(directory(root))) {
    if (
      name.startsWith(prefix) &&
      name.endsWith('.json') &&
      z.uuid().safeParse(name.slice(prefix.length, -5)).success
    )
      unlinkSync(join(root, name));
  }
}

// Keep the mapping in Studio's registry, outside imported plans and custom
// project folders. Neither a browser request nor a model can pick a Claude ID.
export function claudeSession(store, job, enabled) {
  const project = z.uuid().parse(job.project);
  const thread = z.uuid().parse(job.thread ?? job.project);
  const registry = join(store.base, '.claude-links');
  if (!enabled && !existsSync(registry)) return;
  const path = join(directory(registry), project + '-' + thread + '.json');
  if (!enabled) {
    if (existsSync(path)) unlinkSync(path);
    return;
  }
  const { plan } = store.get(project);
  const cwd = store.controls(project);
  const scope = digest(
    JSON.stringify([
      project,
      thread,
      cwd,
      [...visibility(plan).hidden].sort(),
      job.context.project?.filter ?? [],
      // Keep native continuation from carrying an old skill, rule or one-turn override forward.
      ...(job.context.guidance ? [job.context.guidance, ...(job.context.guidance.rules.some((r) => r.exception) ? [job.id] : [])] : []),
      // Keep older Smart session IDs stable and isolate expanded project data.
      ...(job.context.project?.access ? ['shared-project'] : []),
    ]),
  );
  let prior;
  if (existsSync(path)) {
    const saved = record.parse(JSON.parse(readFile(path, 1024)));
    if (saved.scope === scope) prior = saved.id;
  }
  const id = prior ?? randomUUID();
  const name = 'Studio · ' + plan.name.replace(/[\x00-\x1f]/g, ' ').slice(0, 54) + ' · ' + id.slice(0, 8);
  return {
    id,
    cwd,
    name,
    resume: !!prior,
    confirm(actual) {
      if (actual !== id) return;
      job.claudeSession = { id, name, continued: !!prior };
      writeAtomic(path, JSON.stringify({ id, scope }));
    },
  };
}
