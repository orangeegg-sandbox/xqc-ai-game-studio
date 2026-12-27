import { useText, type Label } from '../language';
import type { Workspace } from '../projects/workspace';
import React, { useState, useEffect } from 'react';
import { X, ArrowRight, ArrowLeft, Sparkles, HelpCircle, Check } from 'lucide-react';
import type { StudioTab } from './TopBar';

export interface TourStep {
  title: string;
  description: string;
  tip?: string;
  image?: string;
  imageCaption?: string;
}

type Tour = { moduleTitle: string; steps: TourStep[] };
const MODULE_TOURS: Partial<Record<StudioTab, Tour>> = {
  kanban: {
    moduleTitle: 'Tasks & Pixel Studio Floor',
    steps: [
      {
        title: 'Explore a sample production board',
        description:
          'Queued, Working, Ready for Review, and Done tasks stay organized in 4 clean columns. Click any card to inspect what changed and jump straight to the finished asset or audio.',
        tip: 'Click the amber "N waiting" pill to review finished work 1-by-1.',
      },
      {
        title: 'Explore the Pixel Studio team',
        description:
          'Each robot on the floor represents an example worker. Click any robot to see their task, rename them, or drop a custom emote on their face.',
      },
      {
        title: 'Preview the workspace layout',
        description:
          'Activity is simulated locally. Drag panel borders anytime to resize your view.',
      },
    ],
  },
  canvas: {
    moduleTitle: 'Ideas Canvas (Thariq @trq212 Method)',
    steps: [
      {
        title: 'Organize ideas into clean Boards & Folders',
        description:
          'Keep big games tidy with separate boards (World & Mood, Hero & Enemies, Highway Scene). Create a board and compare your own references side by side.',
      },
      {
        title: 'How Thariq (@trq212) iterates visually with AI',
        description:
          'Add a pink note for a character, mood, mechanic or UI. Pick and cross out options and queue a local note to compare them.',
        image: '/assets/thariq/thariq-03-pick-and-crossout.jpg',
        imageCaption: 'Thariq picking winners, crossing out rejects, and commenting directly on options.',
      },
      {
        title: 'Use Canvas for characters, scenes, bosses, cars & UI',
        description:
          'Works for way more than characters: brainstorm level layouts, car interiors, boss attack phases, or menu styles. Click "Queue note" or press Ctrl+Enter to preview your selection locally. Review the text before manually sharing it.',
        image: '/assets/thariq/thariq-02-iterate-branches.jpg',
        imageCaption: 'Clean top-to-bottom visual branches — pick what works and sketch the next pass.',
      },
    ],
  },
  bible: {
    moduleTitle: 'Living Game Bible',
    steps: [
      {
        title: 'Highlight any text to Cite & ask your AI to change it',
        description:
          'Select any sentence in your Game Bible and click "Cite" to add an optional comment or reference file — it drops cleanly as a chip into the right-side AI Direction chat.',
      },
      {
        title: 'Edit directly with zero Markdown syntax',
        description:
          'Click Edit to tweak headings, bold text, bullets, tables, or images visually like Notion. Links and edits are simulated here. Keep your own copy before switching views.',
      },
      {
        title: 'Switch between Doc & Visual Concept Map',
        description:
          'Toggle Doc | Map anytime to browse your game as connected visual cards with thumbnails — or peek at the Bible as a slide-over drawer from Canvas, Assets, or Story.',
      },
    ],
  },
  gallery: {
    moduleTitle: 'Assets & Unified Character Dossier',
    steps: [
      {
        title: 'Filter by Scene/Place or expand multiple Categories',
        description:
          'Use Search at the top of the left sidebar, filter by a specific game Scene (like Highway Car Escape or Level 2), and expand multiple categories at once. Drag the sidebar border to resize or collapse it.',
      },
      {
        title: 'Open any character or prop for its all-in-one Dossier',
        description:
          'Double-click or press Draw / Circle on any asset to inspect its 3D/Flat Clay model, ONLY its own animations, ONLY its own sounds & voice lines, and sibling props in the same scene.',
      },
      {
        title: 'Circle fixes & compare v1 vs v2 side-by-side',
        description:
          'Use the bottom Drawing Dock (Freehand, Circle, Box, Arrow, Pin + Ctrl+Z Undo 1-by-1) and drop images, videos, GIFs, or files directly into your note.',
      },
    ],
  },
  'ui-hud': {
    moduleTitle: 'Game UI & HUD Previewer',
    steps: [
      {
        title: 'Drag HUD elements live — zero engine boot needed',
        description:
          'Grab any HUD panel on screen to reposition it (a dotted Before → Here arrow records the move for your AI) and test Day/Night backdrops, Boss states, or font size (A-/A+).',
      },
      {
        title: 'Swipe styles 50/50 & draw with shapes',
        description:
          'Click Swipe to compare UI themes side-by-side, and use the Drawing Dock directly below the stage to circle tweaks with 1-by-1 Ctrl+Z Undo.',
      },
    ],
  },
  systems: {
    moduleTitle: 'Canvas · Flow and rules',
    steps: [
      {
        title: 'Drag, connect, and walk through your story',
        description:
          'Drag any story beat freely, connect cards using the ● edge ports, click "+ Add" to name a new event inline, or hit "▶ Play from here" to test choices step-by-step.',
      },
      {
        title: 'Test combat & hit-juice feel live',
        description:
          'Switch to Mechanics & Hit-Juice to preview When → Then rules and test impact feel with audio right in your browser.',
      },
    ],
  },
  'anim-mocap': {
    moduleTitle: 'Animations & Webcam Mocap',
    steps: [
      {
        title: 'Find one character’s move in 2 seconds',
        description:
          'Use By Character / By Scene and Search on the right to jump straight to a specific move (like Eating or Power Dunk), then preview across 4 synced views (Video, Stickman, Flat Clay Mannequin, Game Character).',
      },
      {
        title: 'Mark multiple exact frame ranges',
        description:
          'Drag directly on the timeline to highlight 1 or more frame spans (e.g. wind-up + landing) — each range drops as a chip right inside your AI prompt!',
      },
    ],
  },
  sounds: {
    moduleTitle: 'Sounds & Voice Lab',
    steps: [
      {
        title: 'Browse by Scene or Category & audition with Space',
        description:
          'Filter by Scene/Place or Category on the collapsible left sidebar, press Space to audition any clip immediately, and toggle "Play over music" to hear if an SFX cuts through your soundtrack.',
      },
      {
        title: 'Shortlist favorites & generate fresh takes',
        description:
          'Star your favorites into Shortlist, click "+ Another take" for a quick variation, and queue audio direction notes with zero technical audio jargon.',
      },
    ],
  },
};

