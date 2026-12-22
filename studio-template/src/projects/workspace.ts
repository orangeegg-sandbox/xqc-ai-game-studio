import { useCallback, useState, useRef } from 'react';
import { type Plan, type Project, type HudScreen } from './api';
import { usePlan } from './usePlan';
import { useEngine } from './Engine';
import { screens } from './hud-layout';
import type { AttachmentSelection, Origin } from './Review';

export function useWorkspace(initial: Project) {
  const editor = usePlan(initial);
  const { project, latest, change } = editor;
  const { plan, id } = project;
  const [hudScreen, setHudScreen] = useState<HudScreen>(() => {
    const screen = new URLSearchParams(location.search).get('screen');
    return screens.find((s) => s === screen) ?? 'title';
  });
  const [notice, notify] = useState('');
  const [chat, showChat] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const actorView = useRef({ character: '', version: '' });
  const comparison = useRef<AttachmentSelection | undefined>(undefined);
  const [attachment, attach] = useState<AttachmentSelection>();
  const syncPair = useCallback((next: AttachmentSelection) => {
    attach((prev) =>
      !prev || (prev.review === next.review && prev.left === next.left && prev.right === next.right)
        ? prev
        : next,
    );
  }, []);
  const [selectedBoard, selectBoard] = useState(() => {
    const key = new URLSearchParams(location.search).get('board');
    return plan.boards.find((b) => b.id === key)?.id ?? plan.boards[0].id;
  });
  const board = plan.boards.some((b) => b.id === selectedBoard) ? selectedBoard : plan.boards[0].id;
  const [chapter, selectChapter] = useState(() => {
    const key = new URLSearchParams(location.search).get('section');
    return plan.sections.find((s) => s.id === key)?.id ?? '';
  });
  const [scene, selectScene] = useState<string | null>(plan.start);
  const [reviewId, selectReview] = useState(() => new URLSearchParams(location.search).get('review') || '');
  const [reviewOpen, review] = useState(() => new URLSearchParams(location.search).get('view') === 'reviews');
  const [overview, showOverview] = useState(
    () => new URLSearchParams(location.search).get('view') === 'overview',
  );
  const [origin, createReview] = useState<Origin>();
  const engine = useEngine(
    editor,
    (review) => {
      attach(undefined);
      showChat(false);
      openReview(review);
    },
    notify,
  );
  // Several original tab actions (e.g. add card + wire it) dispatch multiple
  // updates in one event. Compose those changes against the newest plan.
  const edit = useCallback(
    (fn: (p: Plan) => Plan, batch?: string) => {
      change(fn(latest.current.plan), batch);
    },
    [latest, change],
  );

  function openReview(key?: string) {
    if (key) selectReview(key);
    createReview(undefined);
    review(true);
  }
  function compare(type: 'scene' | 'section', key: string, rid?: string) {
    const matches = plan.reviews.filter((r) =>
      type === 'scene' ? r.scenes.includes(key) : r.sections.includes(key),
    );
    const found = matches.find((r) => r.id === (rid || reviewId)) ?? matches[0];
    if (found) openReview(found.id);
    else {
      createReview({ [type]: key });
      review(true);
    }
  }
  return {
    editor,
    engine,
    project,
    plan,
    id,
    change,
    edit,
    notice,
    notify,
    chat,
    showChat,
    agentBusy,
    setAgentBusy,
    actorView,
    hudScreen,
    setHudScreen,
    comparison,
    syncPair,
    attachment,
    attach,
    board,
    selectBoard,
    chapter,
    selectChapter,
    scene,
    selectScene,
    overview,
    showOverview,
    reviewOpen,
    review,
    reviewId,
    selectReview,
    origin,
    createReview,
    compare,
    openReview,
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
export type Editing = Pick<Workspace, 'id' | 'plan' | 'change' | 'compare'>;
