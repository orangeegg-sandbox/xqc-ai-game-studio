import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { layoutOf } from '../../projects/world.mjs';
import { type Stage } from './Planning';
import { WorldWalk } from './WorldWalk';
import { useText } from '../language';
import type { Plan } from './api';
import './world.css';

export default function WorldPreview({
  id,
  plan,
  start,
  close,
}: {
  id: string;
  plan: Plan;
  start: string;
  close: () => void;
}) {
  const ui = useText();
  const ref = useRef<HTMLDialogElement>(null);
  const [room, select] = useState(start);
  const stages = useMemo(() => layoutOf(plan) as Stage[], [plan]);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLElement>('section')?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="sf-dialog workbench wm-preview"
      aria-label={ui('Try proposed rooms')}
      ref={ref}
      onCancel={close}
    >
      <div className="sf-line">
        <b>{ui('Proposal preview')}</b>
        <small>{ui('No changes saved')}</small>
        {start !== plan.start && plan.start && (
          <button className="pl-link" onClick={() => select(room === start ? plan.start! : start)}>
            {ui(room === start ? 'Play from start' : 'Test room')}
          </button>
        )}
        <button className="ic push" aria-label={ui('Close')} onClick={close}>
          <X />
        </button>
      </div>
      <WorldWalk key={room} w={{ id, plan }} stages={stages} start={room} stop={close} />
    </dialog>
  );
}