// The original tour describes tools and art specific to the sample games.
type Guide = { moduleTitle: Label; title: Label; description: Label; tip?: Label };
const PROJECT_GUIDES = {
  'canvas': {
    moduleTitle: 'Canvas', title: 'Start a board',
    description: 'Use an Idea Card for a design, a Pink Note for a question and a Reference image for artwork.',
    tip: 'Use + next to a board to create a child board. Drag a board to move it.',
  },
  'bible': {
    moduleTitle: 'Game Bible', title: 'Add section',
    description: 'Write a requirement and how to test it. Link the section to a board to keep the visual references beside the design.',
  },
  'gallery': {
    moduleTitle: 'Assets', title: 'New asset',
    description: 'Name an asset and describe what you need. Import a candidate and select the version to export. For animation, open Character sprites.',
  },
  'character': {
    moduleTitle: 'Assets', title: 'Character sprites',
    description: 'Import artwork, trace a reference or generate an original character.',
    tip: 'Four-way walking needs three views. Choose Idle animation to use one pose.',
  },
  'ui-hud': {
    moduleTitle: 'Game UI', title: 'New screen',
    description: 'Describe what the player can do. Each screen appears in Game Bible. Drag layers into place in Layout. Link buttons to other screens and try Preview. Compare draft saves a picture for feedback.',
  },
  'layout': {
    moduleTitle: 'Game UI', title: 'Game UI draft',
    description: 'Pick a screen and a layer. Add a reference, then use Compare & mark to check the draft before applying it.',
  },
  'saved': {
    moduleTitle: 'Game UI', title: 'Download ui.json',
    description: 'Connect a compatible game to preview this saved layout.',
  },
  'anim-mocap': {
    moduleTitle: 'Animations', title: 'Compare timing',
    description: 'Start with a character in Assets. Select a frame or Shift-click a range, adjust the duration and compare the result before saving a new version.',
  },
  'sounds': {
    moduleTitle: 'Sounds', title: 'New sound',
    description: 'Import a recording or preview a preset in Sounds Lab and save a WAV. Sounds and Assets share the same audio file and versions.',
  },
  'mix': {
    moduleTitle: 'Sounds', title: 'Audition',
    description: 'Play an event, adjust its sound and save a take. Export a WAV for one event or export the whole mix.',
  },
  'kanban': {
    moduleTitle: 'Tasks', title: 'New task',
    description: 'Write a clear acceptance check. Link the task to a project item, then move the card as work progresses.',
  },
  'systems': {
    moduleTitle: 'Canvas', title: 'Project tools',
    description: 'Use Flow to connect scenes, World Editor to lay out rooms and Rules to describe how the game reacts.',
  },
  'review': {
    moduleTitle: 'Compare', title: 'Create review',
    description: 'Choose a design section or story node to keep versions, marks and feedback together for one camera.',
  },
} satisfies Record<string, Guide>;

