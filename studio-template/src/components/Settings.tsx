import {
  Globe2,
  Keyboard,
  FilePenLine,
  Type,
  Moon,
  Sun,
  Plug,
  Library,
  SlidersHorizontal,
  ChevronRight,
  BookOpen,
  ArrowUpRight,
  Users,
} from 'lucide-react';
import { useLanguage } from '../language';
import { Dialog } from '../projects/ui';
import { useProviders } from '../projects/ProviderState';
import { useSharing } from '../projects/Sharing';
import { isGuest } from '../projects/api';
import { DesktopUpdate } from './DesktopUpdate';
import { desktop } from '../projects/desktopBridge';

export function Settings({
  close,
  dark,
  toggle,
  plugins,
  guidance,
  keyboard,
  drafts,
  reading,
  setReading,
}: {
  close: () => void;
  dark: boolean;
  toggle: () => void;
  plugins?: () => void;
  guidance?: () => void;
  keyboard: () => void;
  drafts?: () => void;
  reading:string;
  setReading:(v:string)=>void;
}) {
  const { language, setLanguage, saved, ui } = useLanguage();
  const providers = useProviders();
  const sharing = useSharing();
  return (
    <Dialog title={ui('Studio settings')} close={close}>
      <div className="sf-stack studio-settings">
        <label className="sf-field">
          <span className="sf-line">
            <Globe2 />
            {ui('Interface language')}
          </span>
          <select
            aria-label={ui('Interface language')}
            value={language}
            onChange={(e) => setLanguage(e.target.value === 'zh-Hant' ? 'zh-Hant' : 'en')}
          >
            <option lang="en" value="en">
              English
            </option>
            <option lang="zh-Hant" value="zh-Hant">
              繁體中文
            </option>
          </select>
        </label>
        <div className="sf-line spread" role="group" aria-label={ui('Appearance')}>
          <strong>{ui('Appearance')}</strong>
          <div className="sf-line">
            <button
              type="button"
              className="sf-btn"
              aria-pressed={!dark}
              onClick={() => {
                if (dark) toggle();
              }}
            >
              <Sun />
              {ui('Light')}
            </button>
            <button
              type="button"
              className="sf-btn"
              aria-pressed={dark}
              onClick={() => {
                if (!dark) toggle();
              }}
            >
              <Moon />
              {ui('Dark')}
            </button>
          </div>
        </div>
        <label className="sf-field">
          <span className="sf-line"><Type/>{ui('Reading size')}</span>
          <select value={reading} aria-label={ui('Reading size')} onChange={e=>setReading(e.target.value)}>
            <option value="normal">{ui('Default')}</option>
            <option value="large">{ui('Larger')}</option>
            <option value="larger">{ui('Largest')}</option>
          </select>
        </label>
        <small>
          {ui(desktop ? 'Changes apply to this app. Project content stays in its original language.'
            : 'Changes apply to Studio on this browser. Project content stays in its original language.')}
        </small>
        <button className="sf-btn" onClick={()=>{close();keyboard()}}>
          <Keyboard/>{ui('Keyboard shortcuts')}<ChevronRight className="push"/>
        </button>
        {drafts && <button className="sf-btn" onClick={()=>{close();drafts()}}>
          <FilePenLine/>{ui('Local drafts')}<ChevronRight className="push"/>
        </button>}
        {!providers.localOnly && (
          <button
            className="sf-btn"
            onClick={() => {
              close();
              providers.show(true);
            }}
          >
            <SlidersHorizontal />
            {ui('Providers')}
            <ChevronRight className="push" />
          </button>
        )}
        {guidance && (
          <button className="sf-btn" onClick={() => { close(); guidance(); }}>
            <Library />{ui('Skills & rules')}<ChevronRight className="push" />
          </button>
        )}
        {(plugins || sharing.room) && (
          <button
            className="sf-btn"
            aria-label={ui('Collaboration')}
            onClick={() => {
              close();
              sharing.show(true);
            }}
          >
            <Users />
            {ui('Collaboration')}
            {sharing.room && (
              <small className="push good">
                {ui('Connected')} · {sharing.room.members.length}
              </small>
            )}
            <ChevronRight className={sharing.room ? '' : 'push'} />
          </button>
        )}
        {plugins && (
          <button
            className="sf-btn"
            onClick={() => {
              close();
              plugins();
            }}
          >
            <Plug />
            {ui('Project plugins')}
            <ChevronRight className="push"/>
          </button>
        )}
        <a
          className="sf-btn"
          href={(isGuest ? location.pathname : '/') + '?credits=1'}
          target="_blank"
          rel="noopener noreferrer"
        >
          <BookOpen />
          {ui('Credits and licences')}
          <ArrowUpRight className="push" />
        </a>
        {!isGuest && <DesktopUpdate />}
        {!saved && (
          <small role="alert">
            {ui('Language will reset when you close this page. Browser storage is unavailable.')}
          </small>
        )}
        <div className="sf-line">
          <button type="button" className="sf-btn primary push" onClick={close}>
            {ui('Done')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
