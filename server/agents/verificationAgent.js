export function generateQuestions(report) {
  const questions = [];
  if (report.brand) questions.push({ question: `What brand is the ${report.item_name}?`, answer: report.brand });
  if (report.color) questions.push({ question: `What is the item's primary color?`, answer: report.color });
  if (report.characteristics) questions.push({ question: `Can you describe one distinctive physical feature?`, answer: report.characteristics });
  questions.push({ question: 'What additional item-specific detail can you provide?', answer: report.notes || 'Not disclosed publicly' });
  return questions.slice(0, 4);
}
export function evaluateAnswers(answers, questions) {
  let total = 0;
  answers.forEach((answer) => {
    const q = questions.find(x => x.id === answer.question_id);
    if (!q) return;
    const expected = (q.private_answer || '').toLowerCase();
    const given = (answer.answer || '').toLowerCase();
    const expectedWords = expected.split(/\W+/).filter(w=>w.length>2);
    const matches = expectedWords.filter(w=>given.includes(w)).length;
    total += expectedWords.length ? matches / expectedWords.length : 0;
  });
  const score = answers.length ? total / answers.length : 0;
  return { score: Math.round(score * 100), status: score >= 0.7 ? 'Verified' : score >= 0.4 ? 'Needs manual review' : 'Rejected' };
}
