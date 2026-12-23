import { useText } from '../language';
import { useEffect, useState } from 'react';
import App from '../App';
import { api, message, projectPath, type Project } from './api';
import { useWorkspace } from './workspace';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource-variable/noto-sans-tc';
import './studio.css';

function LocalStudio({ initial }: { initial: Project }) {
  const local = useWorkspace(initial);
  return <App local={local} />;
}

export function Studio() {
  const ui = useText();
  const [key] = useState(() => new URLSearchParams(location.search).get('project'));
  const [project, load] = useState<Project>();
  const [error, fail] = useState('');
  useEffect(() => {
    if (!key) return;
    if (!/^[a-f0-9-]{36}$/.test(key)) {
      fail(ui('Project not found.'));
      return;
    }
    let active = true;
    api<Project>(projectPath(key))
      .then((p) => {
        if (active) load(p);
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [key]);
  if (project) return <LocalStudio initial={project} />;
  if (key && !error)
    return (
      <div className="h-full grid place-items-center text-xs" role="status">
        {ui('Opening Studio…')}
      </div>
    );
  return <App startupError={error} />;
}
