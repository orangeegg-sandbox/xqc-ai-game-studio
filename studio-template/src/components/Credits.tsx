import { useEffect } from 'react';
import { ArrowUpRight, BookOpen, Compass } from 'lucide-react';
import credits from '../../../CREDITS.md?raw';
import licence from '../../../LICENSE?raw';
import { useLanguage } from '../language';
import { markdownTokens, renderMarkdown } from '../projects/Markdown';
import './credits.css';

const repository = 'https://github.com/orangeegg-sandbox/xqc-ai-game-studio/blob/codex/studio-projects/';
const notices = ['third-party-licenses.txt', 'editor-licenses.txt'];

// The repository page is the source for this view. Serve copies of licence
// texts locally. A source link only contacts GitHub when the reader opens it.
const content = credits.replace(/\]\(([^)]+)\)/g, (link, path: string) => {
  if (path.startsWith('https://')) return link;
  if (path === 'LICENSE') return '](' + location.origin + '/?credits=1#mit)';
  const local = notices.find((name) => path === 'studio-template/public/' + name);
  return '](' + (local ? location.origin + '/' + local : repository + path) + ')';
});
const [intro, ...chapters] = content.replace(/^# .+\r?\n/, '').split(/^## /m);
const sections = chapters.map((chapter) => {
  const [heading, ...body] = chapter.trim().split(/\r?\n/);
  const id = heading.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { id, heading, text: markdownTokens(body.join('\n')) };
});

export default function Credits() {
  const { ui } = useLanguage();
  useEffect(() => {
    document.title = ui('Credits and licences') + ' · Studio';
    try {
      document.documentElement.classList.toggle(
        'studio-dark',
        localStorage.getItem('studio:darkMode') === '1',
      );
    } catch {}
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [ui]);
  return (
    <div className="workbench credits-page">
      <header>
        <div>
          <a href="/?projects=1">
            <Compass />
            Studio
          </a>
          <a
            href="https://github.com/orangeegg-sandbox/xqc-ai-game-studio/tree/codex/studio-projects"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub <ArrowUpRight />
          </a>
        </div>
      </header>
      <main>
        <nav aria-label={ui('On this page')}>
          <strong>
            <BookOpen />
            {ui('On this page')}
          </strong>
          {sections.map(({ id, heading }) => (
            <a key={id} href={'#' + id} lang="en">
              {heading}
            </a>
          ))}
          <a href="#mit">{ui('MIT licence')}</a>
        </nav>
        <article>
          <h1>{ui('Credits and licences')}</h1>
          <div className="credits-intro" lang="en">
            {renderMarkdown(markdownTokens(intro))}
          </div>
          <div className="credits-links">
            <a href="#mit">{ui('MIT licence')}</a>
            <a href="/third-party-licenses.txt" target="_blank" rel="noopener noreferrer">
              {ui('Runtime notices')} <ArrowUpRight />
            </a>
            <a href="/editor-licenses.txt" target="_blank" rel="noopener noreferrer">
              {ui('Editor and fonts')} <ArrowUpRight />
            </a>
          </div>
          {sections.map(({ id, heading, text }) => (
            <section key={id} id={id} tabIndex={-1} lang="en">
              <h2>{heading}</h2>
              {renderMarkdown(text)}
            </section>
          ))}
          <section id="mit" tabIndex={-1}>
            <h2>{ui('MIT licence')}</h2>
            <pre lang="en">{licence.trim()}</pre>
          </section>
        </article>
      </main>
    </div>
  );
}
