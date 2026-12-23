import { execFile, spawn } from 'node:child_process';
import { lstatSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { environment, promptFor, schemaFor } from './codex.mjs';
import { agy, agyAvailable } from './generators.mjs';
import { builtInModels, effort, findModel, modelId } from './chat-models.mjs';
import { requireThat, StudioError } from './files.mjs';
import { readControl } from './cli-control.mjs';
import { claudeUsage, agyUsage } from './usage.mjs';

const claudePath = join(homedir(), '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
const invoke = promisify(execFile);
function env() {
  const { CODEX_HOME, ...rest } = environment();
  return {
    ...rest,
    DISABLE_AUTOUPDATER: '1',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
    CLAUDE_CODE_DISABLE_FEEDBACK_SURVEY: '1',
  };
}
async function info(path, args) {
  const { stdout, stderr } = await invoke(path, args, {
    cwd: tmpdir(),
    timeout: 20000,
    windowsHide: true,
    env: env(),
    maxBuffer: 500000,
  });
  return args[0] === '--help' ? stdout + '\n' + stderr : stdout;
}

const claudeSafe = ['--safe-mode', '--restricted', '--strict-mcp-config', '--tools', '', '--no-chrome'];
// Antigravity accepts session-only permissions. Plan mode by itself permits
// reading local files. Deny each CLI action explicitly, even inside the sandbox.
const agySettings = {
  toolPermission: 'strict',
  permissions: {
    allow: [],
    ask: [],
    deny: ['command', 'read_file', 'write_file', 'read_url', 'execute_url', 'mcp', 'unsandboxed'].map(
      (action) => action + '(*)',
    ),
  },
};

export function agyModels(stdout) {
  const groups = new Map();
  for (const line of stdout.split(/\r?\n/)) {
    const [raw, label] = line.trim().split(/\t+/);
    if (!modelId.safeParse(raw).success || !label || !/^[\p{L}\d ._()+-]{1,80}$/u.test(label)) continue;
    const [, id, level] = raw.match(/^(.+)-(none|low|medium|high|xhigh|max)$/) ?? [null, raw, null];
    if (!modelId.safeParse(id).success || id === 'default' || (groups.size >= 100 && !groups.has(id)))
      continue;
    if (!level) {
      groups.set(id, { id, name: label, images: false, efforts: ['default'], recommended: 'default' });
      continue;
    }
    const group = groups.get(id) ?? {
      id,
      name: label.replace(/\s+\((?:none|low|medium|high|xhigh|max)\)$/i, ''),
      images: false,
      efforts: [],
      recommended: level,
    };
    if (!group.efforts.includes(level)) group.efforts.push(level);
    groups.set(id, group);
  }
  for (const group of groups.values()) {
    group.efforts = effort.options.filter((level) => group.efforts.includes(level));
    group.recommended = group.efforts.includes('default')
      ? 'default'
      : group.efforts.includes('medium')
        ? 'medium'
        : group.efforts[0];
  }
  return [...builtInModels.agy, ...groups.values()];
}

export function cliTurn(id, input, rows = builtInModels[id], session) {
  const model = findModel(rows, input);
  requireThat(
    model && (model.images || !input.images.length),
    'This model cannot use the selected attachments.',
    409,
  );
  const prompt = promptFor(input);
  const schema = JSON.stringify(schemaFor(input.context));
  const stream = ['--input-format', 'stream-json', '--output-format', 'stream-json'];
  if (id === 'agy') {
    // Pass the exact slug from the CLI list. Some families encode effort in
    // that slug. Never send a made-up variant or a contradictory --effort.
    const variant = input.effort !== 'default' && model.id !== 'default';
    const args = [
      ...stream,
      '--mode',
      'plan',
      '--sandbox',
      '--disable-slash-commands',
      '--settings',
      JSON.stringify(agySettings),
      '--log-file',
      'turn.log',
      '--json-schema',
      'answer.json',
    ];
    if (model.id !== 'default') args.push('--model', model.id + (variant ? '-' + input.effort : ''));
    else if (input.effort !== 'default') args.push('--effort', input.effort);
    return { args, schema, message: { event: 'user', message: { content: prompt } } };
  }
  requireThat(id === 'claude', 'Unknown agent.');
  const args = [
    ...claudeSafe,
    '--print',
    ...stream,
    '--verbose',
    ...(session
      ? [
          '--system-prompt-snapshot',
          'off',
          ...(session.resume
            ? ['--resume', session.id]
            : ['--session-id', session.id, '--name', session.name]),
        ]
      : ['--no-session-persistence']),
    '--disable-slash-commands',
    '--permission-mode',
    'dontAsk',
    '--system-prompt',
    'Use only the reference data in this single Studio message. Do not use tools. Return only the requested JSON.',
    '--json-schema',
    schema,
  ];
  if (model.id !== 'default') args.push('--model', model.id);
  if (input.effort !== 'default') args.push('--effort', input.effort);
  const content = [
    { type: 'text', text: prompt },
    ...input.images.map((i) => ({
      type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: i.bytes.toString('base64') },
    })),
  ];
  return { args, message: { type: 'user', message: { role: 'user', content } } };
}

// Consume final structured output only. Reasoning, account details, session
// IDs, usage events and raw provider failures never become chat messages.
export function cliResult(id, e) {
  const toolError = 'Studio blocked a tool request from the chat provider.';
  if (id === 'agy') {
    requireThat(e.step_update?.step_type !== 'tool', toolError, 403);
    if (e.event !== 'result') return;
    requireThat(e.result?.status === 'SUCCESS', 'AGY could not complete this request.', 502);
    return e.result.structured_output ?? JSON.parse(e.result.response);
  }
  if (e.type === 'assistant' && Array.isArray(e.message?.content)) {
    for (const item of e.message.content)
      requireThat(!item.type?.endsWith('tool_use') || item.name === 'StructuredOutput', toolError, 403);
  }
  if (e.type !== 'result') return;
  requireThat(!e.is_error && e.subtype === 'success', 'Claude Code could not complete this request.', 502);
  return e.structured_output ?? JSON.parse(e.result);
}
async function runCLI(id, exe, rows, input, { signal, emit, reportModel, nativeClaude }) {
  signal.throwIfAborted();
  const session = id === 'claude' ? nativeClaude : undefined;
  const { args, message, schema } = cliTurn(id, input, rows, session);
  const temporary = session ? undefined : mkdtempSync(join(tmpdir(), 'studio-' + id + '-'));
  const root = session?.cwd ?? temporary;
  const name = id === 'agy' ? 'AGY' : 'Claude Code';
  try {
    if (schema) writeFileSync(join(root, 'answer.json'), schema, { flag: 'wx', mode: 0o600 });
    const child = spawn(exe, args, {
      cwd: root,
      windowsHide: true,
      env: env(),
      shell: false,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const closed = new Promise((resolve) => {
      child.once('error', () => resolve(null));
      child.once('close', (code) => resolve(code));
    });
    const stop = () => {
      if (child.exitCode === null) child.kill();
    };
    const timer = setTimeout(stop, 600000);
    signal.addEventListener('abort', stop, { once: true });
    child.stdin.on('error', () => {});
    try {
      emit('turn', 'Analyzing the selected context');
      child.stdin.end(JSON.stringify(message) + '\n', 'utf8');
      let savedSession,
        length = 0,
        result;
      for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
        signal.throwIfAborted();
        length += line.length;
        requireThat(length < 3500000, 'Agent response too large.', 502);
        if (!line.trim()) continue;
        const packet = JSON.parse(line);
        if (id === 'claude' && packet.type === 'assistant') reportModel?.(packet.message?.model);
        if (id === 'agy' && packet.event === 'init') reportModel?.(packet.init?.model);
        const final = cliResult(id, packet);
        if (final !== undefined) {
          requireThat(!result, 'Unexpected additional agent response.', 502);
          result = final;
          if (session) savedSession = packet.session_id;
        }
      }
      const code = await closed;
      signal.throwIfAborted();
      requireThat(
        code === 0 && result,
        name + ' did not return a complete reply. Check the sign-in and model.',
        502,
      );
      if (session) session.confirm(savedSession);
      return result;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      stop();
      await closed;
    }
  } catch (e) {
    if (e instanceof StudioError) throw e;
    throw new StudioError(name + ' did not return a complete reply. Check the sign-in and model.', 502);
  } finally {
    if (temporary) rmSync(temporary, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

// This SDK control message requests the model list without submitting a user turn.
export function claudeModels(entries) {
  const rows = new Map();
  for (const entry of Array.isArray(entries) ? entries.slice(0, 100) : []) {
    const full = entry?.resolvedModel;
    if (!modelId.safeParse(full).success) continue;
    const parts = full.match(/^claude-(opus|sonnet|fable|haiku)-(\d+)-(\d+)(?:-(\d{8}))?$/);
    if (!parts) continue;
    const [, family, major, minor, date] = parts;
    const name =
      family[0].toUpperCase() + family.slice(1) + ' ' + major + '.' + minor + (date ? ' · ' + date : '');
    const levels =
      Array.isArray(entry.supportedEffortLevels) && entry.supportsEffort !== false
        ? entry.supportedEffortLevels
        : [];
    const efforts = effort.options.filter((k) => k === 'default' || levels.includes(k));
    const row = { id: full, name, efforts, images: true, recommended: 'default' };
    if (entry.value === 'default') rows.set('default', { ...row, id: 'default', resolved: full });
    if (entry.value === family) row.alias = family;
    if (!rows.has(full) || row.alias) rows.set(full, row);
  }
  return rows.size
    ? [
        rows.get('default') ?? builtInModels.claude[0],
        ...[...rows.values()].filter((row) => row.id !== 'default'),
      ]
    : builtInModels.claude;
}
function readClaudeControl(usage = false) {
  const request = (subtype) => ({
    type: 'control_request',
    request_id: 'studio-' + subtype,
    request: subtype === 'get_usage' ? { subtype, skip_behaviors: true } : { subtype },
  });
  const args = [
    ...claudeSafe,
    '--no-session-persistence',
    '--disable-slash-commands',
    '--print',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    '--permission-mode',
    'dontAsk',
  ];
  let expected = 'studio-initialize';
  const environment = env();
  // Claude classifies its plan lookup as nonessential traffic. Keep updates,
  // telemetry, crash reports and feature flags off for this metadata read.
  // Respect an explicit host opt-out even if it makes usage unavailable.
  if (usage && !process.env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC) {
    delete environment.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC;
    environment.DISABLE_TELEMETRY = '1';
    environment.DISABLE_ERROR_REPORTING = '1';
    environment.CLAUDE_CODE_DISABLE_FEATURE_FLAGS = '1';
  }
  return readControl(claudePath, args, environment, request('initialize'), (packet, write) => {
    if (packet.type !== 'control_response' || packet.response?.request_id !== expected) return;
    const data = packet.response.response;
    if (packet.response.subtype !== 'success' || !data) throw Error('Claude control unavailable.');
    if (!usage) return claudeModels(data.models);
    if (expected === 'studio-initialize') {
      // get_usage is a control request, never a /usage chat prompt. Skip the
      // optional local transcript scan and discard all session cost data.
      expected = 'studio-get_usage';
      write(request('get_usage'));
      return;
    }
    return claudeUsage(data);
  });
}
let claudeRows = builtInModels.claude,
  pendingCatalog;

export const claude = {
  id: 'claude',
  models: () => claudeRows,
  async discover() {
    if (!claude.available()) return builtInModels.claude;
    pendingCatalog ??= readClaudeControl()
      .then((rows) => (claudeRows = rows))
      .catch(() => claudeRows)
      .finally(() => {
        pendingCatalog = undefined;
      });
    return pendingCatalog;
  },
  available: () => lstatSync(claudePath, { throwIfNoEntry: false })?.isFile() === true,
  usage: () => readClaudeControl(true),
  async check() {
    requireThat(claude.available(), 'Claude Code is not installed.', 503);
    try {
      const help = await info(claudePath, ['--help']);
      requireThat(
        [
          '--safe-mode',
          '--restricted',
          '--strict-mcp-config',
          '--disable-slash-commands',
          '--tools',
          '--no-session-persistence',
          '--session-id',
          '--system-prompt-snapshot',
          '--resume',
          '--name',
          '--input-format',
          '--json-schema',
          '--effort',
        ].every((s) => help.includes(s)),
        'Update Claude Code to use isolated chat.',
        503,
      );
      const login = JSON.parse(await info(claudePath, [...claudeSafe, 'auth', 'status', '--json']));
      requireThat(
        login.loggedIn && login.authMethod === 'claude.ai' && login.apiProvider === 'firstParty',
        'Sign in to Claude Code with your Claude account.',
        403,
      );
      const version = (await info(claudePath, ['--version'])).match(/\d+\.\d+\.\d+/)?.[0] ?? '';
      return {
        name: 'Claude Code',
        version: 'Claude Code ' + version,
        images: true,
        transport: 'print-json',
      };
    } catch (e) {
      if (e instanceof StudioError) throw e;
      throw new StudioError('Sign in to Claude Code with your Claude account.', 503);
    }
  },
  run: (input, control) => runCLI('claude', claudePath, claudeRows, input, control),
};

export function antigravity() {
  let rows = builtInModels.agy;
  return {
    id: 'agy',
    available: agyAvailable,
    async usage() {
      // Older AGY versions may treat an unknown subcommand as input.
      if (!/^\s*usage\s+/m.test(await info(agy, ['--help']))) return;
      return agyUsage(JSON.parse(await info(agy, ['usage', '--json'])));
    },
    models: () => rows,
    async discover() {
      requireThat(agyAvailable(), 'AGY is not installed.', 503);
      try {
        const listed = agyModels(await info(agy, ['models']));
        requireThat(listed.length > 1, 'Sign in to AGY to list your models.', 503);
        rows = listed;
        return rows;
      } catch {
        throw new StudioError('Sign in to AGY to list your models.', 503);
      }
    },
    async check() {
      requireThat(agyAvailable(), 'AGY is not installed.', 503);
      try {
        const help = await info(agy, ['--help']);
        requireThat(
          [
            '--input-format',
            '--output-format',
            '--sandbox',
            '--settings',
            '--json-schema',
            '--disable-slash-commands',
            '--mode',
            '--effort',
          ].every((v) => help.includes(v)),
          'Update AGY to use isolated chat.',
          503,
        );
        if (rows.length === 1) await this.discover();
        return { name: 'AGY', version: 'Antigravity CLI', images: false, transport: 'stream-json' };
      } catch (e) {
        if (e instanceof StudioError) throw e;
        throw new StudioError('Sign in to AGY to list your models.', 503);
      }
    },
    run: (input, control) => runCLI('agy', agy, rows, input, control),
  };
}
