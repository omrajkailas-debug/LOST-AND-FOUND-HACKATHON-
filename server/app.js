import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db } from './database/database.js';
import { runInvestigation } from './agents/orchestrator.js';
import { evaluateAnswers } from './agents/verificationAgent.js';
import { analyzeDescription } from './agents/descriptionAgent.js';
import { compareLocations } from './agents/locationAgent.js';
import { weightedMatch } from './agents/matchingAgent.js';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '.env') });
dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const configuredSecret = process.env.JWT_SECRET || '';
const allowedOrigins = (process.env.CLIENT_URL || (isProduction ? '' : 'http://localhost:5173'))
  .split(',').map(origin => origin.trim()).filter(Boolean);
if (isProduction) {
  if (configuredSecret.length < 32) throw new Error('Production requires a JWT_SECRET of at least 32 characters');
  if (!process.env.GEMINI_API_KEY) throw new Error('Production requires GEMINI_API_KEY; fallback analysis is disabled for live use');
  if (!allowedOrigins.length || allowedOrigins.includes('*')) throw new Error('Production requires explicit CLIENT_URL origins');
  if (process.env.DEMO_MODE === 'true') throw new Error('DEMO_MODE must be disabled in production');
}

const app = express();
if (isProduction) app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'"]
    }
  }
}));
app.use(cors({
  origin(origin,callback,req) {
    if (!origin) return callback(null, true);
    const normalizeOrigin = value => value.replace(/\/+$/, '');
    const normalizedOrigin = normalizeOrigin(origin);
    if (allowedOrigins.some(allowed => normalizeOrigin(allowed) === normalizedOrigin)) {
      return callback(null, true);
    }
    const forwardedHost = req.get('x-forwarded-host') || req.get('host');
    const forwardedProto = (req.get('x-forwarded-proto') || (req.secure ? 'https' : 'http'))
      .split(',')[0].trim();
    const sameOrigin = forwardedHost
      ? `${forwardedProto}://${forwardedHost.split(',')[0].trim()}`
      : '';
    if (sameOrigin && normalizeOrigin(sameOrigin) === normalizedOrigin) {
      return callback(null, true);
    }
    return callback(new Error('Origin is not allowed by CORS'));
  }
}));
app.use(express.json({ limit:'2mb' }));
app.get('/api/health',(_req,res)=>res.json({status:'ok'}));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = process.env.UPLOADS_PATH ? path.resolve(process.env.UPLOADS_PATH) : path.join(__dirname,'uploads');
fs.mkdirSync(uploadDir,{recursive:true});

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (_req,file,cb)=>cb(null,`${Date.now()}-${file.originalname.replace(/[^a-z0-9.-]/gi,'_')}`)
});
const upload = multer({storage,limits:{fileSize:8*1024*1024},fileFilter(_req,file,cb){
  if(/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))return cb(null,true);
  const error=new Error('Only JPEG, PNG, WEBP, and GIF images are accepted');
  error.statusCode=400;
  cb(error);
}});

const secret = configuredSecret || 'hackathon-dev-secret';
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isProduction ? 10 : 50,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Try again later.' }
});
function auth(req,res,next){
  const token=(req.headers.authorization||'').replace(/^Bearer\s+/,'');
  if(!token)return res.status(401).json({message:'Authentication required'});
  try{req.user=jwt.verify(token,secret);next();}catch{return res.status(401).json({message:'Invalid or expired token'});}
}
app.use('/uploads',auth,express.static(uploadDir));
function validateImageContent(req,res,next){
  if(!req.file)return next();
  let valid=false;
  try{
    const fd=fs.openSync(req.file.path,'r');
    const header=Buffer.alloc(12);
    const bytes=fs.readSync(fd,header,0,header.length,0);
    fs.closeSync(fd);
    const data=header.subarray(0,bytes);
    valid=(data.length>=8&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))||
      (data.length>=3&&data[0]===0xff&&data[1]===0xd8&&data[2]===0xff)||
      (data.length>=6&&['GIF87a','GIF89a'].includes(data.subarray(0,6).toString('ascii')))||
      (data.length>=12&&data.subarray(0,4).toString('ascii')==='RIFF'&&data.subarray(8,12).toString('ascii')==='WEBP');
  }catch(error){
    return next(error);
  }
  if(valid)return next();
  fs.unlinkSync(req.file.path);
  return res.status(400).json({message:'Uploaded file content is not a supported image'});
}
function admin(req,res,next){
  if(req.user.role!=='Administrator')return res.status(403).json({message:'Administrator access required'});
  next();
}
function safeUser(row){const {password_hash,...user}=row;return {...user,email:user.email?.endsWith('@accounts.local')?null:user.email,registration_number:user.college_id};}

