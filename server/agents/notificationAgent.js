import { db } from '../database/database.js';
export function sendNotification(userId, title, message, type='Match', matchId=null) {
  return db.prepare(`INSERT INTO notifications(user_id,title,message,type,related_match_id) VALUES(?,?,?,?,?)`).run(userId,title,message,type,matchId).lastInsertRowid;
}
