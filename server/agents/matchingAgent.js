export function weightedMatch(scores, weights = { visual:35, description:30, location:15, time:10, attribute:10 }) {
  const totalWeight = Object.values(weights).reduce((a,b)=>a+b,0);
  const score = Math.round((scores.visual*weights.visual + scores.description*weights.description + scores.location*weights.location + scores.time*weights.time + scores.attribute*weights.attribute)/totalWeight);
  return { score: Math.min(score,100), category: score >= 85 ? 'High similarity' : score >= 65 ? 'Medium similarity' : 'Low similarity' };
}