app.post('/api/auth/register', authRateLimit, (req,res)=>{
  const {full_name,password,department,phone,role='Student'}=req.body;
  const registrationNumber=req.body.registration_number??req.body.college_id;
  if(!full_name||!password||password.length<10||!registrationNumber)return res.status(400).json({message:'Name, registration number, and a 10+ character password are required'});
  if(!['Student','Faculty'].includes(role))return res.status(400).json({message:'Role must be Student or Faculty'});
  const normalizedRegistration=String(registrationNumber).trim();
  if(!normalizedRegistration)return res.status(400).json({message:'Registration number is required'});
  const duplicate=db.prepare(`SELECT id FROM users WHERE college_id=? COLLATE NOCASE`).get(normalizedRegistration);
  if(duplicate)return res.status(409).json({message:'Registration number already registered'});
  const suppliedPhone=String(phone||'').trim();
  if(suppliedPhone&&!/^(?:\+91[ -]?)?[6-9][0-9]{4}[ -]?[0-9]{5}$/.test(suppliedPhone))return res.status(400).json({message:'Enter a valid Indian mobile number, e.g. +91 98765 43210'});
  const normalizedPhone=suppliedPhone?`+91${suppliedPhone.replace(/\D/g,'').replace(/^91/,'')}`:'';
  const accountEmail=`reg-${encodeURIComponent(normalizedRegistration.toLowerCase())}@accounts.local`;
  try{
    const result=db.prepare(`INSERT INTO users(full_name,email,password_hash,college_id,department,phone,role) VALUES(?,?,?,?,?,?,?)`).run(full_name,accountEmail,bcrypt.hashSync(password,12),normalizedRegistration,department||'',normalizedPhone,role);
    const user=db.prepare(`SELECT * FROM users WHERE id=?`).get(result.lastInsertRowid);
    const token=jwt.sign({id:user.id,email:user.email,role:user.role,name:user.full_name},secret,{expiresIn:'7d'});
    res.status(201).json({token,user:safeUser(user)});
  }catch(e){res.status(409).json({message:e.message.includes('UNIQUE')?'Email already registered':'Unable to register'});}
});
app.post('/api/auth/login',authRateLimit,(req,res)=>{
  const {password}=req.body;
  const identifier=String(req.body.identifier||req.body.email||'').trim();
  const user=db.prepare(`SELECT * FROM users WHERE email=? COLLATE NOCASE OR college_id=? COLLATE NOCASE`).get(identifier,identifier);
  if(!user||!bcrypt.compareSync(password||'',user.password_hash))return res.status(401).json({message:'Invalid email or password'});
  const token=jwt.sign({id:user.id,email:user.email,role:user.role,name:user.full_name},secret,{expiresIn:'7d'});
  res.json({token,user:safeUser(user)});
});
app.get('/api/auth/profile',auth,(req,res)=>res.json(safeUser(db.prepare(`SELECT * FROM users WHERE id=?`).get(req.user.id))));

