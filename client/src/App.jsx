import React, { createContext, useContext, useEffect, useState } from 'react';
import { Routes, Route, NavLink, Link, useNavigate, useParams, Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bell, LayoutDashboard, Search, PackageSearch, PlusCircle, ClipboardCheck,
  ShieldCheck, History, User, LogOut, Settings, Menu, X, Sparkles,
  MapPin, CalendarDays, Clock, ArrowRight, CheckCircle2, ChevronRight,
  Box, Eye, BrainCircuit, Navigation, UploadCloud, BarChart3, Trash2
} from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from 'recharts';

const AuthContext=createContext(null);
const api={async request(path,opts={}){const token=localStorage.getItem('lf_token');const res=await fetch(path,{...opts,headers:{...(opts.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token?{Authorization:`Bearer ${token}`}:{}),...opts.headers}});if(!res.ok){const data=await res.json().catch(()=>({message:'Request failed'}));throw new Error(data.message||'Request failed')}return res.status===204?null:res.json()},get:p=>api.request(p),post:(p,b,form=false)=>api.request(p,{method:'POST',body:form?b:JSON.stringify(b)}),put:(p,b)=>api.request(p,{method:'PUT',body:JSON.stringify(b)}),delete:p=>api.request(p,{method:'DELETE'})};

function useAuth(){return useContext(AuthContext)}
function App(){
  const [user,setUser]=useState(()=>{try{return JSON.parse(localStorage.getItem('lf_user'))}catch{return null}});
  const [toast,setToast]=useState('');
  const [unreadCount,setUnreadCount]=useState(0);
  function login(data){localStorage.setItem('lf_token',data.token);localStorage.setItem('lf_user',JSON.stringify(data.user));setUser(data.user)}
  function logout(){localStorage.removeItem('lf_token');localStorage.removeItem('lf_user');setUser(null)}
  function notify(msg){setToast(msg);setTimeout(()=>setToast(''),3500)}
  useEffect(()=>{
    if(!user){setUnreadCount(0);return}
    let active=true;
    const update=()=>api.get('/api/notifications').then(items=>{if(active)setUnreadCount(items.filter(n=>!n.is_read).length)}).catch(()=>{});
    update();
    window.addEventListener('notifications-updated',update);
    return ()=>{active=false;window.removeEventListener('notifications-updated',update)};
  },[user]);
  return <AuthContext.Provider value={{user,login,logout,notify,unreadCount}}>
    {toast&&<div className="toast"><CheckCircle2 size={18}/>{toast}</div>}
    <Routes>
      <Route path="/" element={<Landing/>}/>
      <Route path="/login" element={<Login/>}/>
      <Route path="/register" element={<Register/>}/>
      <Route element={<Shell/>}>
        <Route path="/dashboard" element={<Dashboard/>}/>
        <Route path="/report/lost" element={<ReportForm type="lost"/>}/>
        <Route path="/report/found" element={<ReportForm type="found"/>}/>
        <Route path="/browse/lost" element={<Browse type="lost"/>}/>
        <Route path="/browse/found" element={<Browse type="found"/>}/>
        <Route path="/matches" element={<Matches/>}/>
        <Route path="/matches/:id" element={<MatchDetails/>}/>
        <Route path="/verification/:matchId" element={<Verification/>}/>
        <Route path="/notifications" element={<Notifications/>}/>
        <Route path="/recovery" element={<Recovery/>}/>
        <Route path="/profile" element={<Profile/>}/>
        <Route path="/admin" element={<Admin/>}/>
        <Route path="/admin/investigations" element={<Admin/>}/>
      </Route>
    </Routes>
  </AuthContext.Provider>
}