function projectGuide(w: Workspace, tab: StudioTab): Guide {
  if (w.reviewOpen) return PROJECT_GUIDES.review;
  if (tab === 'gallery' && !w.assetLibrary) return PROJECT_GUIDES.character;
  if (tab === 'ui-hud' && w.usesHudEditor)
    return w.project.connection?.hud ? PROJECT_GUIDES.layout : PROJECT_GUIDES.saved;
  if (tab === 'sounds' && w.usesSoundMix) return PROJECT_GUIDES.mix;
  return PROJECT_GUIDES[tab === '3d-inspect' ? 'gallery' : tab];
}

interface ModuleTourProps {
  local?: Workspace;
  tab: StudioTab;
  darkMode?: boolean;
  /** Incrementing nonce forces tour open manually (e.g., clicking ? Tour button) */
  manualOpenNonce?: number;
  /** Disable auto-pop during headless initial captures unless explicitly requested */
  autoShowOnFirstVisit?: boolean;
  /** When true, omits the bottom-left floating reopen pill (TopBar hosts the Tour button instead) */
  hideFloatingReopen?: boolean;
}

export const ModuleTour: React.FC<ModuleTourProps> = ({
  local,
  tab,
  darkMode = false,
  manualOpenNonce = 0,
  autoShowOnFirstVisit = false,
  hideFloatingReopen = false,
}) => {
  const ui = useText();
  const guide = local && projectGuide(local, tab);
  const tour = React.useMemo<Tour | undefined>(() => {
    if (!guide) return MODULE_TOURS[tab];
    return {
      moduleTitle: ui(guide.moduleTitle),
      steps: [{ title: ui(guide.title), description: ui(guide.description), tip: guide.tip && ui(guide.tip) }],
    };
  }, [guide, tab, ui]);
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!tour) {
      setOpen(false);
      return;
    }
    setStepIdx(0);
    if (!autoShowOnFirstVisit) {
      setOpen(false);
      return;
    }
    try {
      const key = `studio:tour-seen:${tab}`;
      if (!window.localStorage.getItem(key)) {
        setOpen(true);
      } else {
        setOpen(false);
      }
    } catch {
      setOpen(false);
    }
  }, [tab, tour, autoShowOnFirstVisit]);

  useEffect(() => {
    if (manualOpenNonce > 0) {
      setStepIdx(0);
      setOpen(true);
    }
  }, [manualOpenNonce]);

  const handleDismiss = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(`studio:tour-seen:${tab}`, '1');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tab]);

  if (!tour) return null;

  if (!open) {
    if (hideFloatingReopen) return null;
    return (
      <button
        type="button"
        onClick={() => {
          setStepIdx(0);
          setOpen(true);
        }}
        title={`Open quick walkthrough for ${tour.moduleTitle}`}
        className={`fixed bottom-4 left-4 z-30 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold shadow-md transition-all cursor-pointer ${
          darkMode
            ? 'bg-slate-900/95 border-slate-700 text-slate-200 hover:bg-slate-800 hover:border-indigo-400'
            : 'bg-white/95 border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-400'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
        <span>{!guide && tab === 'canvas' ? ui('Thariq Canvas Tour') : ui('Tour')}</span>
      </button>
    );
  }

  const step = tour.steps[stepIdx] ?? tour.steps[0];
  const isLast = stepIdx === tour.steps.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={guide ? `${tour.moduleTitle} · ${ui('Tour')}` : `${tour.moduleTitle} walkthrough`}
      className={`fixed bottom-5 left-5 z-40 w-[400px] max-w-[calc(100vw-32px)] rounded-2xl border shadow-2xl overflow-hidden ${
        darkMode
          ? 'bg-slate-900 border-slate-700 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${
          darkMode ? 'bg-slate-950/70 border-slate-800' : 'bg-indigo-50/70 border-indigo-100'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          <span className="text-[11.5px] font-bold truncate">{tour.moduleTitle}</span>
          {!guide && <span
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full tabular-nums ${
              darkMode ? 'bg-slate-800 text-slate-300' : 'bg-white text-indigo-700 border border-indigo-200'
            }`}
          >
            {stepIdx + 1} / {tour.steps.length}
          </span>}
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={ui('Close walkthrough')}
          className={`p-1 rounded-md cursor-pointer ${
            darkMode ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-white'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-4 space-y-3">
        <h3 className="text-[14px] font-bold leading-snug">{step.title}</h3>
        <p className={`text-[12.5px] leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
          {step.description}
        </p>

        {step.image && (
          <figure className="space-y-1">
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
              <img
                src={step.image}
                alt={step.title}
                className="w-full h-[168px] object-cover object-center block"
              />
            </div>
            {step.imageCaption && (
              <figcaption className={`text-[10.5px] leading-snug ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                {step.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        {step.tip && (
          <div
            className={`rounded-lg px-3 py-2 text-[11.5px] border ${
              darkMode
                ? 'bg-indigo-950/40 border-indigo-800/70 text-indigo-200'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <strong className="font-semibold">{ui('Tip:')}</strong> {step.tip}
          </div>
        )}

        <div className={`flex items-center pt-1 ${guide ? 'justify-end' : 'justify-between'}`}>
          {!guide && <button
            type="button"
            onClick={handleDismiss}
            className={`text-[11.5px] font-medium cursor-pointer ${
              darkMode ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {ui('Skip tour')}
          </button>}

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-semibold cursor-pointer ${
                  darkMode
                    ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ArrowLeft className="w-3 h-3" />
                <span>{ui('Back')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) handleDismiss();
                else setStepIdx((i) => Math.min(tour.steps.length - 1, i + 1));
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer ${
                darkMode
                  ? 'bg-white text-slate-900 hover:bg-slate-200'
                  : 'bg-[#111827] text-white hover:bg-[#1f2937]'
              }`}
            >
              {isLast ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>{ui('Got it')}</span>
                </>
              ) : (
                <>
                  <span>{ui('Next')}</span>
                  <ArrowRight className="w-3 h-3" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
