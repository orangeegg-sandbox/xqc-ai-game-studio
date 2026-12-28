import {
  ArrowUpRight,
  Box,
  FileOutput,
  Layers,
  Link2,
  MessageSquare,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useText } from '../language';
import { CanvasText } from './CanvasText';
import { pinnedText } from './markdownEditing';
import { areas, focusedIds } from '../../projects/project-context.mjs';
import { objectKinds } from '../../projects/objects.mjs';
import type { StudioTab } from '../components/TopBar';
import { chatTarget } from './workspace';
import { goTo, describe, type Report, type Source } from './intelligence';
import type { DesignProps } from './Planning';
import { Picture } from './ui';
import { linkedImage } from './Objects';
import { boardPath, openComments, progressNames } from '../../projects/board-data.mjs';
import { CardPictures, StatusIcon } from './CardActivity';

type Props = DesignProps & {
  width: number;
  tab: StudioTab;
  report?: Report;
  close: () => void;
  analyze: (id?: string) => void;
};
export function Inspector(props: Props) {
  const { w, tab, report, close, analyze, chat, navigate } = props;
  const ui = useText();
  const review = w.reviewOpen
    ? (w.plan.reviews.find((r) => r.id === w.reviewId) ?? w.plan.reviews[0])
    : undefined;
  const target = chatTarget(w, tab);
  const picked = focusedIds(target, review);
  const b =
    target?.kind === 'cards' || target?.kind === 'board'
      ? w.plan.boards.find((b) => b.id === target.id)
      : undefined;
  const card =
    target?.kind === 'cards' && picked.length === 1 ? b?.cards.find((c) => c.id === picked[0]) : undefined;
  const subject = card ?? b;
  const childBoards = target?.kind === 'board' ? w.plan.boards.filter((b) => b.parent === target.id) : [];
  const original = picked[0];
  const id = card?.reference ?? original ?? 'overview';
  const current = report?.index.byId.get(id);
  const section = w.plan.sections.find((s) => s.id === id);
  const obj = section?.object;
  const refs = new Set([id, ...picked]);
  const hits =
    report?.issues.filter((i) =>
      [i.subject, i.other, i.detail].some((k) => typeof k === 'string' && refs.has(k)),
    ) ?? [];
  const uses = report?.index.impact(id) ?? [];
  const image = linkedImage(w.plan, id);
  function jump(to: Source) {
    close();
    if (to.kind === 'feature' || to.kind === 'decision') navigate('systems', to.id);
    else if (to.kind === 'scene') {
      navigate('systems', 'world');
      w.selectScene(to.id);
      w.selectPoint('');
      w.setRoomMode('room');
    } else goTo(props, to);
  }
  const links = (ids: string[]) =>
    ids.slice(0, 12).map((k) => {
      const r = report?.index.byId.get(k);
      if (!r) return null;
      return (
        <button key={k} type="button" className="pl-item" onClick={() => jump(r)}>
          <span>
            <small>{ui(areas[r.kind])}</small>
            <b>
              {r.kind === 'card'
                ? (w.plan.boards.find((b) => b.cards.some((c) => c.id === r.id))?.title ?? r.title)
                : r.title || ui('Untitled')}
            </b>
          </span>
          <ArrowUpRight className="push" />
        </button>
      );
    });
  return (
    <aside className="workbench cx-inspector" style={{ width: props.width }} aria-label={ui('Selection inspector')}>
      <div className="sf-line spread">
        <h3 className="sf-line">
          <Layers />
          {ui('Inspector')}
        </h3>
        <button className="ic" onClick={close} aria-label={ui('Close inspector')}>
          <X />
        </button>
      </div>
      <div className="sf-scroll">
        {picked.length > 1 ? (
          <>
            <h2>
              {picked.length} · {ui('Cards')}
            </h2>
            {links(picked)}
          </>
        ) : (
          current && (
            <>
              <div className="pl-stack">
                <span className="kicker">{obj ? ui(objectKinds[obj.kind]) : ui(areas[current.kind])}</span>
                <h2>{current.title || ui('Untitled')}</h2>
                {image && <Picture id={w.id} blob={image} alt={current.title} />}
                {current.body && (
                  <CanvasText className="cx-inspect-text" text={pinnedText(section, current.body)} />
                )}
                {card?.text && card.reference && <CanvasText className="cx-annotation" text={card.text} />}
                {subject && b && (
                  <>
                    <small className="cx-cut" title={boardPath(w.plan.boards, b.id)}>
                      {boardPath(w.plan.boards, b.id)}
                    </small>
                    {card && <CardPictures card={card} w={w} board={b.id} />}
                    <button
                      className="sf-btn"
                      aria-label={ui('Status and comments')}
                      onClick={() => w.boardPanel({ board: b.id, card: card?.id })}
                    >
                      <StatusIcon value={subject.status} />
                      {ui(progressNames[subject.status ?? 'todo'])}
                      <MessageSquare className="push" />
                      {openComments(subject).length}
                    </button>
                  </>
                )}
                <div className="cx-wrap">
                  {current.kind === 'section' && (
                    <button className="sf-btn" onClick={() => w.editObject({ mode: 'edit', id })}>
                      <Box />
                      {ui(obj ? 'Edit properties' : 'Make object')}
                    </button>
                  )}
                  {card && !card.reference && !w.plan.storyboard?.some((s) => s.card === card.id) && (
                    <button
                      className="sf-btn"
                      onClick={() => w.editObject({ mode: 'promote', board: w.board, card: card.id })}
                    >
                      {ui('Promote to Game Bible')}
                    </button>
                  )}
                  {['section', 'rule', 'asset', 'scene'].includes(current.kind) && (
                    <button className="sf-btn" onClick={() => w.editObject({ mode: 'pin', source: id })}>
                      <Plus />
                      {ui('Add to Canvas')}
                    </button>
                  )}
                  {card?.reference && (
                    <button className="pl-link" onClick={() => jump(current)}>
                      {ui('Open source')}
                      <ArrowUpRight />
                    </button>
                  )}
                  {current.kind === 'overview' && (
                    <button className="pl-link" onClick={() => w.showOverview(true)}>
                      {ui('Project overview')}
                    </button>
                  )}
                </div>
              </div>
              {!!childBoards.length && (
                <section>
                  <h3>
                    {ui('Child boards')} · {childBoards.length}
                  </h3>
                  {links(childBoards.map((b) => b.id))}
                </section>
              )}
              {!!current.depends.length && (
                <section>
                  <h3>
                    {ui('Depends on')} · {current.depends.length}
                  </h3>
                  {links(current.depends)}
                </section>
              )}
              {!!uses.length && (
                <section>
                  <h3>
                    {ui('Used by')} · {uses.filter((v) => v.depth === 1).length}
                  </h3>
                  {links(uses.filter((v) => v.depth === 1).map((v) => v.id))}
                </section>
              )}
              <button className="pl-link" onClick={() => analyze(id)}>
                <Link2 />
                {ui('Inspect impact')}
                <ArrowUpRight />
              </button>
            </>
          )
        )}
        {report && !!hits.length && (
          <section>
            <h3>
              {ui('Checks')} · {hits.length}
            </h3>
            {hits.slice(0, 6).map((i, k) => (
              <button
                key={k}
                className="pl-item"
                onClick={() => {
                  close();
                  navigate('systems', 'intelligence');
                  w.inspect('checks');
                  w.selectSubject(id);
                }}
              >
                <ShieldCheck />
                <span>{describe(i, report, w.plan, ui).title}</span>
              </button>
            ))}
          </section>
        )}
      </div>
      <div className="cx-wrap">
        <button className="sf-btn" onClick={() => w.openBrief({ ids: [...refs] })}>
          <FileOutput />
          {ui('Export brief')}
        </button>
        <button className="sf-btn primary" onClick={chat}>
          <MessageSquare />
          {ui('Chat')}
        </button>
      </div>
    </aside>
  );
}