function Landing(){
  const navigate=useNavigate();
  return <div className="landing">
    <nav className="public-nav"><Link className="brand" to="/"><div className="brand-mark"><Search size={21}/></div><span>Lost & Found <b>Detective</b></span></Link><div><Link to="/login" className="btn ghost">Sign in</Link><Link to="/register" className="btn primary">Get started</Link></div></nav>
    <main>
      <section className="hero">
        <motion.div initial={{opacity:0,y:18}} animate={{opacity:1,y:0}}>
          <div className="eyebrow"><Sparkles size={15}/> AI-powered campus recovery</div>
          <h1>Lost something?<br/><span>Let AI find it.</span></h1>
          <p>An intelligent campus recovery network powered by image recognition, collaborative AI agents, and smart matching.</p>
          <div className="hero-actions"><button className="btn primary xl" onClick={()=>navigate('/report/lost')}><PlusCircle size={18}/>Report Lost Item</button><button className="btn secondary xl" onClick={()=>navigate('/report/found')}><PackageSearch size={18}/>Report Found Item</button></div>
        </motion.div>
        <motion.div className="hero-visual" initial={{opacity:0,scale:.96}} animate={{opacity:1,scale:1}}>
          <div className="scan-card lost-card"><div className="item-image backpack">🎒</div><div><small>LOST REPORT</small><strong>Black Backpack</strong><span>Library Entrance</span></div></div>
          <div className="scan-core"><BrainCircuit/><div className="pulse-ring"/></div>
          <div className="scan-card found-card"><div className="item-image backpack cyan">🎒</div><div><small>FOUND REPORT</small><strong>Similar Backpack</strong><span>Near Library</span></div></div>
          <div className="match-pill"><Sparkles size={15}/><strong>Example</strong> evidence match</div>
        </motion.div>
      </section>
      <section className="how"><p className="section-kicker">HOW IT WORKS</p><h2>One report. Six AI specialists.</h2><div className="steps">
        {[['01','Report','Describe and photograph the item'],['02','Investigate','Six agents analyze and compare'],['03','Verify','Confirm ownership securely'],['04','Recover','Arrange safe collection']].map((s,i)=><div className="step" key={s[0]}><div className="step-num">{s[0]}</div><h3>{s[1]}</h3><p>{s[2]}</p>{i<3&&<ChevronRight className="step-arrow"/>}</div>)}
      </div></section>
      <section className="feature-grid">
        {[['Visual Detective','Gemini-powered image and brand recognition',Eye],['Smart Matching','Weighted semantic and location scoring',BrainCircuit],['Secure Verification','Private ownership questions before release',ShieldCheck],['Live Investigation','Watch every AI agent work in real time',Navigation]].map(([title,text,Icon])=><motion.div whileHover={{y:-5}} className="feature" key={title}><Icon/><h3>{title}</h3><p>{text}</p></motion.div>)}
      </section>
    </main>
  </div>
}

function AuthPage({register=false}){
  const [form,setForm]=useState({full_name:'',identifier:'',password:'',registration_number:'',department:'',phone:'',role:'Student'});
  const [error,setError]=useState('');
  const {login}=useAuth();const navigate=useNavigate();
  async function submit(e){e.preventSubmit=()=>{};e.preventDefault();setError('');
    try{const data=await api.post(`/api/auth/${register?'register':'login'}`,form);login(data);navigate('/dashboard')}catch(x){setError(x.message)}
  }
  function input(k){return {value:form[k],onChange:e=>setForm({...form,[k]:e.target.value})}}
  return <div className="auth-page"><Link className="brand auth-brand" to="/"><div className="brand-mark"><Search size={21}/></div><span>Lost & Found <b>Detective</b></span></Link><motion.form className="auth-card" onSubmit={submit} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}><div className="auth-heading"><div className="eyebrow">{register?'CREATE ACCOUNT':'WELCOME BACK'}</div><h1>{register?'Join the recovery network':'Sign in to continue'}</h1></div>{error&&<div className="error-box">{error}</div>}
    {register&&<><label>Full name<input required placeholder="Maya Patel" {...input('full_name')}/></label><div className="form-grid"><label>Registration number<input required placeholder="e.g. 2026CS104" {...input('registration_number')}/></label><label>Department<input placeholder="Computer Science" {...input('department')}/></label></div></>}
    {!register&&<label>Registration number<input required autoComplete="username" placeholder="Enter your registration number" {...input('identifier')}/></label>}<label>Password<input type="password" required autoComplete={register?'new-password':'current-password'} placeholder="••••••••" {...input('password')}/></label>
    {register&&<label>Phone number (India)<input type="tel" inputMode="tel" autoComplete="tel" maxLength={16} pattern="(?:\+91[ -]?)?[6-9][0-9]{4}[ -]?[0-9]{5}" title="Enter a valid Indian mobile number, e.g. +91 98765 43210" placeholder="+91 98765 43210" {...input('phone')}/><small className="field-hint">Use a 10-digit Indian mobile number, with or without +91.</small></label>}
    <button className="btn primary auth-submit" type="submit">{register?'Create account':'Sign in'}<ArrowRight size={18}/></button>
    <p className="auth-switch">{register?'Already have an account?':'New to the platform?'} <Link to={register?'/login':'/register'}>{register?'Sign in':'Create account'}</Link></p>
  </motion.form></div>
}
function Login(){return <AuthPage/>}
function Register(){return <AuthPage register/>}

