// Shared by the consent preview and the authoritative server-side request.
// The server rebuilds it from the same saved revision, never from client-supplied prose.
export function designExcerpt(plan, review) {
  const sections = plan.sections.filter((item) => review?.sections.includes(item.id)).slice(0, 3);
  const scenes = plan.scenes.filter((item) => review?.scenes.includes(item.id)).slice(0, 3);
  const cut = (raw) => (raw.length > 900 ? raw.slice(0, 899) + '…' : raw);
  return {
    title: plan.name,
    pitch: cut(plan.pitch),
    audience: cut(plan.audience),
    question: cut(plan.question),
    sections: sections.map((s) => ({ title: s.title, text: cut(s.text) })),
    scenes: scenes.map((s) => ({
      title: s.title,
      action: cut(s.action),
      intent: cut(s.intent),
      outcome: cut(s.outcome),
    })),
  };
}

export function selectedText(plan, review, mark, design, previous) {
  const context = {};
  if (design) context.design = designExcerpt(plan, review);
  if (review) {
    context.review = { title: review.name, route: review.route };
    if (mark)
      context.mark = {
        number: mark.number,
        side: review.versions.find((v) => v.id === mark.version)?.side,
        shape: mark.shape,
        x: mark.x,
        y: mark.y,
        rx: mark.rx,
        ry: mark.ry,
        comment: mark.comment,
      };
  }
  const history = previous ? [{ user: previous.prompt, reply: previous.reply }] : [];
  return { context, history };
}
