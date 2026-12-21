const aliases = new Map([
  ['水面', ['water']],
  ['鏡頭震動', ['camera shake', 'screen shake', 'camera-shake', 'screen-shake']],
  ['效能', ['performance']],
  ['戰鬥', ['combat']],
  ['無障礙', ['accessibility', 'accessible']],
  ['動畫', ['animation']],
  ['陰影', ['shadow']],
  ['反射', ['reflection']],
  ['粒子', ['particle']],
  ['光照', ['lighting']],
]);

export function search(entries, query) {
  const phrase = query.trim().toLowerCase();
  if (!phrase) return entries.slice();
  const terms = [...new Set(phrase.split(/\s+/))].map((word) => [word, ...(aliases.get(word) ?? [])]);
  const matches = [];
  for (const entry of entries) {
    const id = entry.id.toLowerCase();
    const title = entry.title.toLowerCase();
    const metadata = (entry.category + ' ' + entry.summary).toLowerCase();
    let score = id === phrase ? 100 : title === phrase ? 50 : 0;
    if (!score && aliases.get(phrase)?.some((word) => title === word || id === word)) score = 25;
    let body;
    for (const words of terms) {
      if (words.some((word) => id.includes(word) || title.includes(word))) score += 10;
      else if (words.some((word) => metadata.includes(word))) score += 4;
      else {
        body ??= entry.body.toLowerCase();
        if (!words.some((word) => body.includes(word))) {
          score = 0;
          break;
        }
        score++;
      }
    }
    if (score) matches.push({ entry, score });
  }
  return matches.sort((a, b) => b.score - a.score).map((match) => match.entry);
}
