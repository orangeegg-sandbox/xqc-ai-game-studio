import { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useText } from '../language';
import { CanvasText } from './CanvasText';
import { pinnedText } from './markdownEditing';
import { Dialog, Picture } from './ui';
import { EventLinks } from './ValueLinks';
import { NumberField } from './Planning';
import { displayedCard, linkedImage } from './Objects';
import type { Board, Card } from './api';
import type { Workspace } from './workspace';
type Props = { board: Board; w: Workspace; close: () => void };
function Slide({ w, card }: { w: Workspace; card: Card }) {
  const ui = useText();
  const { title, body } = displayedCard(w.plan, card);
  const image = card.image ?? (card.reference ? linkedImage(w.plan, card.reference) : undefined);
  return (
    <div className="cx-slide">
      {image && <Picture id={w.id} blob={image} alt={title} />}
      <div>
        <h2>{title || ui('Untitled')}</h2>
        {body && <CanvasText text={pinnedText(w.plan.sections.find(s => s.id === card.reference), body)} />}
        {card.reference && card.text && <CanvasText text={card.text} />}
      </div>
    </div>
  );
}
export function BoardPlayer({ board, w, close, start }: Props & { start?: string }) {
  const ui = useText();
  const first =
    start ?? board.cards.find((c) => !board.edges.some((e) => e.to === c.id))?.id ?? board.cards[0]?.id;
  const [trail, follow] = useState([first]);
  const card = board.cards.find((c) => c.id === trail.at(-1));
  const edges = board.edges.filter((e) => e.from === card?.id);
  return (
    <Dialog title={ui('Follow flow')} wide close={close}>
      <div className="sf-stack">
        <div className="sf-line spread">
          <b>{board.title}</b>
          <select
            style={{ maxWidth: '50%' }}
            aria-label={ui('Current card')}
            value={card?.id ?? ''}
            onChange={(e) => follow([e.target.value])}
          >
            {board.cards.map((c) => (
              <option key={c.id} value={c.id}>
                {displayedCard(w.plan, c).title || ui('Untitled')}
              </option>
            ))}
          </select>
        </div>
        {card && <Slide w={w} card={card} />}
        <div className="cx-wrap">
          {edges.map((e) => {
            const next = board.cards.find((c) => c.id === e.to);
            if (!next) return null;
            return (
              <button key={e.id} className="sf-btn" onClick={() => follow([...trail.slice(-999), e.to])}>
                {e.label || displayedCard(w.plan, next).title || ui('Next')}
                <ArrowRight />
              </button>
            );
          })}
          {!edges.length && <small>{ui('No outgoing arrows on this card.')}</small>}
        </div>
        <div className="sf-line">
          <button className="sf-btn" onClick={() => follow(trail.slice(0, -1))} disabled={trail.length < 2}>
            <ArrowLeft />
            {ui('Back')}
          </button>
          <button className="sf-btn" onClick={() => follow([first])}>
            <RotateCcw />
            {ui('Restart')}
          </button>
          <button
            className="sf-btn primary push"
            onClick={() => {
              if (card) w.setSelectedCards([card.id]);
              close();
            }}
          >
            {ui('Done')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export function TimeEditor({ w, board, close }: Props) {
  const ui = useText();
  const [selected, choose] = useState(w.selectedCards[0] ?? '');
  const list = useMemo(
    () =>
      board.cards.map((c, i) => ({ ...c, timing: c.timing ?? { start: i * 1000, duration: 1000, lane: 1 } })),
    [board.cards],
  );
  const lanes = board.lanes?.length ? board.lanes : [ui('Visual'), ui('Sound'), ui('Action')];
  const [time, seek] = useState(0),
    [playing, run] = useState(false);
  const duration = Math.max(1000, ...list.map((c) => c.timing.start + c.timing.duration));
  const current = list.find((c) => c.id === selected) ?? list[0];
  const active = list.filter((c) => c.timing.start <= time && time < c.timing.start + c.timing.duration);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => seek((t) => Math.min(duration, t + 40)), 40);
    return () => window.clearInterval(id);
  }, [playing, duration]);
  useEffect(() => {
    if (time >= duration) run(false);
    if (time > duration) seek(duration);
  }, [time, duration]);
  function change(update: Partial<NonNullable<Card['timing']>>) {
    run(false);
    w.edit((p) => ({
      ...p,
      boards: p.boards.map((b) =>
        b.id === board.id
          ? {
              ...b,
              cards: b.cards.map((c) =>
                c.id !== current.id ? c : { ...c, timing: { ...current.timing, ...update } },
              ),
            }
          : b,
      ),
    }));
    if (update.start !== undefined) seek(update.start);
  }
  function pick(card: typeof current) {
    run(false);
    choose(card.id);
    seek(card.timing.start);
  }
  const count = Math.max(lanes.length, ...list.map((c) => c.timing.lane));
  return (
    <Dialog title={ui('Edit timeline')} close={close} wide>
      {!current ? (
        <p>{ui('Add cards or references to create timed events.')}</p>
      ) : (
        <div className="sf-stack">
          <div className="sf-line">
            <button
              className="sf-btn"
              onClick={() => {
                if (time >= duration) seek(0);
                run(!playing);
              }}
            >
              {playing ? <Pause /> : <Play />}
              {ui(playing ? 'Pause' : 'Play')}
            </button>
            <input
              type="range"
              aria-label={ui('Playhead')}
              min={0}
              max={duration}
              step={1}
              value={time}
              onChange={(e) => {
                run(false);
                seek(+e.target.value);
              }}
            />
            <output className="cx-clock">
              {time} / {duration} ms
            </output>
          </div>
          <div className="cx-tracks">
            {Array.from({ length: count }, (_, i) => (
              <div key={i} className="cx-track">
                <span className="cx-cut">{lanes[i] ?? i + 1}</span>
                <div>
                  {list
                    .filter((c) => c.timing.lane === i + 1)
                    .map((c) => (
                      <button
                        title={displayedCard(w.plan, c).title}
                        aria-pressed={c.id === current.id}
                        key={c.id}
                        style={{
                          left: (100 * c.timing.start) / duration + '%',
                          width: (100 * c.timing.duration) / duration + '%',
                        }}
                        onClick={() => pick(c)}
                      >
                        {displayedCard(w.plan, c).title || ui('Untitled')}
                      </button>
                    ))}
                  <i style={{ left: (100 * time) / duration + '%' }} />
                </div>
              </div>
            ))}
          </div>
          <div className="cx-timing" key={current.id}>
            <label className="sf-field">
              {ui('Event')}
              <select
                aria-label={ui('Event')}
                value={current.id}
                onChange={(e) => pick(list.find((c) => c.id === e.target.value)!)}
              >
                {list.map((c) => (
                  <option value={c.id} key={c.id}>
                    {displayedCard(w.plan, c).title || ui('Untitled')}
                  </option>
                ))}
              </select>
            </label>
            <label className="sf-field">
              {ui('Lane')}
              <select
                aria-label={ui('Lane')}
                value={current.timing.lane}
                onChange={(e) => change({ lane: +e.target.value })}
              >
                {Array.from({ length: count }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {lanes[i] ?? i + 1}
                  </option>
                ))}
              </select>
            </label>
            <NumberField
              label={ui('Start (ms)')}
              max={3600000}
              disabled={!!current.bindings?.start}
              value={current.timing.start}
              update={(start) => change({ start })}
            />
            <NumberField
              label={ui('Duration (ms)')}
              min={1}
              max={3600000}
              disabled={!!current.bindings?.duration}
              value={current.timing.duration}
              update={(duration) => change({ duration })}
            />
          </div>
          <EventLinks
            key={'links-' + current.id}
            card={current}
            w={w}
            board={board.id}
            stop={() => run(false)}
          />
          <div className="cx-live-cues">
            {active.map((c) => (
              <Slide key={c.id} w={w} card={c} />
            ))}
            {!active.length && <small>{ui('No active events')}</small>}
          </div>
          <button className="sf-btn primary push" onClick={close}>
            {ui('Done')}
          </button>
        </div>
      )}
    </Dialog>
  );
}