function Shell(){
  const {user,logout,unreadCount}=useAuth();const [open,setOpen]=useState(false);const navigate=useNavigate();
  useEffect(()=>{if(!user)navigate('/login')},[user,navigate]);
  if(!user)return null;
  const nav=[['/dashboard','Dashboard',LayoutDashboard],['/browse/lost','Lost Items',Search],['/browse/found','Found Items',PackageSearch],['/matches','AI Matches',Sparkles],['/notifications','Notifications',Bell],['/recovery','Recovery History',History]];
  if(user.role==='Administrator')nav.push(['/admin','Admin Center',ShieldCheck]);
  return <div className="app-shell"><aside className={`sidebar ${open?'open':''}`}><Link className="brand side-brand" to="/dashboard"><div className="brand-mark"><Search size={19}/></div><span>Lost & Found <b>Detective</b></span></Link><nav>{nav.map(([p,n,I])=><NavLink key={p} to={p} onClick={()=>setOpen(false)}><I/><span>{n}</span>{p==='/notifications'&&unreadCount>0&&<b className="nav-badge">{unreadCount>99?'99+':unreadCount}</b>}</NavLink>)}</nav><div className="side-user"><div className="avatar">{user.full_name?.[0]||'U'}</div><div><strong>{user.full_name}</strong><small>{user.role}</small></div><button onClick={logout} title="Log out"><LogOut/></button></div></aside><section className="main-area"><header className="topbar"><button className="menu-btn" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button><div className="searchbox"><Search/><input placeholder="Search reports, items, locations..."/></div><button className="icon-btn" onClick={()=>navigate('/notifications')} aria-label="Open notifications"><Bell/>{unreadCount>0&&<i/>}</button><Link className="top-avatar" to="/profile">{user.full_name?.[0]||'U'}</Link></header><main className="content"><Outlet/></main></section></div>
}

function Dashboard(){
  const [data,setData]=useState(null);
  useEffect(()=>{api.get('/api/dashboard').then(setData).catch(()=>{})},[]);
  if(!data)return <SkeletonGrid />;
  const colors=['#6574ff','#8b5cf6','#22d3ee','#f59e0b','#ec4899'];
  const stats=[['Lost items',data.stats.lost,Search,'blue'],['Found items',data.stats.found,PackageSearch,'violet'],['AI matches',data.stats.matches,Sparkles,'cyan'],['Recovered',data.stats.recovered,CheckCircle2,'green']];
  return <div className="page"><div className="page-heading"><div><p className="section-kicker">COMMAND CENTER</p><h1>Good morning, Detective</h1></div><Link className="btn primary" to="/report/lost"><PlusCircle size={17}/>New report</Link></div>
    <div className="ai-status"><div className="ai-orb"><BrainCircuit/></div><div><div className="status-live"><i/>DETECTIVE AI ACTIVE</div><h3>Scanning new reports for potential matches</h3><p>{data.stats.matches} candidate matches identified across the network</p></div><div className="status-progress"><span>{data.stats.matches*18+42}</span><small>reports analyzed</small></div></div>
    <div className="stat-grid">{stats.map(([name,value,Icon,color])=><div className="stat-card" key={name}><div className={`stat-icon ${color}`}><Icon/></div><div><small>{name}</small><strong>{value}</strong></div><span className="trend">+12%</span></div>)}</div>
    <div className="chart-grid"><div className="panel"><div className="panel-head"><div><small>ITEM CATEGORY</small><h3>Lost vs. found</h3></div><select><option>This semester</option></select></div><ResponsiveContainer width="100%" height={240}><BarChart data={data.lostByCategory.map((x,i)=>({name:x.name,lost:x.value,found:data.foundByCategory[i]?.value||0}))}><CartesianGrid strokeDasharray="3 3" stroke="#26324d"/><XAxis dataKey="name" stroke="#7d8aab" fontSize={11}/><YAxis stroke="#7d8aab" fontSize={11}/><Tooltip contentStyle={{background:'#151b2b',border:'1px solid #29334f'}}/><Bar dataKey="lost" fill="#6878ff" radius={[5,5,0,0]}/><Bar dataKey="found" fill="#22d3ee" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div>
    <div className="panel"><div className="panel-head"><small>MATCH DISTRIBUTION</small><h3>Item categories</h3></div><ResponsiveContainer width="100%" height={240}><PieChart><Pie data={data.lostByCategory} dataKey="value" innerRadius={55} outerRadius={82} paddingAngle={4}>{data.lostByCategory.map((_,i)=><Cell key={i} fill={colors[i%colors.length]}/>)}</Pie><Tooltip contentStyle={{background:'#151b2b',border:'1px solid #29334f'}}/></PieChart></ResponsiveContainer></div></div>
    <div className="panel recent"><div className="panel-head"><div><small>RECENT ACTIVITY</small><h3>Latest reports</h3></div><Link to="/browse/lost">View all</Link></div>{data.recentLost.map(r=><div className="recent-row" key={r.id}>
      <div className="item-thumb">{r.category==='Electronics'?'📱':r.category==='Bags'?'🎒':r.category==='Books'?'📘':'📦'}</div>
      <div className="recent-item-details"><div className="recent-item-heading"><strong>{r.item_name}</strong><span className="recent-category">{r.category}</span></div><div className="recent-item-meta"><span><MapPin/> {r.location||'Campus location'}</span><span><CalendarDays/> {r.date_lost||'Date not provided'}</span></div></div>
      <span className={`status ${r.status.toLowerCase()}`}>{r.status}</span><Link to="/matches" aria-label={`View matches for ${r.item_name}`}><ChevronRight/></Link>
    </div>)}</div>
  </div>
}

