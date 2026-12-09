function tokens(text) {
  return new Set((text || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2));
}
export function analyzeDescription(a, b) {
  const sa = tokens(`${a.item_name} ${a.description} ${a.brand} ${a.characteristics}`);
  const sb = tokens(`${b.item_name} ${b.description} ${b.brand} ${b.characteristics}`);
  if (!sa.size || !sb.size) return { score: 20, keywords: [] };
  let common = 0;
  sa.forEach(t => { if (sb.has(t)) common++; });
  const union = new Set([...sa, ...sb]).size;
  const score = Math.round((common / union) * 100);
  return { score: common ? Math.max(score, 55) : 20, keywords: [...sa].filter(t => sb.has(t)).slice(0, 8) };
}
