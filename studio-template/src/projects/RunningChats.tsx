import { ChevronUp, CircleStop, LoaderCircle, SquarePen } from 'lucide-react';
import { chatLabel } from '../../projects/chat-label.mjs';
import { agentNames } from '../../projects/chat-models.mjs';
import { useText } from '../language';
import type { Job } from './Chat';
import { ProviderIcon } from './ModelPicker';
import { usePopoverMenu } from './usePopoverMenu';

export function RunningChats({
  jobs,
  current,
  disabled,
  offline,
  select,
  stop,
}: {
  jobs: Map<string, Job>;
  current: string;
  disabled: boolean;
  offline: boolean;
  select: (thread?: string) => void;
  stop: (job: Job) => void;
}) {
  const ui = useText();
  const menu = usePopoverMenu(354, 'left', 328);
  return (
    <div className="ct-running">
      <button {...menu.trigger} type="button" className="ct-running-count" aria-label={ui('Running chats')}>
        <LoaderCircle className="ct-spin" /> {ui('Running chats')} · {jobs.size} <ChevronUp />
      </button>
      <div
        {...menu.panel}
        role="group"
        aria-label={ui('Running chats')}
        className="workbench ct-running-list"
      >
        <button
          type="button"
          data-option=""
          className="ct-running-open"
          disabled={disabled}
          onClick={() => {
            menu.close();
            select();
          }}
        >
          <SquarePen /> {ui('New parallel chat')}
        </button>
        {[...jobs].map(([id, job]) => {
          const name = chatLabel(job.prompt);
          return (
            <div key={job.id} className="sf-line" data-current={id === current}>
              <button
                type="button"
                data-option=""
                className="ct-running-open"
                disabled={disabled}
                aria-current={id === current}
                title={name}
                aria-label={ui('View running chat') + ' · ' + name}
                onClick={() => {
                  menu.close();
                  select(id);
                }}
              >
                <ProviderIcon id={job.agent} />
                <span>
                  <b>{name}</b>
                  <small>
                    {job.agent === 'local' ? ui('Local planner') : agentNames[job.agent]} · {job.mode}
                  </small>
                </span>
              </button>
              <button
                type="button"
                className="ic"
                data-option=""
                disabled={disabled || offline}
                title={ui('Stop')}
                aria-label={ui('Stop') + ' · ' + name}
                onClick={() => stop(job)}
              >
                <CircleStop />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