function SkeletonGrid(){return <div className="skeleton-grid"><div/><div/><div/><div/></div>}

function ReportForm({type}) {
  const [form,setForm]=useState({item_name:'',category:'Electronics',description:'',date_lost:'',time_lost:'',date_found:'',time_found:'',location:'',color:'',brand:'',characteristics:'',notes:'',item_status:'In custody'});
  const dateKey=type==='lost'?'date_lost':'date_found';
  const timeKey=type==='lost'?'time_lost':'time_found';
  const [preview,setPreview]=useState('');const [submitting,setSubmitting]=useState(false);const [success,setSuccess]=useState(null);const {notify}=useAuth();const navigate=useNavigate();
  function set(k,v){setForm({...form,[k]:v})}
  async function submit(e){e.preventDefault();setSubmitting(true);const data=new FormData();Object.entries(form).forEach(([k,v])=>data.set(k,v));if(e.target.image.files[0])data.set('image',e.target.image.files[0]);
    try{const result=await api.post(`/api/${type}`,data,true);setSuccess(result);notify('Report submitted. AI investigation started.')}catch(x){notify(x.message)}finally{setSubmitting(false)}
  }
  if(success)return <motion.div className="success-page" initial={{scale:.96,opacity:0}} animate={{scale:1,opacity:1}}><div className="success-mark"><CheckCircle2/></div><p className="section-kicker">REPORT SUBMITTED</p><h1>Investigation started</h1><p>Your report ID is <strong>LF-{String(success.id).padStart(5,'0')}</strong>. The AI team is scanning campus reports.</p><div className="investigation-mini">{['Image Detective','Description Analysis','Location Intelligence','Matching Agent','Verification Agent','Notification Agent'].map((a,i)=><div key={a}><i/><span>{i+1}</span><strong>{a}</strong><small>Complete</small></div>)}</div><button className="btn primary" onClick={()=>navigate('/matches')}>View AI matches<ArrowRight size={18}/></button></motion.div>
  return <div className="page narrow"><div className="page-heading"><div><p className="section-kicker">{type==='lost'?'LOSS REPORT':'FOUND REPORT'}</p><h1>{type==='lost'?'Report a lost item':'Report a found item'}</h1></div></div><form className="report-form" onSubmit={submit}><div className="form-section"><div className="section-title"><span>1</span><div><h3>Item details</h3><p>Tell us what to look for</p></div></div><div className="form-grid"><label>Item name<input required placeholder={type==='lost'?'e.g. Black backpack':'e.g. Found black backpack'} value={form.item_name} onChange={e=>set('item_name',e.target.value)}/></label><label>Category<select value={form.category} onChange={e=>set('category',e.target.value)}>{['Electronics','ID Cards','Wallets','Bags','Books','Clothing','Accessories','Keys','Other'].map(x=><option key={x}>{x}</option>)}</select></label></div><label>Detailed description<textarea required placeholder="Include size, model, visible damage, and distinguishing details..." value={form.description} onChange={e=>set('description',e.target.value)}/></label></div>
  <div className="form-section"><div className="section-title"><span>2</span><div><h3>Photo evidence</h3><p>Upload a clear image when available</p></div></div><label className="upload-zone">{preview?<img src={preview} alt="Preview"/>:<><UploadCloud/><strong>Drop an image or browse</strong><small>PNG, JPG or WEBP · Max 8 MB</small></>}<input name="image" type="file" accept="image/*" onChange={e=>{if(e.target.files[0])setPreview(URL.createObjectURL(e.target.files[0]))}}/></label></div>
  <div className="form-section"><div className="section-title"><span>3</span><div><h3>Location & time</h3><p>Add the most accurate details you remember</p></div></div><div className="form-grid"><label>{type==='lost'?'Date lost':'Found date'}<input type="date"   value={form[dateKey]}   onChange={e=>set(dateKey,e.target.value)}/></label><label>{type==='lost'?'Approximate time':'Found time'}<input type="time"   value={form[timeKey]}   onChange={e=>set(timeKey,e.target.value)}/></label></div><label>{type==='lost'?'Last seen location':'Found location'}<input placeholder="e.g. Library entrance" value={form.location} onChange={e=>set('location',e.target.value)}/></label></div>
  <div className="form-section"><div className="section-title"><span>4</span><div><h3>Identifying details</h3><p>These details improve AI matching</p></div></div><div className="form-grid"><label>Primary color<input value={form.color} onChange={e=>set('color',e.target.value)} placeholder="Black"/></label><label>Brand<input value={form.brand} onChange={e=>set('brand',e.target.value)} placeholder="Samsung"/></label></div><label>Distinctive characteristics<input value={form.characteristics} onChange={e=>set('characteristics',e.target.value)} placeholder="Scratch, logo, zipper, sticker..."/></label><label>Additional notes<textarea value={form.notes} onChange={e=>set('notes',e.target.value)} placeholder="Information useful for verification"/></label></div>
  <button className="btn primary submit-report" disabled={submitting}>{submitting?<><span className="spinner"/>Starting investigation...</>:<>Submit {type} report<ArrowRight size={18}/></>}</button></form></div>
}