function itemRoute(table,reportType){
  app.post(`/api/${reportType}`,auth,upload.single('image'),validateImageContent,async(req,res)=>{
    const body=req.body;
    const fields=table==='lost_items'
      ? ['item_name','category','description','date_lost','time_lost','location','color','brand','characteristics','notes']
      : ['item_name','category','description','date_found','time_found','location','color','brand','characteristics','notes','item_status'];
    if(!body.item_name||!body.category)return res.status(400).json({message:'Item name and category are required'});
    const imagePath=req.file?`/uploads/${req.file.filename}`:'';
    let sql,params;
    if(table==='lost_items'){
      sql=`INSERT INTO lost_items(user_id,item_name,category,description,image_path,date_lost,time_lost,location,color,brand,characteristics,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`;
      params=[req.user.id,body.item_name,body.category,body.description||'',imagePath,body.date_lost||'',body.time_lost||'',body.location||'',body.color||'',body.brand||'',body.characteristics||'',body.notes||''];
    }else{
      sql=`INSERT INTO found_items(user_id,item_name,category,description,image_path,date_found,time_found,location,color,brand,characteristics,notes,item_status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`;
      params=[req.user.id,body.item_name,body.category,body.description||'',imagePath,body.date_found||'',body.time_found||'',body.location||'',body.color||'',body.brand||'',body.characteristics||'',body.notes||'',body.item_status||'In custody'];
    }
    const result=db.prepare(sql).run(...params);
    let investigation={};
    try{investigation=await runInvestigation({reportType,reportId:Number(result.lastInsertRowid)});}catch(e){console.error(e);}
    res.status(201).json({id:Number(result.lastInsertRowid),message:'Report submitted successfully',investigation});
  });
  app.get(`/api/${reportType}`,auth,(_req,res)=>{
    const rows=db.prepare(`SELECT i.*,u.full_name FROM ${table} i JOIN users u ON u.id=i.user_id ORDER BY i.created_at DESC`).all();
    res.json(rows.map(r=>{const {full_name,characteristics,notes,...safe}=r;return {...safe,reporter_full_name:r.user_id===1?full_name:undefined};}));
  });
  app.get(`/api/${reportType}/:id`,auth,(req,res)=>{
    const row=db.prepare(`SELECT i.*,u.full_name,u.email FROM ${table} i JOIN users u ON u.id=i.user_id WHERE i.id=?`).get(req.params.id);
    if(!row)return res.status(404).json({message:'Report not found'});
    const {email,phone,...publicRow}=row;
    res.json(publicRow);
  });
  app.put(`/api/${reportType}/:id`,auth,(req,res)=>{
    const row=db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id);
    if(!row)return res.status(404).json({message:'Report not found'});
    if(row.user_id!==req.user.id&&req.user.role!=='Administrator')return res.status(403).json({message:'Not authorized'});
    const updates=Object.entries(req.body).filter(([k])=>['item_name','category','description','status','item_status','location','color','brand','characteristics','notes'].includes(k));
    if(!updates.length)return res.json(row);
    db.prepare(`UPDATE ${table} SET ${updates.map(([k])=>`${k}=?`).join(',')} WHERE id=?`).run(...updates.map(([,v])=>v),req.params.id);
    res.json(db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id));
  });
  app.delete(`/api/${reportType}/:id`,auth,(req,res,next)=>{
    const row=db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id);
    if(!row)return res.status(404).json({message:'Report not found'});
    if(row.user_id!==req.user.id&&req.user.role!=='Administrator')return res.status(403).json({message:'Not authorized'});
    const matchColumn=table==='lost_items'?'lost_id':'found_id';
    const matches=db.prepare(`SELECT id FROM ai_matches WHERE ${matchColumn}=?`).all(row.id);
    const matchIds=matches.map(match=>match.id);
    if(matchIds.length){
      const placeholders=matchIds.map(()=>'?').join(',');
      const recovered=db.prepare(`SELECT COUNT(*) AS count FROM recovery_records WHERE match_id IN (${placeholders})`).get(...matchIds).count;
      if(recovered)return res.status(409).json({message:'Recovered item reports cannot be deleted'});
    }
    try{
      db.exec('BEGIN IMMEDIATE');
      if(matchIds.length){
        const placeholders=matchIds.map(()=>'?').join(',');
        db.prepare(`DELETE FROM notifications WHERE related_match_id IN (${placeholders})`).run(...matchIds);
        db.prepare(`DELETE FROM agent_logs WHERE match_id IN (${placeholders})`).run(...matchIds);
      }
      db.prepare(`DELETE FROM agent_logs WHERE report_type=? AND report_id=?`).run(reportType,row.id);
      db.prepare(`DELETE FROM image_analysis WHERE report_type=? AND report_id=?`).run(reportType,row.id);
      db.prepare(`DELETE FROM ${table} WHERE id=?`).run(row.id);
      db.exec('COMMIT');
    }catch(error){
      db.exec('ROLLBACK');
      return next(error);
    }
    if(row.image_path?.startsWith('/uploads/')){
      const imageName=path.basename(row.image_path);
      const imagePath=path.join(uploadDir,imageName);
      try{fs.unlinkSync(imagePath)}
      catch(error){
        if(error.code!=='ENOENT'){
          console.error('Report deleted, but its uploaded image could not be removed:',error);
          return res.status(500).json({message:'Report was deleted, but its uploaded image could not be removed'});
        }
      }
    }
    res.status(204).send();
  });
}
itemRoute('lost_items','lost');
itemRoute('found_items','found');

