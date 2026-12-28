import { boardPath } from '../../projects/board-data.mjs';
import { tagQuery, tagsOf } from '../../projects/tags.mjs';
import { TagFilter, TagPills } from '../projects/DesignTags';
import { objectInfo, sectionText, resolvedFeature } from '../../projects/objects.mjs';
import { screens, screenInfo } from '../../projects/hud-screens.mjs';
import { events } from '../../projects/hotaru-audio.mjs';
import { soundInfo } from '../../projects/sounds.mjs';
import { useText } from '../language';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Archive,
  Link2,
  ExternalLink,
  FilePenLine,
  FolderOpen,
  Keyboard,
  Library,
  Maximize2,
  MessageSquare,
  Settings,
  Layers,
  Box,
  Kanban,
  Music,
  X,
  ArrowRight,
  Compass,
  BookOpen,
  LayoutGrid,
  GitBranch,
  Film,
  Moon,
  Sun,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import type { GameId } from '../types/studio';
import type { NormalizedStudioDataset } from '../utils/studioAdapters';
import type { StudioTab } from './TopBar';

import type { Workspace } from '../projects/workspace';
import { shortcutNames, useShortcuts, keyboardTitle, type Shortcut } from '../projects/shortcuts';
import './command-palette.css';

interface CommandPaletteProps {
  commands: Partial<Record<Shortcut, () => void>>;
  actionsOnly: boolean;
  link?: () => void;
  local?: Workspace;
  open: boolean;
  onClose: () => void;
  dataset: NormalizedStudioDataset;
  activeGame?: GameId;
  darkMode?: boolean;
  onToggleDarkMode?: () => void;
  onToggleQueue?: () => void;
  onOpenWelcome?: () => void;
  onNavigate: (opts: { game?: GameId; tab: StudioTab; selectId?: string }) => void;
}