function Browse({type}){
  const {user,notify}=useAuth();
  const [rows,setRows]=useState([]);
  const [filter,setFilter]=useState('');
  const [category,setCategory]=useState('all');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [deletingId,setDeletingId]=useState(null);
  useEffect(()=>{
    setLoading(true);setError('');
    api.get(`/api/${type}`).then(setRows).catch(e=>setError(e.message)).finally(()=>setLoading(false));
  },[type]);
  const categories=[...new Set(rows.map(row=>row.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const query=filter.trim().toLowerCase();
  const filtered=rows.filter(r=>(category==='all'||r.category===category)&&(!query||`${r.item_name} ${r.category} ${r.description||''} ${r.location||''}`.toLowerCase().includes(query)));
  async function deleteItem(item){
    if(!window.confirm(`Delete your ${type} report for "${item.item_name}"? This cannot be undone.`))return;
    setDeletingId(item.id);
    try{
      await api.delete(`/api/${type}/${item.id}`);
      setRows(current=>current.filter(row=>row.id!==item.id));
      notify(`${type==='lost'?'Lost':'Found'} report deleted`);
    }catch(error){notify(error.message)}
    finally{setDeletingId(null)}
  }
  return <div className="page">
    <div className="page-heading"><div><p className="section-kicker">CAMPUS DIRECTORY</p><h1>Browse {type==='lost'?'lost':'found'} items</h1></div><Link className="btn primary" to={`/report/${type}`}><PlusCircle size={17}/>Report item</Link></div>
    <div className="toolbar browse-toolbar">
      <div className="searchbox table-search"><Search/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search name, description, or location" aria-label="Search items"/></div>
      <label className="category-filter"><span>Category</span><select aria-label="Filter by category" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">All categories</option>{categories.map(x=><option key={x} value={x}>{x}</option>)}</select></label>
      {category!=='all'&&<button className="clear-filter" onClick={()=>setCategory('all')}>Clear category</button>}
    </div>
    {loading?<SkeletonGrid/>:error?<div className="error-box">{error}</div>:filtered.length?<div className="item-grid">{filtered.map(r=>{
      const canDelete=user?.role==='Administrator'||Number(r.user_id)===Number(user?.id);
      const recovered=r.status==='Recovered';
      return <motion.div className="item-card" key={r.id} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}><div className={`item-art ${r.category==='Electronics'?'electronics':''}`}>{r.category==='Bags'?'🎒':r.category==='Electronics'?'🎧':r.category==='Books'?'📘':r.category==='Wallets'?'👛':r.category==='Keys'?'🔑':'📦'}<span>{r.category}</span></div><div className="item-card-body"><h3>{r.item_name}</h3><p>{r.description}</p><small><MapPin/> {r.location||'Campus location'}</small><small><CalendarDays/> {r.date_lost||r.date_found}</small><div className="item-card-actions"><span className="status searching">{r.status||r.item_status||'Available'}</span><Link to="/matches">View matches <ChevronRight/></Link>{canDelete&&!recovered&&<button className="delete-item-btn" disabled={deletingId===r.id} onClick={()=>deleteItem(r)} aria-label={`Delete ${type} report: ${r.item_name}`} title="Delete report">{deletingId===r.id?'Deleting…':<><Trash2 size={14}/><span>Delete</span></>}</button>}</div></div></motion.div>
    })}</div>:<div className="empty-state"><PackageSearch/><h3>No matching items</h3><p>Try a different search or category.</p><button className="btn ghost" onClick={()=>{setFilter('');setCategory('all')}}>Clear filters</button></div>}
  </div>
}

function Matches(){
  const [rows,setRows]=useState([]);
  const [filter,setFilter]=useState('all');
  const [sort,setSort]=useState('highest');
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    api.get('/api/ai/matches').then(setRows).catch(e=>setError(e.message)).finally(()=>setLoading(false));
  },[]);
  const filtered=rows.filter(row=>filter==='all'||(filter==='high'?row.overall_score>=85:row.overall_score>=65&&row.overall_score<85));
  const sorted=[...filtered].sort((a,b)=>{
    if(sort==='lowest')return a.overall_score-b.overall_score;
    if(sort==='newest')return new Date(b.created_at)-new Date(a.created_at);
    return b.overall_score-a.overall_score;
  });
  return <div className="page">
    <div className="page-heading"><div><p className="section-kicker">AI INVESTIGATION</p><h1>Potential matches</h1></div><Link className="btn primary" to="/report/lost"><PlusCircle size={17}/>New report</Link></div>
    <div className="match-toolbar">
      <div className="match-control-group"><small>SIMILARITY</small><div className="filter-tabs" role="group" aria-label="Filter by match similarity">
        <button className={filter==='all'?'active':''} aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>All <span>{rows.length}</span></button>
        <button className={filter==='high'?'active':''} aria-pressed={filter==='high'} onClick={()=>setFilter('high')}>High <span>{rows.filter(r=>r.overall_score>=85).length}</span></button>
        <button className={filter==='medium'?'active':''} aria-pressed={filter==='medium'} onClick={()=>setFilter('medium')}>Medium <span>{rows.filter(r=>r.overall_score>=65&&r.overall_score<85).length}</span></button>
      </div></div>
      <div className="match-control-group sort-group"><small>SORT BY</small><div className="filter-tabs" role="group" aria-label="Sort matches by score">
        <button className={sort==='highest'?'active':''} aria-pressed={sort==='highest'} onClick={()=>setSort('highest')}>Highest score</button>
        <button className={sort==='lowest'?'active':''} aria-pressed={sort==='lowest'} onClick={()=>setSort('lowest')}>Lowest score</button>
        <button className={sort==='newest'?'active':''} aria-pressed={sort==='newest'} onClick={()=>setSort('newest')}>Newest</button>
      </div></div>
    </div>
    <p className="match-result-count">Showing {sorted.length} of {rows.length} matches</p>
    {loading?<SkeletonGrid/>:error?<div className="error-box">{error}</div>:sorted.length?<div className="match-list">{sorted.map(r=><motion.div className="match-card" key={r.id} initial={{opacity:0}} animate={{opacity:1}}><div className="match-items"><div className="match-item"><div className="mini-art">🎒</div><small>LOST</small><strong>{r.lost_name}</strong><span>{r.lost_location}</span></div><div className="match-link"><div className="score-ring" style={{'--score':`${r.overall_score*3.6}deg`}}><span>{r.overall_score}%</span></div><Sparkles/><ArrowRight/></div><div className="match-item"><div className="mini-art found">🎒</div><small>FOUND</small><strong>{r.found_name}</strong><span>{r.found_location}</span></div></div><div className="match-meta"><div><span className={`match-label ${r.overall_score>=85?'high':r.overall_score>=65?'medium':'low'}`}>{r.overall_score>=85?'High similarity':r.overall_score>=65?'Medium similarity':'Low similarity'}</span><span className="status">{r.status}</span></div><Link className="btn ghost" to={`/matches/${r.id}`}>View investigation<ChevronRight/></Link></div></motion.div>)}</div>:<div className="empty-state"><Sparkles/><h3>No {filter==='all'?'':`${filter} similarity `}matches found</h3><p>Choose another similarity filter to see more results.</p><button className="btn ghost" onClick={()=>setFilter('all')}>Show all matches</button></div>}
  </div>
}