app.post('/api/ai/analyze-image',auth,upload.single('image'),validateImageContent,async(req,res)=>{
  if(!req.file)return res.status(400).json({message:'Image file required'});
  const { analyzeImage }=await import('./agents/imageAgent.js');
  res.json(await analyzeImage({imagePath:`/uploads/${req.file.filename}`,...req.body}));
});
app.post('/api/ai/match/:itemId',auth,async(req,res)=>{
  const lost=db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(req.params.itemId);
  if(lost)return res.json(await runInvestigation({reportType:'lost',reportId:Number(req.params.itemId)}));
  const found=db.prepare(`SELECT * FROM found_items WHERE id=?`).get(req.params.itemId);
  if(found)return res.json(await runInvestigation({reportType:'found',reportId:Number(req.params.itemId)}));
  res.status(404).json({message:'Item not found'});
});
app.get('/api/ai/matches',auth,(req,res)=>{
  const rows=db.prepare(`SELECT m.*,l.item_name lost_name,l.category lost_category,l.location lost_location,l.image_path lost_image,l.status lost_status,f.item_name found_name,f.category found_category,f.location found_location,f.image_path found_image
  FROM ai_matches m JOIN lost_items l ON l.id=m.lost_id JOIN found_items f ON f.id=m.found_id ORDER BY m.overall_score DESC,m.created_at DESC`).all();
  res.json(rows);
});
app.get('/api/ai/matches/:id',auth,(req,res)=>{
  const row=db.prepare(`SELECT m.*,l.item_name lost_name,l.category lost_category,l.location lost_location,l.description lost_description,l.image_path lost_image,l.status lost_status,l.user_id lost_user_id,
  f.item_name found_name,f.category found_category,f.location found_location,f.description found_description,f.image_path found_image,f.status found_status
  FROM ai_matches m JOIN lost_items l ON l.id=m.lost_id JOIN found_items f ON f.id=m.found_id WHERE m.id=?`).get(req.params.id);
  if(!row)return res.status(404).json({message:'Match not found'});
  res.json({...row,matching_features:JSON.parse(row.matching_features||'[]'),conflicting_features:JSON.parse(row.conflicting_features||'[]')});
});
app.get('/api/ai/agents/status',auth,(req,res)=>{
  const logs=db.prepare(`SELECT * FROM agent_logs ORDER BY id DESC LIMIT 60`).all();
  res.json({agents:['Image Detective','Description Analysis','Location Intelligence','Matching Agent','Verification Agent','Notification Agent'],logs});
});

