import { BookOpen, Columns2, Plus, Trash2 } from 'lucide-react';
import { uid } from './api';
import { Field } from './ui';
import type { Editing } from './Studio';

export function Bible({
  plan,
  change,
  compare,
  selected,
  select,
}: Editing & { selected: string; select: (s: string) => void }) {
  const item = plan.sections.find((s) => s.id === selected) ?? plan.sections[0];
  function add() {
    const id = uid();
    change({ ...plan, sections: [...plan.sections, { id, title: '新段落', text: '' }] });
    select(id);
  }
  function edit(prop: 'title' | 'text', s: string) {
    change(
      { ...plan, sections: plan.sections.map((i) => (i === item ? { ...i, [prop]: s } : i)) },
      item.id + prop,
    );
  }
  const reviews = plan.reviews.filter((r) => r.sections.includes(item?.id));
  return (
    <div className="sf-body">
      <aside className="sf-index">
        <div className="sf-line spread">
          <h3>Game Bible</h3>
          <button
            className="ic"
            title="新增段落"
            aria-label="新增段落"
            disabled={plan.sections.length >= 200}
            onClick={add}
          >
            <Plus />
          </button>
        </div>
        {plan.sections.map((s) => (
          <button className="sf-index-item" key={s.id} onClick={() => select(s.id)} aria-pressed={s === item}>
            <BookOpen />
            <span>{s.title || '未命名'}</span>
          </button>
        ))}
      </aside>
      <div className="sf-scroll">
        {item ? (
          <div className="sf-document sf-stack">
            <div className="sf-line spread">
              <span className="kicker">Design requirement · {plan.sections.indexOf(item) + 1}</span>
              <div className="sf-line">
                <button className="sf-btn primary" onClick={() => compare('section', item.id)}>
                  <Columns2 />
                  Compare
                </button>
                <button
                  className="ic danger"
                  title={reviews.length ? '此段落已連結審閱，請先移除關聯' : '刪除段落'}
                  aria-label="刪除段落"
                  disabled={!!reviews.length}
                  onClick={() => {
                    if (confirm('刪除這個段落？'))
                      change({ ...plan, sections: plan.sections.filter((i) => i !== item) });
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            <input
              className="sf-title-input"
              maxLength={160}
              value={item.title}
              aria-label="段落標題"
              placeholder="段落標題"
              onChange={(e) => edit('title', e.target.value)}
            />
            <Field
              label="設計要求和驗收條件"
              value={item.text}
              update={(s) => edit('text', s)}
              rows={14}
              max={65536}
              hint="留下可驗證的設計要求。例如，玩家初次抵達碼頭時已看得見閘口的燈。"
            />
            <h3>連結畫面 · {reviews.length}</h3>
            {reviews.map((r) => (
              <button key={r.id} className="sf-task" onClick={() => compare('section', item.id, r.id)}>
                <Columns2 />
                {r.name}
                <small className="push">{r.notes.filter((n) => n.status !== 'resolved').length} 待處理</small>
              </button>
            ))}
            {!reviews.length && <p>按 Compare，把這條要求連到故事節點或圖片。</p>}
          </div>
        ) : (
          <div className="sf-empty">
            <BookOpen />
            <h2>從一條設計要求開始</h2>
            <p>每一段可以對應多個場景與實機畫面。</p>
            <button className="sf-btn primary" onClick={add}>
              建立第一段
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