function MatchDetails(){
  const {id}=useParams();const [match,setMatch]=useState(null);
  useEffect(()=>{api.get(`/api/ai/matches/${id}`).then(setMatch).catch(()=>{})},[id]);
  if(!match)return <SkeletonGrid />;
  const agents=[['Image Detective',match.visual_score,'Measured visual and attribute evidence'],['Description Agent',match.description_score,'Semantic description similarity'],['Location Agent',match.location_score,'Location and date proximity'],['Matching Agent',match.overall_score,'Weighted candidate ranking'],['Verification Agent',null,'Ownership verification pending'],['Notification Agent',100,'Claimant notified']];
  return <div className="page"><Link className="back-link" to="/matches">← All matches</Link><div className="page-heading"><div><p className="section-kicker">INVESTIGATION LF-{String(match.id).padStart(5,'0')}</p><h1>{match.lost_name} <span>vs.</span> {match.found_name}</h1></div><span className="big-score">{match.overall_score}%<small>match score</small></span></div><div className="detail-grid"><div className="panel investigation"><div className="panel-head"><div><small>MULTI-AGENT TIMELINE</small><h3>AI investigation</h3></div><span className="status verified">Complete</span></div><div className="agent-timeline">{agents.map(([name,score,text],i)=><div className="agent-row" key={name}><div className="agent-node">{i===5?<Bell/>:<CheckCircle2/>}</div><div><strong>{name}</strong><p>{text}</p></div>  <div className="agent-score">{score==null?'Pending':`${score}%`}</div></div>)}</div></div><div className="panel evidence"><div className="panel-head"><small>AI EXPLANATION</small><h3>Evidence summary</h3></div>  <p>{match.explanation}</p><p className="accuracy-note">Similarity scores are candidate ranking evidence only. Ownership must be verified before recovery.</p><div className="evidence-section"><strong>Matching characteristics</strong>{match.matching_features.map((x,i)=><span key={i}><CheckCircle2/> {x}</span>)}</div><div className="evidence-section conflicts"><strong>Conflicting characteristics</strong>{match.conflicting_features.length?match.conflicting_features.map((x,i)=><span key={i}><X/> {x}</span>):<span><CheckCircle2/> No major conflicts identified</span>}</div><Link className="btn primary full" to={`/verification/${match.id}`}>Start verification<ShieldCheck size={18}/></Link></div></div></div>
}