app.post('/api/verification/:matchId/questions',auth,async(req,res)=>{
  if(req.user.role!=='Administrator')return res.status(403).json({message:'Administrator access required'});
  const match=db.prepare(`SELECT * FROM ai_matches WHERE id=?`).get(req.params.matchId);
  if(!match)return res.status(404).json({message:'Match not found'});
  const lost=db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(match.lost_id);
  const {generateQuestions}=await import('./agents/verificationAgent.js');
  const questions=generateQuestions(lost);
  db.prepare(`DELETE FROM verification_questions WHERE match_id=?`).run(match.id);
  questions.forEach(q=>db.prepare(`INSERT INTO verification_questions(match_id,question,private_answer) VALUES(?,?,?)`).run(match.id,q.question,q.answer));
  res.json(db.prepare(`SELECT id,question FROM verification_questions WHERE match_id=?`).all(match.id));
});
app.get('/api/verification/:matchId',auth,(req,res)=>{
  const match=db.prepare(`SELECT * FROM ai_matches WHERE id=?`).get(req.params.matchId);
  if(!match)return res.status(404).json({message:'Match not found'});
  const lost=db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(match.lost_id);
  if(lost.user_id!==req.user.id&&req.user.role!=='Administrator')return res.status(403).json({message:'Not authorized'});
  const questions=db.prepare(`SELECT id,question FROM verification_questions WHERE match_id=?`).all(req.params.matchId);
  res.json({match,questions,status:match.status});
});
app.post('/api/verification/:matchId/answers',auth,(req,res)=>{
  const match=db.prepare(`SELECT * FROM ai_matches WHERE id=?`).get(req.params.matchId);
  if(!match)return res.status(404).json({message:'Match not found'});
  const lost=db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(match.lost_id);
  if(lost.user_id!==req.user.id)return res.status(403).json({message:'Only the claimant can submit answers'});
  db.prepare(`DELETE FROM verification_answers WHERE match_id=?`).run(match.id);
  const questions=db.prepare(`SELECT * FROM verification_questions WHERE match_id=?`).all(match.id);
  const answers=Object.entries(req.body.answers||{}).map(([question_id,answer])=>({question_id:Number(question_id),answer:String(answer)}));
  answers.forEach(a=>{const q=questions.find(x=>x.id===a.question_id);const given=a.answer.toLowerCase();const expected=(q?.private_answer||'').toLowerCase();const words=expected.split(/\W+/).filter(w=>w.length>2);const similarity=words.length?words.filter(w=>given.includes(w)).length/words.length:0;db.prepare(`INSERT INTO verification_answers(match_id,question_id,answer,similarity) VALUES(?,?,?,?)`).run(match.id,a.question_id,a.answer,similarity);});
  const result=evaluateAnswers(answers,questions);
  const status=result.status;
  db.prepare(`UPDATE ai_matches SET status=? WHERE id=?`).run(status,match.id);
  res.json(result);
});

app.get('/api/notifications',auth,(req,res)=>{
  res.json(db.prepare(`SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC`).all(req.user.id));
});
app.put('/api/notifications/:id/read',auth,(req,res)=>{
  const result=db.prepare(`UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?`).run(req.params.id,req.user.id);
  if(!result.changes)return res.status(404).json({message:'Notification not found'});
  res.json({ok:true});
});
app.put('/api/notifications/read-all',auth,(req,res)=>{
  const result=db.prepare(`UPDATE notifications SET is_read=1 WHERE user_id=? AND is_read=0`).run(req.user.id);
  res.json({ok:true,updated:result.changes});
});

