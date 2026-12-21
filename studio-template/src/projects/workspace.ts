import { useCallback, useState } from 'react';
import { type Plan, type Project } from './api';
import { usePlan } from './usePlan';
import { useEngine } from './Engine';
import type { AttachmentSelection, Origin } from './Review';

export function useWorkspace(initial: Project) {
  const editor = usePlan(initial);
  const engine = useEngine(editor);
  const { project, latest, change } = editor;
  const { plan, id } = project;
  const [notice, notify] = useState('');
  const [chat, showChat] = useState(false);
  const [agentBusy, setAgentBusy] = useState(false);
  const [attachment, attach] = useState<AttachmentSelection>();
  const [board, selectBoard] = useState('');
  const [chapter, selectChapter] = useState('');
  const [scene, selectScene] = useState<string | null>(plan.start);
  const [reviewId, selectReview] = useState(() => new URLSearchParams(location.search).get('review') || '');
  const [reviewOpen, review] = useState(() => new URLSearchParams(location.search).get('view') === 'reviews');
  const [overview, showOverview] = useState(
    () => new URLSearchParams(location.search).get('view') === 'overview',
  );
  const [origin, createReview] = useState<Origin>();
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