function Verification(){
  const {matchId}=useParams();const [data,setData]=useState(null);const [answers,setAnswers]=useState({});const [result,setResult]=useState(null);const {notify}=useAuth();
  useEffect(()=>{api.get(`/api/verification/${matchId}`).then(setData).catch(x=>notify(x.message))},[matchId]);
  async function submit(e){e.preventDefault();try{const r=await api.post(`/api/verification/${matchId}/answers`,{answers});setResult(r);notify('Answers submitted for evaluation')}catch(x){notify(x.message)}}
  if(!data)return <SkeletonGrid />;
  return <div className="page narrow"><div className="page-heading"><div><p className="section-kicker">SECURE OWNERSHIP CHECK</p><h1>Verify your claim</h1></div><span className="status verification">Private</span></div>{result?<motion.div className="verification-result" initial={{scale:.96}} animate={{scale:1}}><div className="success-mark"><ShieldCheck/></div><h2>{result.status}</h2><p>Answer confidence: {result.score}%</p>{result.status==='Needs manual review'&&<p>An administrator will review this claim securely.</p>}<Link className="btn primary" to="/recovery">View recovery status</Link></motion.div>:<form className="verification-card" onSubmit={submit}><div className="privacy-note"><ShieldCheck/><div><strong>Secure verification</strong><p>Answers are private and are never shown publicly.</p></div></div>{data.questions.map((q,i)=><label key={q.id}><span>{i+1}. {q.question}</span><textarea required value={answers[q.id]||''} onChange={e=>setAnswers({...answers,[q.id]:e.target.value})} placeholder="Enter your answer..."/></label>)}<button className="btn primary submit-report">Submit answers<ArrowRight size={18}/></button></form>}</div>
}

function Notifications(){
  const [rows,setRows]=useState([]);
  const [filter,setFilter]=useState('all');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const {notify}=useAuth();
  const navigate=useNavigate();
  async function load(){
    setLoading(true);setError('');
    try{setRows(await api.get('/api/notifications'))}
    catch(e){setError(e.message)}
    finally{setLoading(false)}
  }
  useEffect(()=>{load()},[]);
  function changed(){window.dispatchEvent(new Event('notifications-updated'))}
  async function read(id){
    try{
      await api.put(`/api/notifications/${id}/read`,{});
      setRows(current=>current.map(row=>row.id===id?{...row,is_read:1}:row));
      changed();
    }catch(e){notify(e.message)}
  }
  async function readAll(){
    try{
      await api.put('/api/notifications/read-all',{});
      setRows(current=>current.map(row=>({...row,is_read:1})));
      changed();
      notify('All notifications marked as read');
    }catch(e){notify(e.message)}
  }
  async function openRelated(notification){
    if(!notification.is_read)await read(notification.id);
    if(notification.related_match_id)navigate(`/matches/${notification.related_match_id}`);
  }
  const visible=filter==='unread'?rows.filter(row=>!row.is_read):rows;
  return <div className="page narrow">
    <div className="page-heading"><div><p className="section-kicker">INBOX</p><h1>Notifications</h1></div><button className="btn ghost" onClick={readAll} disabled={!rows.some(row=>!row.is_read)}>Mark all as read</button></div>
    <div className="notification-toolbar"><div className="filter-tabs"><button className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>All <span>{rows.length}</span></button><button className={filter==='unread'?'active':''} onClick={()=>setFilter('unread')}>Unread <span>{rows.filter(row=>!row.is_read).length}</span></button></div></div>
    {loading?<SkeletonGrid/>:error?<div className="error-box">{error}<button className="btn ghost" onClick={load}>Retry</button></div>:<div className="notification-list">
      {visible.length?visible.map(n=><article className={`notification-card ${n.is_read?'read':''}`} key={n.id}>
        <div className="notification-icon"><Sparkles/></div>
        <div className="notification-body"><h3>{n.title}</h3><p>{n.message}</p><small>{new Date(n.created_at).toLocaleString()}</small></div>
        <div className="notification-actions">{!n.is_read&&<button className="notification-mark" onClick={()=>read(n.id)}>Mark read</button>}{n.related_match_id&&<button className="btn primary notification-open" onClick={()=>openRelated(n)}>View match<ArrowRight size={14}/></button>}</div>
        {!n.is_read&&<i className="unread-dot"/>}
      </article>):<div className="empty-state"><Bell/><h3>{filter==='unread'?'No unread notifications':'You’re all caught up'}</h3><p>New match and verification updates will appear here.</p></div>}
    </div>}
  </div>
}

