import { db } from '../database/database.js';
import { analyzeImage } from './imageAgent.js';
import { analyzeDescription } from './descriptionAgent.js';
import { compareLocations } from './locationAgent.js';
import { weightedMatch } from './matchingAgent.js';
import { generateQuestions } from './verificationAgent.js';
import { sendNotification } from './notificationAgent.js';

function log(matchId, reportType, reportId, agent, status, input, output, progress) {
  db.prepare(`INSERT INTO agent_logs(match_id,report_type,report_id,agent_name,status,input_summary,output_summary,progress) VALUES(?,?,?,?,?,?,?,?)`)
    .run(matchId,reportType,reportId,agent,status,JSON.stringify(input).slice(0,500),JSON.stringify(output).slice(0,800),progress);
}

export async function runInvestigation({ reportType, reportId, direction = 'lost' }) {
  const userTable = reportType === 'lost' ? 'lost_items' : 'found_items';
  const oppositeTable = reportType === 'lost' ? 'found_items' : 'lost_items';
  const report = db.prepare(`SELECT * FROM ${userTable} WHERE id=?`).get(reportId);
  if (!report) throw new Error('Report not found');

  const image = await analyzeImage({
    imagePath: report.image_path,
    description: report.description,
    category: report.category,
    brand: report.brand,
    color: report.color,
    characteristics: report.characteristics
  });
  db.prepare(`INSERT INTO image_analysis(report_type,report_id,object_name,category,primary_color,secondary_color,visible_features,description,confidence,raw_json) VALUES(?,?,?,?,?,?,?,?,?,?)`)
    .run(reportType,reportId,image.object||'',image.category||'',image.primary_color||'',image.secondary_color||'',JSON.stringify(image.visible_features||[]),image.description||'',image.confidence||0.72,JSON.stringify(image));
  log(null,reportType,reportId,'Image Detective','Completed',{ reportId },image,18);

  const candidates = db.prepare(`SELECT * FROM ${oppositeTable}`).all();
  for (const candidate of candidates) {
    const desc = analyzeDescription(report, candidate);
    const location = compareLocations(report, candidate);
    log(null,reportType,reportId,'Description Analysis','Completed',{ item: report.item_name },desc,36);
    log(null,reportType,reportId,'Location Intelligence','Completed',{ location: report.location },location,52);

    let categoryScore = 100;
    if (report.category !== candidate.category) categoryScore = 30;
    const colors = `${report.color || ''} ${report.description || ''}`.toLowerCase();
    const candidateText = `${candidate.color || ''} ${candidate.description || ''}`.toLowerCase();
    const visual = report.category === candidate.category && colors.split(/\W+/).some(v => v && v !== 'unknown' && candidateText.includes(v)) ? 82 : 58;
    const date = reportType === 'lost' ? report.date_lost : candidate.date_lost;
    const candidateDate = reportType === 'lost' ? candidate.date_found : report.date_found;
    const timeScore = date && candidateDate && date === candidateDate ? 95 : date && candidateDate ? 55 : 40;
    const attrScore = Math.round((categoryScore + (report.brand && candidate.brand && report.brand.toLowerCase()===candidate.brand.toLowerCase() ? 100 : 45)) / 2);
    const result = weightedMatch({ visual, description:desc.score, location:location.score, time:timeScore, attribute:attrScore });

    if (result.score >= 65) {
      const lostId = reportType === 'lost' ? reportId : candidate.id;
      const foundId = reportType === 'found' ? reportId : candidate.id;
      const existing = db.prepare(`SELECT id FROM ai_matches WHERE lost_id=? AND found_id=?`).get(lostId,foundId);
      let matchId;
      if (existing) {
        matchId = existing.id;
        db.prepare(`UPDATE ai_matches SET overall_score=?,visual_score=?,description_score=?,location_score=?,time_score=?,attribute_score=?,explanation=?,matching_features=?,conflicting_features=?,status=? WHERE id=?`)
          .run(result.score,visual,desc.score,location.score,timeScore,attrScore,`AI ranked this as ${result.category.toLowerCase()} based on item attributes, description, and location.`,JSON.stringify(desc.keywords),JSON.stringify(categoryScore<100?[`Category differs: ${report.category} vs ${candidate.category}`]:[]), 'Potential', matchId);
      } else {
        const inserted = db.prepare(`INSERT INTO ai_matches(lost_id,found_id,overall_score,visual_score,description_score,location_score,time_score,attribute_score,explanation,matching_features,conflicting_features,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(lostId,foundId,result.score,visual,desc.score,location.score,timeScore,attrScore,`AI ranked this as ${result.category.toLowerCase()} based on item attributes, description, and location.`,JSON.stringify(desc.keywords),JSON.stringify(categoryScore<100?[`Category differs: ${report.category} vs ${candidate.category}`]:[]),'Potential');
        matchId = inserted.lastInsertRowid;
      }

      const lost = db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(lostId);
      log(matchId,reportType,reportId,'Matching Agent','Completed',{ candidates:candidates.length },result,72);
      const questions = generateQuestions(lost);
      db.prepare(`DELETE FROM verification_questions WHERE match_id=?`).run(matchId);
      questions.forEach(q=>db.prepare(`INSERT INTO verification_questions(match_id,question,private_answer) VALUES(?,?,?)`).run(matchId,q.question,q.answer));
      log(matchId,reportType,reportId,'Verification Agent','Completed',{ questions:questions.length },{ status:'Questions generated' },88);
      sendNotification(lost.user_id,'Potential match found',`A ${result.category.toLowerCase()} candidate was found for ${lost.item_name}.`, 'Match', matchId);
      log(matchId,reportType,reportId,'Notification Agent','Completed',{ userId:lost.user_id },{ delivered:true },100);
    }
  }
  return { reportId, reportType, candidates:candidates.length };
}
