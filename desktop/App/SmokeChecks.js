// Embedded in the native --smoke harness only. All navigation happens in
// disposable WebViews served by the actual installed app and the guest bundle.
(() => {
  const assert = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const wait = async (label, lookup) => {
    const end = Date.now() + 16000;
    while (Date.now() < end) {
      const el = lookup();
      if (el) return el;
      await new Promise((r) => setTimeout(r, 70));
    }
    throw Error('Missing desktop control: ' + label);
  };
  const find = (selector) => document.querySelector(selector);
  const header = 'header.studio-top ';
  const button = (text, root = document) =>
    Array.from(root?.querySelectorAll('button') ?? []).find(
      (b) =>
        !b.disabled &&
        (b.getAttribute('aria-label') === text ||
          b.innerText.trim() === text ||
          Array.from(b.children).some((s) => s.textContent.trim() === text)),
    );
  const click = async (text, scope) =>
    (await wait(text, () => button(text, scope ? find(scope) : document))).click();
  const label = 'Lantern study';
  async function local() {
    const headers = { 'X-Studio-Client': 'local' };
    async function raw(path, data) {
      const response = await fetch('/api/studio/' + path, {
        headers: { ...headers, 'Content-Type': data instanceof Blob ? data.type : 'application/json' },
        method: data === undefined ? 'GET' : 'POST',
        body: data instanceof Blob ? data : JSON.stringify(data),
        redirect: 'error',
      });
      assert(response.ok, path.split('/').at(-1) + ' HTTP ' + response.status);
      return response;
    }
    const api = (path, data) => raw(path, data).then((r) => r.json());
    headers['X-Studio-Session'] = (await api('session')).token;
    return { api, raw };
  }

  async function prepare(project) {
    const { api, raw } = await local();
    const route = 'projects/' + project;
    const versions = (action) => api(route + '/versions', action);
    const assets = (action, payload) => api(route + '/assets/' + action, payload);
    for (const path of [
      '/assets/studio-office.jpg',
      '/teahouse-study.png',
      '/assets/last-lantern/concept-keyframe.webp',
    ]) {
      const response = await fetch(path);
      assert(
        response.ok && response.headers.get('content-type').startsWith('image/'),
        'Missing bundled image ' + path,
      );
      const blob = await response.blob();
      assert(blob.size > 500, 'Empty preview ' + path);
    }
    let item = await api(route);
    const save = async () => {
      await api(route, { revision: item.revision, plan: item.plan });
      item = await api(route);
    };
    if (!item.plan.assets?.length) {
      const image = document.createElement('canvas');
      image.width = 16;
      image.height = 24;
      const draw = image.getContext('2d');
      draw.fillStyle = '#bb5126';
      draw.fillRect(3, 3, 10, 16);
      draw.clearRect(7, 3, 2, 7);
      const png = await new Promise((ok) => image.toBlob(ok, 'image/png'));
      const upload = await api(route + '/images', png);
      const ref = {
        id: crypto.randomUUID(),
        name: 'Lantern silhouette',
        created: Date.now(),
        source: 'manual',
        format: 'png',
        prompt: '',
        credit: '',
        blob: upload.blob,
      };
      item.plan.assets = ['image', 'sprite', 'model'].map((kind) => ({
        id: crypto.randomUUID(),
        name: 'Lantern ' + kind,
        kind,
        brief: 'Market gate',
        scenes: [],
        sections: [],
        versions: kind === 'image' ? [ref] : [],
        selected: null,
      }));
      await save();
      await versions({ action: 'save', label, revision: item.revision });
      const [source, sprite, model] = item.plan.assets;
      for (const asset of [sprite, model]) {
        const result = await assets('pixels', {
          revision: item.revision,
          asset: asset.id,
          includeImage: false,
          useColors: false,
          side: 48,
          depth: 12,
          source: { asset: source.id, version: ref.id },
        });
        assert(result.source === 'local' && result.reference === ref.blob, 'Pixel worker lost its reference');
        asset.versions.push({
          id: crypto.randomUUID(),
          name: asset.name,
          created: Date.now(),
          source: result.source,
          format: asset.kind === 'model' ? 'glb' : 'png',
          blob: result.blob,
          reference: ref.blob,
          prompt: result.prompt,
          credit: '',
        });
      }
      await save();
    }
    const { versions: history } = await versions({ action: 'list' });
    assert(history.length === 1 && history[0].label === label, 'Named version did not survive');
    const before = await versions({ action: 'read', id: history[0].id });
    assert(
      before.plan.assets[1].versions.length === 0 && before.plan.assets[2].versions.length === 0,
      'Conversion modified the saved version',
    );
    const [, sprite, model] = item.plan.assets;
    const inspect = (asset) =>
      assets('inspect', {
        revision: item.revision,
        asset: asset.id,
        version: asset.versions[0].id,
      });
    const pic = await inspect(sprite),
      mesh = await inspect(model);
    assert(
      pic.width === 32 && pic.height === 48 && mesh.triangles > 0 && mesh.textures === 1,
      'Pixel or mesh dimensions are wrong',
    );
    assert(
      sprite.selected === null && model.selected === null,
      'Generated candidates were selected automatically',
    );
    const png = await (await raw(route + '/images/' + sprite.versions[0].blob)).blob();
    const bitmap = await createImageBitmap(png);
    assert(bitmap.width === 32 && bitmap.height === 48, 'PNG did not decode');
    bitmap.close();
    const glb = new DataView(await (await raw(route + '/models/' + model.versions[0].blob)).arrayBuffer());
    assert(
      glb.getUint32(0, true) === 0x46546c67 &&
        glb.getUint32(4, true) === 2 &&
        glb.getUint32(8, true) === glb.byteLength,
      'Invalid GLB response',
    );
    return { sprite: pic.width + 'x' + pic.height, triangles: mesh.triangles, versions: history.length };
  }

  async function chatPanel(guest = false) {
    await click('Studio chat', header);
    const box = await wait('chat editor', () => find('.ct-draft [role=textbox]'));
    await wait('chat focus', () => document.activeElement === box);
    const draft = guest ? 'Shared draft' : 'Notes on the boarding bell';
    // Exercise the native editor input path without a provider call.
    const again = !guest && localStorage.getItem('test:expects-draft') === '1';
    if (again) {
      assert(box.textContent === draft, 'The private desktop draft did not survive restart');
      await wait('restored attachment', () => button('Remove attachment · bell.md'));
    } else {
      assert(!box.textContent, 'Another editor’s draft was loaded');
      assert(document.execCommand('insertText', false, draft), 'Could not type into the composer');
      if (!guest) {
        const files = new DataTransfer();
        files.items.add(new File(['Flash on frame 3.'], 'bell.md', { type: 'text/markdown' }));
        const input = find('.sf-chat input[type=file]');
        input.files = files.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await wait('draft attachment', () => button('Remove attachment · bell.md'));
        localStorage.setItem('test:expects-draft','1');
      }
    }
    const grip = await wait('chat resize handle', () => find('[aria-label="Resize Studio chat"]'));
    const maximum = Number(grip.getAttribute('aria-valuemax'));
    if (innerWidth >= 1000) assert(maximum > 520, 'Chat still has the old fixed width limit');
    if (again) {
      const saved = Number(localStorage.getItem('test:chat-width'));
      await wait('restored dock width', () => find('.project-chat').offsetWidth === Math.min(maximum, saved));
    }
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    await wait('expanded Chat', () => find('.project-chat').offsetWidth === maximum);
    assert(box === find('.ct-draft [role=textbox]'), 'Expanding Chat remounted the composer');
    if (!guest) localStorage.setItem('test:chat-width', String(maximum));
    await click('Maximize chat', '.sf-chat');
    const panel = await wait('maximized chat', () => find('.ct-window[data-maximized=true]'));
    const bounds = panel.getBoundingClientRect();
    assert(bounds.left === 0 && bounds.top === 0 &&
      Math.abs(innerWidth - bounds.width) < 1 && Math.abs(innerHeight - bounds.height) < 1,
      'Maximized Chat does not fill the application');
    assert(find('header.studio-top').inert, 'Hidden workspace can still take focus');
    if (guest) {
      await wait('offline shared chat', () => find('.sf-chat')?.innerText.includes('Local planner only'));
      assert(!find('.ch-rail, .sf-chat [aria-label="Chat history"]'), 'Guest opened host history');
    } else if (innerWidth >= 830) {
      await wait('history search', () => find('.ch-rail input[type=search]'));
    }
    if (guest) {
      assert(!button('Open Chat in a separate window'), 'A shared editor opened a private window');
      await click('Restore chat to side', '.sf-chat');
    } else {
      await click('Open Chat in a separate window', '.sf-chat');
      await wait('separate chat window', () => box.ownerDocument !== document &&
          box.ownerDocument.querySelector('[data-detached=true]'));
      const other = box.ownerDocument;
      assert(!find('.sf-chat') && box.textContent === draft, 'Detached desktop draft changed');
      assert(!find('header.studio-top').inert, 'Main editor stayed blocked after detaching');
      (await wait('return Chat to Studio', () => button('Restore chat to side', other))).click();
    }
    await wait('docked chat', () => find('.ct-window[data-maximized=false]'));
    await wait('original dock width', () => find('.project-chat').offsetWidth === maximum);
    assert(box === find('.ct-draft [role=textbox]') && box.textContent === draft,
      'Resizing Chat lost the draft or replaced its editor');
    await click('Close chat', '.sf-chat');
    await wait('workspace focus', () => document.activeElement === find('#studio-chat-toggle'));
  }

  async function workspace() {
    await click('Overview', header);
    await click('Version history', 'dialog[open]');
    const select = await wait('version dropdown', () => find('.vh-root [aria-label="Saved version"]'));
    assert(select.innerText.includes(label), 'Missing snapshot in desktop UI');
    await wait('version comparison', () => find('.vh-root [data-side="after"]'));
    await click('Close', 'dialog:has(.vh-root)');
    await click('Queue', header);
    await click('Close Review Queue');
    await chatPanel();
    for (const [tab, action] of [
      ['Canvas', 'New Board'],
      ['Assets', 'New asset'],
      ['Game UI', 'New screen'],
      ['Animations', 'Open Assets'],
      ['Sounds', 'New sound'],
      ['Tasks', 'New task'],
    ]) {
      await click(tab, header + 'nav');
      await wait(tab, () => button(action));
    }
    await click('Game Bible', header + 'nav');
    await wait('Bible', () => find('article[data-bible] section[data-section-id]'));
  }

  async function host(project) {
    const { api } = await local();
    const item = await api('projects/' + project);
    const state = await api('collaboration', {
      action: 'start',
      project,
      revision: item.revision,
      inviteRole: 'reviewer',
      internet: false,
    });
    assert(
      state.active && !state.internet && !state.guestAI && new URL(state.url).hostname === '127.0.0.1',
      'Room is not local',
    );
    const { code } = await api('collaboration', { action: 'reveal', room: state.id });
    window.dispatchEvent(new Event('focus'));
    await wait('host participants', () => find(header + '[aria-label="Participants"]'));
    return { id: state.id, link: state.url, code };
  }

  async function join(code) {
    assert(
      document.documentElement.hasAttribute('data-studio-guest') &&
        !document.documentElement.hasAttribute('data-studio-desktop'),
      'Incorrect guest shell',
    );
    const inputs = await wait('guest sign-in', () => {
      const form = find('.co-entrance form');
      return form?.querySelectorAll('input').length === 2 && form.querySelectorAll('input');
    });
    for (const [i, text] of ['Offline reviewer', code].entries()) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inputs[i], text);
      inputs[i].dispatchEvent(new Event('input', { bubbles: true }));
    }
    await click('Join Studio');
    await wait('reviewer view', () => find('.gr-detail h1')?.textContent === 'Night market');
    assert(!find('header.studio-top'), 'Restricted reader loaded editor');
  }

  async function promote(room) {
    const { api } = await local();
    const state = await api('collaboration');
    const member = state.members.find((m) => m.name === 'Offline reviewer');
    assert(state.id === room && member?.role === 'reviewer', 'Missing reviewer');
    await api('collaboration', { action: 'participant', room, member: member.id, role: 'editor' });
  }

  async function edit() {
    await wait('guest editor', () => find(header + 'nav'));
    await click('Game Bible', header + 'nav');
    await wait('shared document', () => find('article[data-bible] section[data-section-id]'));
    await chatPanel(true);
  }

  async function end(room) {
    const { api } = await local();
    const result = await api('collaboration', { action: 'end', room });
    assert(!result.active, 'Room did not close');
  }

  const checks = { prepare, workspace, host, join, promote, edit, end };
  window.__runSmoke = (key, value) => {
    window.__proof = undefined;
    void checks[key](value).then(
      (result) => {
        window.__proof = { ok: true, result };
      },
      (error) => {
        window.__proof = { ok: false, error: String(error).slice(0, 256) };
      },
    );
    return true;
  };
})();