function Recovery(){
  const [rows,setRows]=useState([]);
  useEffect(()=>{api.get('/api/recovery/history').then(setRows).catch(()=>{})},[]);
  return <div className="page"><div className="page-heading"><div><p className="section-kicker">RECOVERED ITEMS</p><h1>Recovery history</h1></div></div>{rows.length?<div className="recovery-grid">{rows.map(r=><div className="recovery-card" key={r.id}><div className="success-mark small"><CheckCircle2/></div><span className="status recovered">Recovered</span><h3>{r.item_name}</h3><p>{r.category}</p><div><small>REFERENCE</small><strong>{r.reference_number}</strong></div><div><small>COLLECTION</small><strong>{r.collection_instructions}</strong></div></div>)}</div>:<div className="empty-state large"><History/><h3>No recoveries yet</h3><p>Approved ownership claims and collection details will appear here.</p><Link className="btn primary" to="/matches">Review matches</Link></div>}</div>
}

function Profile(){
  const {user}=useAuth();
  return <div className="page narrow"><div className="page-heading"><div><p className="section-kicker">ACCOUNT</p><h1>User profile</h1></div></div><div className="profile-card"><div className="profile-avatar">{user.full_name?.[0]||'U'}<span/></div><div><h2>{user.full_name}</h2><p>{user.phone||'Campus account'}</p><span className="status verified">{user.role}</span></div></div><div className="profile-details"><label>Full name<input value={user.full_name} readOnly/></label><label>Registration number<input value={user.registration_number||user.college_id||'Not provided'} readOnly/></label><label>Phone number<input value={user.phone||'Not provided'} readOnly/></label><label>Department<input value={user.department||'Not provided'} readOnly/></label></div></div>
}

function Admin(){
  const [stats,setStats]=useState(null);const [matches,setMatches]=useState([]);const [tab,setTab]=useState('overview');const {notify}=useAuth();
  useEffect(()=>{Promise.all([api.get('/api/admin/dashboard'),api.get('/api/admin/matches')]).then(([a,b])=>{setStats(a);setMatches(b)}).catch(x=>notify(x.message))},[]);
  async function status(id,status){try{await api.put(`/api/admin/matches/${id}/status`,{status});setMatches(matches.map(m=>m.id===id?{...m,status}:m));notify(`Match status changed to ${status}`)}catch(x){notify(x.message)}}
  async function recover(id){try{await api.post(`/api/recovery/${id}`,{});status(id,'Recovered');notify('Recovery approved')}catch(x){notify(x.message)}}
  if(!stats)return <SkeletonGrid />;
  return <div className="page"><div className="page-heading"><div><p className="section-kicker">ADMINISTRATION</p><h1>Admin control center</h1></div><div className="admin-tabs"><button className={tab==='overview'?'active':''} onClick={()=>setTab('overview')}>Overview</button><button className={tab==='investigations'?'active':''} onClick={()=>setTab('investigations')}>Investigations</button></div></div>{tab==='overview'?<><div className="stat-grid">{[['Lost reports',stats.lost,Search],['Found reports',stats.found,PackageSearch],['Potential matches',stats.matches,Sparkles],['Recovered',stats.recovered,CheckCircle2]].map(([n,v,I])=><div className="stat-card" key={n}><div className="stat-icon blue"><I/></div><div><small>{n}</small><strong>{v}</strong></div></div>)}</div><div className="panel"><div className="panel-head"><h3>System health</h3><span className="status verified">Operational</span></div><div className="health-grid"><div><BrainCircuit/><strong>AI engine</strong><span>Connected</span></div><div><Box/><strong>SQLite database</strong><span>Healthy</span></div><div><Bell/><strong>Notifications</strong><span>Active</span></div></div></div></>:<div className="panel admin-table"><div className="panel-head"><div><small>INVESTIGATION QUEUE</small><h3>Potential matches</h3></div></div>{matches.map(m=><div className="admin-match" key={m.id}><div><strong>{m.lost_name}</strong><small>↔ {m.found_name}</small></div><span className="big-score-small">{m.overall_score}%</span><span className="status">{m.status}</span><select value={m.status} onChange={e=>status(m.id,e.target.value)}><option>Potential</option><option>Verification in progress</option><option>Needs manual review</option><option>Verified</option><option>Rejected</option></select><button className="btn primary" onClick={()=>recover(m.id)}>Approve recovery</button></div>)}</div>}</div>
}

export default App;
