export function compareLocations(a, b) {
  const la = (a.location || '').toLowerCase();
  const lb = (b.location || '').toLowerCase();
  if (!la || !lb) return { score: 40, relation: 'Location unavailable' };
  if (la === lb) return { score: 100, relation: 'Exact location match' };
  const wordsA = la.split(/\W+/);
  const common = wordsA.filter(w => w.length > 3 && lb.includes(w));
  return common.length
    ? { score: 82, relation: 'Nearby or related campus location' }
    : { score: 35, relation: 'Different reported locations' };
}