app.post('/api/recovery/:matchId',auth,(req,res)=>{
  if(req.user.role!=='Administrator')return res.status(403).json({message:'Administrator access required'});
  const match=db.prepare(`SELECT * FROM ai_matches WHERE id=?`).get(req.params.matchId);
  if(!match)return res.status(404).json({message:'Match not found'});
  if(!['Verified','Needs manual review'].includes(match.status))return res.status(409).json({message:'Recovery requires completed ownership verification and administrator review'});
  const lost=db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(match.lost_id);
  const existing=db.prepare(`SELECT * FROM recovery_records WHERE match_id=?`).get(match.id);
  if(existing)return res.json(existing);
  const ref=`LF-${new Date().getFullYear()}-${String(match.id).padStart(5,'0')}`;
  const result=db.prepare(`INSERT INTO recovery_records(match_id,claimant_id,reference_number,collection_instructions,admin_id,status) VALUES(?,?,?,?,?,?)`).run(match.id,lost.user_id,ref,'Collect at Student Affairs Desk, 2nd floor, bring campus ID.',req.user.id,'Approved');
  db.prepare(`UPDATE ai_matches SET status='Recovered' WHERE id=?`).run(match.id);
  db.prepare(`UPDATE lost_items SET status='Recovered' WHERE id=?`).run(match.lost_id);
  db.prepare(`UPDATE found_items SET status='Recovered' WHERE id=?`).run(match.found_id);
  res.status(201).json(db.prepare(`SELECT * FROM recovery_records WHERE id=?`).get(result.lastInsertRowid));
});
app.get('/api/recovery/history',auth,(req,res)=>{
  const rows=req.user.role==='Administrator'
    ? db.prepare(`SELECT r.*,l.item_name,l.category FROM recovery_records r JOIN ai_matches m ON m.id=r.match_id JOIN lost_items l ON l.id=m.lost_id ORDER BY r.created_at DESC`).all()
    : db.prepare(`SELECT r.*,l.item_name,l.category FROM recovery_records r JOIN ai_matches m ON m.id=r.match_id JOIN lost_items l ON l.id=m.lost_id WHERE r.claimant_id=? ORDER BY r.created_at DESC`).all(req.user.id);
  res.json(rows);
});

app.get('/api/admin/dashboard',auth,admin,(req,res)=>{
  res.json({
    lost:db.prepare(`SELECT COUNT(*) c FROM lost_items`).get().c,
    found:db.prepare(`SELECT COUNT(*) c FROM found_items`).get().c,
    matches:db.prepare(`SELECT COUNT(*) c FROM ai_matches`).get().c,
    recovered:db.prepare(`SELECT COUNT(*) c FROM lost_items WHERE status='Recovered'`).get().c,
    pending:db.prepare(`SELECT COUNT(*) c FROM ai_matches WHERE status!='Recovered'`).get().c,
    users:db.prepare(`SELECT COUNT(*) c FROM users`).get().c
  });
});
app.get('/api/admin/reports',auth,admin,(req,res)=>res.json({lost:db.prepare(`SELECT * FROM lost_items ORDER BY created_at DESC`).all(),found:db.prepare(`SELECT * FROM found_items ORDER BY created_at DESC`).all()}));
app.get('/api/admin/matches',auth,admin,(req,res)=>{
  res.json(db.prepare(`SELECT m.*,l.item_name lost_name,l.user_id lost_user_id,f.item_name found_name FROM ai_matches m JOIN lost_items l ON l.id=m.lost_id JOIN found_items f ON f.id=m.found_id ORDER BY m.overall_score DESC`).all());
});
app.put('/api/admin/matches/:id/status',auth,admin,(req,res)=>{
  if(!['Potential','Pending verification','Verification in progress','Needs manual review','Verified','Rejected','Recovered'].includes(req.body.status))return res.status(400).json({message:'Invalid match status'});
  db.prepare(`UPDATE ai_matches SET status=? WHERE id=?`).run(req.body.status,req.params.id);
  res.json(db.prepare(`SELECT * FROM ai_matches WHERE id=?`).get(req.params.id));
});

