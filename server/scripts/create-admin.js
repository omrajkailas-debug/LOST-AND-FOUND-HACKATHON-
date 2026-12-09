import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { db } from '../database/database.js';

const name=(process.env.ADMIN_NAME||'').trim();
const email=(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
const password=process.env.ADMIN_PASSWORD||'';

if(!name||!email||password.length<14){
  console.error('Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 14 characters) in the environment.');
  db.close();
  process.exit(1);
}
if(db.prepare('SELECT id FROM users WHERE email=?').get(email)){
  console.error('That email already has an account. No account was changed.');
  db.close();
  process.exit(1);
}

db.prepare(`INSERT INTO users(full_name,email,password_hash,college_id,department,phone,role) VALUES(?,?,?,?,?,?,?)`)
  .run(name,email,bcrypt.hashSync(password,12),'','','','Administrator');
console.log(`Administrator account created for ${email}.`);
db.close();