interface PaletteItem {
  id: string;
  label: string;
  sublabel: string;
  keywords?: string;
  shortcut?: Shortcut;
  group: 'Go to' | 'Actions' | 'Canvas Zones' | 'Game Bible' | '3D & Assets' | 'Kanban Tasks' | 'Sounds Lab';
  game?: GameId;
  tab?: StudioTab;
  targetId?: string;
  action?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  commands,
  actionsOnly,
  link,
  dataset,
  local,
  activeGame = 'last-lantern',
  darkMode = false,
  onToggleDarkMode,
  onToggleQueue,
  onOpenWelcome,
  onNavigate,
}) => {
  const ui = useText();
  const keys = useShortcuts();
  const modal = useRef<HTMLDialogElement>(null);
  const entry = useRef<HTMLInputElement>(null);
  const [actions, toggleActions] = useState(actionsOnly);
  useEffect(() => {
    const el = modal.current;
    if (!el) return;
    el.showModal();
    entry.current?.focus();
    return () => el.close();
  }, []);
  const [query, setQuery] = useState('');
  const [tag, filterBy] = useState('');
  const selectedTag = local?.plan.tags?.find((t) => t.id === tag);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showAllGames, setShowAllGames] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      filterBy('');
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [
      // Go to (Studio workspaces and Canvas tools)
      {
        id: 'tab-kanban',
        label: local ? ui('Tasks') : ui('Tasks (Kanban & Studio Floor)'),
        sublabel: local
          ? ui('Tasks, linked reviews and acceptance criteria')
          : ui('Live AI team floor, tasks & before/after review'),
        keywords: 'tasks kanban office bots review',
        group: 'Go to',
        tab: 'kanban',
      },
      {
        id: 'tab-canvas',
        label: ui('Canvas (Ideas & Boards)'),
        sublabel: ui('Multi-board whiteboard · Sketch ideas, pick & iterate with AI'),
        keywords: 'canvas whiteboard sketch sticky thariq boards',
        group: 'Go to',
        tab: 'canvas',
      },
      {
        id: 'tab-bible',
        label: 'Game Bible',
        sublabel: ui('Linked multi-doc vault · [[WikiLinks]], WYSIWYG & highlight-to-cite'),
        keywords: 'bible doc plan cite markdown obsidian vault wikilinks',
        group: 'Go to',
        tab: 'bible',
      },
      {
        id: 'tab-gallery',
        label: local ? ui('Assets') : ui('Assets & Character Dossier'),
        sublabel: local ? ui('Asset library') : ui('Browse 3D models, 2D art, Adjust Look & Compare'),
        keywords: 'assets gallery models characters 3d dossier',
        group: 'Go to',
        tab: 'gallery',
      },
      {
        id: 'tab-ui-hud',
        label: local ? ui('Game UI') : ui('Game UI & HUD'),
        sublabel: local
          ? ui(
              local.usesHudEditor
                ? 'Game UI screens and element layers'
                : 'Interface designs from Game Bible',
            )
          : ui('Drag HUD widgets, swipe themes, draw markup'),
        keywords: 'game ui hud menu preview',
        group: 'Go to',
        tab: 'ui-hud',
      },
      {
        id: 'tab-systems',
        label: ui('Flow'),
        sublabel: ui('Canvas'),
        keywords: 'story flow nodes',
        group: 'Go to',
        tab: 'systems',
        targetId: 'story',
      },
      {
        id: 'tab-mocap',
        label: local ? ui('Animations') : ui('Animations & Mocap'),
        sublabel: local
          ? ui('Sprite clips, timing and game preview')
          : ui('4-view mocap, multi-range timeline & character moves'),
        keywords: 'animations mocap timeline sprites moves',
        group: 'Go to',
        tab: 'anim-mocap',
      },
      {
        id: 'tab-sounds',
        label: local ? ui('Sounds') : ui('Sounds Lab'),
        sublabel: local
          ? local.usesSoundMix
            ? ui('Mix, audition and export game sounds')
            : ui('Project audio')
          : ui('Music, SFX, Play over music & Voice Cast'),
        keywords: 'sounds audio music sfx voice',
        group: 'Go to',
        tab: 'sounds',
      },
      // Actions
      {
        id: 'act-theme',
        label: ui(darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'),
        sublabel: ui('Toggle Studio color theme (saved automatically)'),
        keywords: 'dark light theme appearance',
        group: 'Actions',
        action: () => onToggleDarkMode?.(),
      },
      {
        id: 'act-queue',
        label: ui('Open / Toggle Review Queue'),
        sublabel: ui('Dock the Review Queue panel on the right'),
        keywords: 'queue drawer review batch send copy',
        group: 'Actions',
        action: () => onToggleQueue?.(),
      },
      {
        id: 'act-welcome',
        label: ui('Open Welcome & Shortcuts'),
        sublabel: ui('Workspace overview and keyboard shortcuts'),
        keywords: 'welcome help shortcuts start here',
        group: 'Actions',
        action: () => onOpenWelcome?.(),
      },
    ];

    const controls = (
      [
        'focus',
        'maximize',
        'detach',
        'projects',
        'archive',
        'drafts',
        'skills',
        'settings',
        'keyboard',
        'guide',
      ] as const
    )
      .filter((key) => commands[key])
      .map((key): PaletteItem => ({
        id: 'app-' + key,
        label: ui(shortcutNames[key]),
        shortcut: key,
        sublabel:
          key === 'archive'
            ? '.studio.zip'
            : key === 'drafts'
              ? ui('Chat')
              : key === 'skills'
                ? ui('Project Intelligence')
                : '',
        keywords:
          shortcutNames[key] +
          (key === 'archive'
            ? ' export history backup zip'
            : key === 'skills'
              ? ' guidance intelligence rule'
              : key === 'guide'
                ? ' welcome start introduction help onboarding first steps'
                : ''),
        group: 'Actions',
        action: commands[key],
      }));
    if (link)
      controls.push({
        id: 'app-link',
        label: ui('Link current selection'),
        sublabel: ui('Canvas'),
        keywords: 'link reference dependency connect',
        group: 'Actions',
        action: link,
      });
    const actionsAt = out.findIndex((item) => item.group === 'Actions');
    out.splice(actionsAt, 0, ...controls);
    if (local)
      out.splice(
        out.findIndex((item) => item.id === 'act-welcome'),
        1,
      );
    if (local) {
      out.push({
        id: 'rules',
        label: ui('Rules'),
        sublabel: ui('Canvas'),
        keywords: 'mechanics when then',
        group: 'Go to',
        tab: 'systems',
        targetId: 'mechanics',
      });
      out.push(
        {
          id: 'local-overview',
          label: ui('Project overview'),
          sublabel: local.plan.name,
          group: 'Actions',
          action: () => local.showOverview(true),
        },
        {
          id: 'local-review',
          label: ui('Visual Review'),
          sublabel: ui('Compare · Concept and gameplay'),
          group: 'Go to',
          action: () => local.openReview(),
        },
      );
      out.push({
        id: 'world',
        label: ui('World Editor'),
        sublabel: ui('Canvas'),
        keywords: 'map room layout run spawn object',
        group: 'Go to',
        action: () => onNavigate({ tab: 'systems', selectId: 'world' }),
      });
      out.push({
        id: 'intelligence',
        label: ui('Project Intelligence'),
        sublabel: ui('Canvas'),
        keywords: 'checks conflicts scope budget impact decisions dependencies',
        group: 'Go to',
        action: () => onNavigate({ tab: 'systems', selectId: 'intelligence' }),
      });
      for (const s of local.plan.scenes)
        for (const f of s.room?.features ?? [])
          out.push({
            id: f.id,
            label: resolvedFeature(local.plan, f).title || f.kind,
            sublabel: ui('World Editor') + ' · ' + s.title,
            keywords: f.note,
            group: 'Go to',
            tab: 'systems',
            targetId: f.id,
          });
      for (const d of local.plan.intelligence?.decisions ?? []) {
        const v = d.revisions.at(-1)!;
        out.push({
          id: d.id,
          label: v.title,
          sublabel: ui('Design decisions'),
          keywords: v.reason,
          group: 'Go to',
          tab: 'systems',
          targetId: d.id,
        });
      }
      out.push({
        id: 'engine-files',
        label: ui('Engine files'),
        sublabel: ui('Prepare files'),
        group: 'Actions',
        action: () => local.deliveryPanel(true),
      });
      out.push({
        id: 'export-brief',
        label: ui('Export brief'),
        sublabel: ui('Selected text'),
        group: 'Actions',
        action: () => local.openBrief({ ids: [] }),
      });
      for (const b of local.plan.boards) {
        out.push({
          id: b.id,
          label: b.title,
          sublabel: [
            boardPath(local.plan.boards, b.id),
            ...local.plan.sections.filter((s) => b.sections?.includes(s.id)).map((s) => s.title),
          ].join(' · '),
          group: 'Canvas Zones',
          action: () => {
            local.selectBoard(b.id);
            onNavigate({ tab: 'canvas' });
          },
        });
        for (const c of b.cards)
          out.push({
            id: c.id,
            label:
              (c.reference && objectInfo(local.plan, c.reference)?.title) ||
              c.title ||
              c.text.slice(0, 80) ||
              'Card',
            sublabel: boardPath(local.plan.boards, b.id),
            keywords: c.text,
            group: 'Canvas Zones',
            tab: 'canvas',
            targetId: c.id,
          });
      }
      for (const doc of [
        { id: 'overview', title: ui('Overview & Core Loop') },
        ...(local.plan.documents ?? []),
      ])
        out.push({
          id: doc.id,
          label: doc.title,
          sublabel: ui('Documents'),
          group: 'Game Bible',
          tab: 'bible',
          targetId: doc.id,
        });
      for (const s of local.plan.sections)
        out.push({
          id: s.id,
          label: s.title,
          sublabel: [
            'Game Bible',
            ...local.plan.boards.filter((b) => b.sections?.includes(s.id)).map((b) => b.title),
          ].join(' · '),
          keywords: sectionText(s),
          group: 'Game Bible',
          tab: 'bible',
          targetId: s.id,
        });
      for (const s of local.plan.scenes)
        out.push({
          id: s.id,
          label: s.title,
          sublabel: ui('Canvas'),
          keywords: s.action,
          group: 'Go to',
          tab: 'systems',
          targetId: s.id,
        });
      for (const rule of local.plan.rules)
        out.push({
          id: rule.id,
          label: rule.when || ui('Custom Rule'),
          sublabel: ui('Canvas · Rules'),
          keywords: rule.then,
          group: 'Go to',
          tab: 'systems',
          targetId: rule.id,
        });
      for (const task of local.plan.tasks ?? [])
        out.push({
          id: task.id,
          label: task.title || ui('Untitled task'),
          sublabel: ui('Tasks'),
          keywords: task.note + ' ' + task.criteria,
          group: 'Kanban Tasks',
          tab: 'kanban',
          targetId: task.id,
        });
      if (local.usesHudEditor)
        for (const key of screens) {
          const catalog = local.plan.hud?.catalogs?.find((c) => c.screens.includes(key));
          out.push({
            id: 'hud-' + key,
            label: ui(screenInfo[key].name),
            sublabel: [ui('Game UI'), catalog?.name ?? ui(screenInfo[key].area)].join(' · '),
            keywords: key + ' ' + (catalog?.name ?? ''),
            group: 'Go to',
            tab: 'ui-hud',
            targetId: key,
          });
        }
      if (!local.usesHudEditor)
        for (const screen of local.interfaces)
          out.push({
            id: 'interface-' + screen.id,
            label: screen.title,
            sublabel: ui('Game UI'),
            keywords: sectionText(screen),
            group: 'Go to',
            tab: 'ui-hud',
            targetId: screen.id,
          });
      for (const asset of local.plan.assets ?? []) {
        const audio = asset.kind === 'audio' && !local.usesSoundMix;
        out.push({
          id: asset.id,
          label: asset.name,
          sublabel: ui(audio ? 'Sounds' : 'Asset library'),
          keywords: asset.brief,
          group: audio ? 'Sounds Lab' : '3D & Assets',
          tab: audio ? 'sounds' : 'gallery',
          targetId: asset.id,
        });
      }
      for (const actor of local.plan.sprites?.characters ?? []) {
        out.push({
          id: actor.id,
          label: actor.name,
          sublabel: ui('Assets'),
          group: '3D & Assets',
          tab: 'gallery',
          targetId: actor.id,
        });
        out.push({
          id: 'motion-' + actor.id,
          label: actor.name,
          sublabel: ui('Animations'),
          group: '3D & Assets',
          tab: 'anim-mocap',
          targetId: actor.id,
        });
      }
      if (!local.usesSoundMix)
        for (const event of local.plan.creative?.events ?? [])
          out.push({
            id: event.id,
            label: event.name,
            sublabel: ui('Sounds'),
            keywords: 'cue',
            group: 'Sounds Lab',
            tab: 'sounds',
            targetId: event.id,
          });
      for (const clip of local.plan.creative?.clips ?? [])
        out.push({
          id: clip.id,
          label: clip.name,
          sublabel: ui('Animations'),
          keywords: 'clip',
          group: '3D & Assets',
          tab: 'anim-mocap',
          targetId: clip.id,
        });
      if (local.usesSoundMix)
        for (const id of events)
          out.push({
            id: 'sound-' + id,
            label: ui(soundInfo[id].title),
            sublabel: ui('Sounds Lab'),
            keywords: id + ' ' + ui(soundInfo[id].category),
            group: 'Sounds Lab',
            tab: 'sounds',
            targetId: id,
          });
      for (const r of local.plan.reviews)
        out.push({
          id: r.id,
          label: r.name,
          sublabel: ui('Visual Review'),
          group: 'Go to',
          action: () => local.openReview(r.id),
        });
      return out;
    }
    for (const z of dataset.canvasZones) {
      out.push({
        id: `zone-${z.id}`,
        label: z.label,
        sublabel: 'Canvas Zone · The Last Lantern',
        group: 'Canvas Zones',
        game: 'last-lantern',
        tab: 'canvas',
        targetId: z.id,
      });
    }
    for (const sec of dataset.storybook) {
      out.push({
        id: `sb-${sec.id}`,
        label: sec.title,
        sublabel: `${sec.category} · ${sec.origin}`,
        group: 'Game Bible',
        game: 'last-lantern',
        tab: 'bible',
        targetId: sec.id,
      });
    }
    for (const asset of dataset.galleryAssets) {
      out.push({
        id: `asset-${asset.id}`,
        label: asset.name,
        sublabel: `${asset.gameId === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'} · ${asset.qaBadge}`,
        group: '3D & Assets',
        game: asset.gameId,
        tab: 'gallery',
        targetId: asset.id,
      });
    }
    for (const task of dataset.tasks) {
      out.push({
        id: `task-${task.id}`,
        label: task.title.replace(/\s*\(-?\d+(?:\.\d+)?\s*LUFS\)/gi, ''),
        sublabel: `${task.statusBadge} · ${task.gameId === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'}`,
        group: 'Kanban Tasks',
        game: task.gameId,
        tab: 'kanban',
        targetId: task.id,
      });
    }
    for (const snd of dataset.sounds) {
      out.push({
        id: `snd-${snd.id}`,
        label: snd.name,
        sublabel: `${snd.category} · ${snd.gameId === 'last-lantern' ? 'The Last Lantern' : 'Space Hoops'}`,
        group: 'Sounds Lab',
        game: snd.gameId,
        tab: 'sounds',
        targetId: snd.id,
      });
    }
    return out;
  }, [
    dataset,
    local,
    onNavigate,
    darkMode,
    onToggleDarkMode,
    onToggleQueue,
    onOpenWelcome,
    ui,
    commands,
    link,
  ]);

  const onlyCommands = actions || query.startsWith('>');
  const filtered = useMemo(() => {
    const text = query.replace(/^>\s*/, '');
    const search =
      local && !onlyCommands
        ? tagQuery(local.plan, (selectedTag ? '#' + selectedTag.name + ' ' : '') + text)
        : undefined;
    const q: string = (search?.text ?? text).trim().toLowerCase();
    const tokens = q.split(/\s+/);
    const results = items.filter(
      (i) =>
        (!onlyCommands ||
          i.group === 'Actions' ||
          i.id.startsWith('tab-') ||
          ['intelligence', 'rules', 'world', 'local-review'].includes(i.id)) &&
        (showAllGames || !i.game || i.game === activeGame) &&
        (!search || search.matches(i.id)),
    );
    if (!q)
      return onlyCommands
        ? results.sort((a, b) => Number(b.group === 'Actions') - Number(a.group === 'Actions'))
        : search?.tags.length
          ? results
          : results.slice(0, 14);
    return results
      .flatMap((i) => {
        const label = i.label.toLowerCase();
        const body = [label, i.sublabel, i.group, i.keywords].join(' ').toLowerCase();
        if (
          !tokens.every(
            (t) =>
              body.includes(t) ||
              (local &&
                tagsOf(local.plan, i.id).some((tag: { name: string }) => tag.name.toLowerCase().includes(t))),
          )
        )
          return [];
        return [
          {
            i,
            score:
              label === q
                ? 4
                : label.startsWith(q)
                  ? 3
                  : label.includes(q)
                    ? 2
                    : tokens.every((t) => label.includes(t))
                      ? 1
                      : 0,
          },
        ];
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, search?.tags.length ? undefined : 40)
      .map((r) => r.i);
  }, [items, query, activeGame, showAllGames, local, selectedTag, onlyCommands]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, showAllGames, tag, actions]);

  const executeItem = (item: PaletteItem) => {
    if (item.action) {
      item.action();
    } else if (item.tab) {
      onNavigate({
        game: item.game,
        tab: item.tab,
        selectId: item.targetId,
      });
    }
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229 || (e.target as HTMLElement).closest('select,button'))
      return;
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[selectedIndex];
      if (target) executeItem(target);
    }
  };

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${selectedIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!open) return null;

  const renderIcon = (item: PaletteItem) => {
    if (item.group === 'Actions') {
      const icons: Partial<Record<Shortcut, typeof Search>> = {
        focus: MessageSquare,
        maximize: Maximize2,
        detach: ExternalLink,
        projects: FolderOpen,
        archive: Archive,
        drafts: FilePenLine,
        skills: Library,
        settings: Settings,
        keyboard: Keyboard,
        guide: Compass,
      };
      const Icon = item.shortcut && icons[item.shortcut];
      if (Icon) return <Icon />;
      if (item.id === 'app-link') return <Link2 />;
      if (item.id === 'act-theme')
        return darkMode ? (
          <Sun className="w-3.5 h-3.5 text-amber-500" />
        ) : (
          <Moon className="w-3.5 h-3.5 text-indigo-500" />
        );
      if (item.id === 'act-queue') return <ListChecks className="w-3.5 h-3.5 text-rose-500" />;
      return <Sparkles className="w-3.5 h-3.5 text-emerald-500" />;
    }
    if (item.tab === 'bible') return <BookOpen className="w-3.5 h-3.5 text-[#d93870]" />;
    if (item.tab === 'ui-hud') return <LayoutGrid className="w-3.5 h-3.5 text-sky-500" />;
    if (item.tab === 'systems') return <GitBranch className="w-3.5 h-3.5 text-amber-500" />;
    if (item.tab === 'anim-mocap') return <Film className="w-3.5 h-3.5 text-purple-500" />;
    if (item.group === 'Canvas Zones' || item.tab === 'canvas')
      return <Compass className="w-3.5 h-3.5 text-emerald-600" />;
    if (item.group === 'Game Bible') return <Layers className="w-3.5 h-3.5 text-[#d93870]" />;
    if (item.group === '3D & Assets' || item.tab === 'gallery')
      return <Box className="w-3.5 h-3.5 text-indigo-600" />;
    if (item.group === 'Kanban Tasks' || item.tab === 'kanban')
      return <Kanban className="w-3.5 h-3.5 text-orange-600" />;
    return <Music className="w-3.5 h-3.5 text-violet-600" />;
  };

  return (
    <dialog
      ref={modal}
      aria-label={ui('Quick Jump Command Palette')}
      className="workbench cmd-palette"
      onKeyDown={handleKeyDown}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-shell">
        <div className="cmd-query">
          <Search aria-hidden="true" />
          <input
            ref={entry}
            autoComplete="off"
            maxLength={200}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={ui('Search Studio')}
            role="combobox"
            aria-expanded={true}
            aria-autocomplete="list"
            aria-controls="studio-command-results"
            aria-activedescendant={filtered[selectedIndex] ? 'command-' + selectedIndex : undefined}
            placeholder={ui(onlyCommands ? 'Search actions…' : 'Jump to any tab, action or project item…')}
          />
          <button type="button" className="ic" aria-label={ui('Close Quick Jump')} onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="cmd-filters">
          <div className="cmd-scope" role="group" aria-label={ui('Command palette')}>
            {[false, true].map((on) => (
              <button
                key={String(on)}
                type="button"
                aria-pressed={onlyCommands === on}
                onClick={() => {
                  toggleActions(on);
                  setQuery(query.replace(/^>\s*/, ''));
                  entry.current?.focus();
                }}
              >
                {ui(on ? 'Actions' : 'Everything')}
              </button>
            ))}
          </div>
          {local?.plan.tags?.length && !onlyCommands ? (
            <div className="dt-search">
              <TagFilter plan={local.plan} value={selectedTag?.id ?? ''} change={filterBy} />
            </div>
          ) : !local && !onlyCommands ? (
            <button type="button" className="sf-btn" onClick={() => setShowAllGames((v) => !v)}>
              {showAllGames
                ? ui('All games')
                : activeGame === 'last-lantern'
                  ? 'Last Lantern'
                  : 'Space Hoops'}
            </button>
          ) : (
            <span className="cmd-project">{local?.plan.name}</span>
          )}
        </div>
        <div
          ref={listRef}
          className="cmd-list"
          id="studio-command-results"
          role="listbox"
          aria-label={ui('Search Studio')}
        >
          {!filtered.length && <p role="status">{ui('No results')}</p>}
          {filtered.map((item, idx) => {
            const key =
              item.shortcut ??
              (item.id === 'intelligence'
                ? 'intelligence'
                : item.id === 'local-review'
                  ? 'compare'
                  : item.id.startsWith('tab-')
                    ? (item.tab as Shortcut)
                    : undefined);
            return (
              <React.Fragment key={item.id}>
                {(idx === 0 || filtered[idx - 1].group !== item.group) && (
                  <h3 role="presentation">{ui(item.group)}</h3>
                )}
                <button
                  type="button"
                  role="option"
                  key={item.id}
                  tabIndex={-1}
                  id={'command-' + idx}
                  data-idx={idx}
                  className="cmd-row"
                  aria-selected={selectedIndex === idx}
                  title={[item.label, item.sublabel].join(' · ')}
                  onMouseMove={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(item)}
                >
                  <span className="cmd-icon">{renderIcon(item)}</span>
                  <span className="cmd-main">
                    <strong>{item.label}</strong>
                    {item.sublabel && item.sublabel !== item.label && <small>{item.sublabel}</small>}
                  </span>
                  {local && <TagPills plan={local.plan} id={item.id} />}
                  {key && keys[key] ? (
                    <kbd>{keyboardTitle(keys[key])}</kbd>
                  ) : (
                    <ArrowRight className="cmd-go" />
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>
        <footer>
          <span>{ui('Use ↑ / ↓ to select · Enter to jump · Esc to close')}</span>
          <kbd>{keyboardTitle(onlyCommands ? keys.actions : keys.search)}</kbd>
        </footer>
      </div>
    </dialog>
  );
};