app.get('/api/dashboard',auth,(req,res)=>{
  const lostByCategory=db.prepare(`SELECT category name,COUNT(*) value FROM lost_items GROUP BY category`).all();
  const foundByCategory=db.prepare(`SELECT category name,COUNT(*) value FROM found_items GROUP BY category`).all();
  res.json({
    stats:{
      lost:db.prepare(`SELECT COUNT(*) c FROM lost_items`).get().c,
      found:db.prepare(`SELECT COUNT(*) c FROM found_items`).get().c,
      matches:db.prepare(`SELECT COUNT(*) c FROM ai_matches`).get().c,
      recovered:db.prepare(`SELECT COUNT(*) c FROM lost_items WHERE status='Recovered'`).get().c,
      pending:db.prepare(`SELECT COUNT(*) c FROM ai_matches WHERE status!='Recovered'`).get().c
    },
    lostByCategory,foundByCategory,recentLost:db.prepare(`SELECT * FROM lost_items ORDER BY created_at DESC LIMIT 5`).all(),recentFound:db.prepare(`SELECT * FROM found_items ORDER BY created_at DESC LIMIT 5`).all()
  });
});

const clientDist = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { maxAge: isProduction ? '1h' : 0 }));
  app.use((req,res,next)=>{
    if(req.method!=='GET'||req.path.startsWith('/api/'))return next();
    res.sendFile(path.join(clientDist,'index.html'),error=>{if(error)next(error)});
  });
}

app.use((err,_req,res,_next)=>{
  console.error(err);
  if(err instanceof multer.MulterError)return res.status(400).json({message:err.code==='LIMIT_FILE_SIZE'?'Image exceeds 8 MB limit':err.message});
  if(err.statusCode)return res.status(err.statusCode).json({message:err.message});
  res.status(500).json({message:'Unexpected server error'});
});

for(const match of db.prepare(`SELECT * FROM ai_matches`).all()){
  const lost=db.prepare(`SELECT * FROM lost_items WHERE id=?`).get(match.lost_id);
  const found=db.prepare(`SELECT * FROM found_items WHERE id=?`).get(match.found_id);
  if(!lost||!found)continue;
  const description=analyzeDescription(lost,found);
  const location=compareLocations(lost,found);
  const categoryScore=lost.category===found.category?100:30;
  const brandMatch=lost.brand&&found.brand&&lost.brand.toLowerCase()===found.brand.toLowerCase();
  const attributeScore=Math.round((categoryScore+(brandMatch?100:45))/2);
  const colorMatch=lost.color&&found.color&&lost.color.toLowerCase()===found.color.toLowerCase();
  const visual=Math.round((categoryScore+(colorMatch?64:35))/2);
  const timeScore=lost.date_lost&&found.date_found&&lost.date_lost===found.date_found?95:55;
  const result=weightedMatch({visual,description:description.score,location:location.score,time:timeScore,attribute:attributeScore});
  const conflicts=[];
  if(categoryScore<100)conflicts.push(`Category differs: ${lost.category} vs ${found.category}`);
  if(location.score<65)conflicts.push(location.relation);
  if(lost.brand&&found.brand&&!brandMatch)conflicts.push(`Brand differs: ${lost.brand} vs ${found.brand}`);
  db.prepare(`UPDATE ai_matches SET overall_score=?,visual_score=?,description_score=?,location_score=?,time_score=?,attribute_score=?,explanation=?,matching_features=?,conflicting_features=? WHERE id=?`)
    .run(result.score,visual,description.score,location.score,timeScore,attributeScore,`Evidence-based ${result.category.toLowerCase()} candidate. The score indicates similarity, not ownership.`,JSON.stringify(description.keywords),JSON.stringify(conflicts),match.id);
}

const port=process.env.PORT||5000;
app.listen(port,()=>console.log(`Lost & Found API running on http://localhost:${port}`));
