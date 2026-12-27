// A task's Markdown is the single source for its checklist. Ignore examples
// inside fenced code. Preserve surrounding prose and the author's line endings.
function taskLines(note, read) {
  let fence = '';
  return note
    .split(/(\r?\n)/u)
    .map((line, i) => {
      const marker = /^ {0,3}(\x60{3,}|~{3,})(.*)$/u.exec(line);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = '';
        return line;
      }
      return fence ? line : read(line, i);
    })
    .join('');
}

export function taskSteps(note) {
  const steps = /** @type {Array<{line: number, text: string, done: boolean}>} */ ([]);
  taskLines(note, (line, i) => {
    const item = /^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/u.exec(line);
    if (item && item[2].trim()) steps.push({ line: i, done: item[1] !== ' ', text: item[2].trim() });
    return line;
  });
  return steps;
}
export function checklist(note) {
  return taskLines(note, (line) => line.replace(/^(\s*)\d{1,3}[.)]\s+(?=\S)/u, '$1- [ ] '));
}
export function toggleStep(note, step) {
  return taskLines(note, (line, i) =>
    step.line === i ? line.replace(/\[[ xX]\]/u, step.done ? '[ ]' : '[x]') : line,
  );
}

export function taskProgress(note) {
  const steps = taskSteps(note);
  if (!steps.length) return;
  const next = steps.findIndex((s) => !s.done);
  return {
    completed: steps.filter((s) => s.done).length,
    total: steps.length,
    ...(next < 0 ? {} : { number: next + 1, next: steps[next].text.slice(0, 1200) }),
  };
}
