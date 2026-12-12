/* chess-online.js – שחמט ברשת: שמות משתמש, הזמנות, משחק בזמן אמת, וצפייה במשחקים מהיום האחרון, ושידור ישיר של עד 4 משחקים.
   Uses the Firebase JS SDK (anonymous sign-in + Firestore realtime). No chat on purpose. */
(function(){
const CORE=window.ChessCore;if(!CORE)return;
const SDK='https://www.gstatic.com/firebasejs/10.12.2/';
const CFG={apiKey:'AIzaSyAEzeKtx_O0sMlCNdEYCHK7vjwhIo04EXU',authDomain:'pinat-hamischakim.firebaseapp.com',projectId:'pinat-hamischakim',appId:'1:588809490877:web:0d514b89c8a2bf64f4c2d4'};
const KEEP=24*3600*1000; // games stay for one day after the last move
const BAD=['זונה','זין','כוס','שרמוט','מניאק','חרא','מזדיין','זיון','פאק','נאצי','היטלר','fuck','shit','bitch','dick','sex','porn','nazi','hitler'];
const cleanName=n=>{const t=String(n).toLowerCase().replace(/[\s._\-]/g,'');return !BAD.some(w=>t.includes(w))};
const idOf=n=>'p'+[...new TextEncoder().encode(n)].map(b=>b.toString(16).padStart(2,'0')).join('');
const $=id=>document.getElementById(id);
const sqName=sq=>'ABCDEFGH'[sq&7]+((sq>>3)+1);
const PIECE={p:'♟ רגלי',n:'♞ פרש',b:'♝ רץ',r:'♜ צריח',q:'♛ מלכה',k:'♚ מלך'};

let F=null,A=null,db=null,auth=null,me=null,myName='';
let mode='local'; // local | play | watch
let game=null,gameId=null,myColor=null,unsubGame=null,unsubIn=null,unsubOut=null,applied=0,ended=false;
let replay={moves:[],at:0,live:false};

/* ---------- styles + panel ---------- */
const css=document.createElement('style');css.textContent=`
#net{position:fixed;inset:0;z-index:8;display:grid;place-items:center;background:#000a;padding:14px}
#net .box{background:#FFF8EC;color:#241b14;border-radius:22px;padding:20px 22px;width:min(560px,100%);max-height:92vh;overflow:auto;display:flex;flex-direction:column;gap:12px;position:relative}
#net h2{margin:0;font-family:var(--display);color:#F28C28;font-size:28px;text-align:center}
#net h3{margin:4px 0 0;font-family:var(--display);font-size:19px}
#net p{margin:0}
#net .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#net input{flex:1;min-width:150px;border:2px solid #d9c9ad;border-radius:12px;padding:10px 12px;font:500 17px var(--body);color:#241b14;background:#fff}
#net input:focus{outline:none;border-color:#F28C28}
#net .b{border:0;border-radius:12px;padding:10px 16px;font:700 15px var(--body);cursor:pointer;background:#241b14;color:#FFF8EC;min-height:44px}
#net .b.y{background:#FFC94A;color:#241b14}#net .b.g{background:#2BB673;color:#fff}#net .b.r{background:#e2574c;color:#fff}
#net .x{position:absolute;top:10px;left:12px;background:#241b14;color:#fff;border:0;border-radius:50%;width:38px;height:38px;font-size:16px;cursor:pointer}
#net .item{display:flex;justify-content:space-between;align-items:center;gap:8px;background:#f1e6d2;border-radius:12px;padding:8px 10px;flex-wrap:wrap}
#net .item span{font-weight:600}
#net .muted{color:#7a6a55;font-size:14px}
#net .msg{font-weight:700;color:#1E7A55;min-height:1em}#net .msg.bad{color:#c0392b}
#net .safe{background:#e9f7ef;border-radius:12px;padding:8px 12px;font-size:14px}
#netbar{position:fixed;top:calc(64px + env(safe-area-inset-top,0px));left:50%;transform:translateX(-50%);z-index:4;background:#241b14ee;color:#FFF8EC;border-radius:16px;padding:8px 14px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:94vw;font-weight:600}
#netbar .b{border:0;border-radius:10px;padding:7px 12px;font:600 14px var(--body);cursor:pointer;background:#3a2c20;color:#FFF8EC;min-height:38px}
#netbar .b.y{background:#FFC94A;color:#241b14}
#netbar .mv{font-size:14px;color:#FFC94A;min-width:9em;text-align:center}
#invitePop{position:fixed;bottom:calc(80px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:9;background:#FFF8EC;color:#241b14;border-radius:16px;padding:12px 16px;box-shadow:0 10px 30px #0008;display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;font-weight:700}
.bracket{display:flex;gap:12px;overflow-x:auto;padding:6px 2px;align-items:center}
.bcol{display:flex;flex-direction:column;gap:12px;justify-content:space-around;min-width:150px;align-self:stretch}
.bcol .bt{text-align:center;color:#7a6a55;font-size:14px}
.bm{background:#f1e6d2;border-radius:12px;padding:6px 8px;display:flex;flex-direction:column;gap:4px;border:2px solid transparent}
.bm.done{border-color:#e3d2b3}.bm.champ{background:#FFC94A;font:700 20px var(--display);text-align:center;padding:14px 8px}
.bp{background:#fff;border-radius:8px;padding:4px 8px;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bp.win{background:#2BB673;color:#fff}.bp.lose{opacity:.5;text-decoration:line-through}
.bm .b{padding:6px 8px;min-height:34px;font-size:13px}
.lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.ltile{background:#f1e6d2;border-radius:14px;padding:8px;display:flex;flex-direction:column;gap:3px;border:2px solid #e2574c}
.ltile b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini{direction:ltr;display:grid;grid-template-columns:repeat(8,1fr);aspect-ratio:1;border-radius:6px;overflow:hidden;margin-bottom:4px}
.mini span{display:flex;align-items:center;justify-content:center;font-size:clamp(12px,2.2vw,18px);line-height:1}
.mini .l{background:#f3dfb8}.mini .d{background:#b88a5a}.mini .hl{box-shadow:inset 0 0 0 99px rgba(255,214,0,.45)}
.mini .pw{color:#fff;text-shadow:0 0 2px #000,0 0 1px #000}.mini .pb{color:#222}
#invitePop .b{border:0;border-radius:10px;padding:8px 14px;font:700 15px var(--body);cursor:pointer}`;
document.head.appendChild(css);
const panel=document.createElement('div');panel.id='net';panel.hidden=true;panel.innerHTML='<div class="box" role="dialog" aria-label="שחמט ברשת"></div>';document.body.appendChild(panel);
const box=panel.firstChild;
const bar=document.createElement('div');bar.id='netbar';bar.hidden=true;document.body.appendChild(bar);
const pop=document.createElement('div');pop.id='invitePop';pop.hidden=true;document.body.appendChild(pop);
let msg='',msgBad=false;const say=(t,bad)=>{msg=t;msgBad=!!bad;draw()};
const E=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const B=(x,c,fn)=>{const b=E('button','b'+(c?' '+c:''),x);b.type='button';b.onclick=fn;return b};

/* ---------- connect ---------- */
async function connect(){
  if(db)return true;
  try{
    const appM=await import(SDK+'firebase-app.js');A=await import(SDK+'firebase-auth.js');F=await import(SDK+'firebase-firestore.js');
    const app=appM.initializeApp(CFG,'chess');auth=A.getAuth(app);db=F.getFirestore(app);
    await new Promise((ok,no)=>{const off=A.onAuthStateChanged(auth,u=>{if(u){me=u;off();ok()}},no);A.signInAnonymously(auth).catch(no)});
    const mine=await F.getDocs(F.query(F.collection(db,'chess_users'),F.where('uid','==',me.uid),F.limit(1)));
    mine.forEach(d=>{myName=d.data().n});
    listenInvites();listenTours();cleanup();
    return true;
  }catch(e){const c=(e&&e.code)||'';db=null;
    say(c.includes('admin-restricted')||c.includes('operation-not-allowed')?'🚫 צריך להפעיל ב-Firebase כניסה אנונימית (Authentication → Sign-in method → Anonymous).':'📡 לא הצלחתי להתחבר לשרת. שחמט ברשת עובד רק באתר פינת המשחקים, עם אינטרנט.',1);return false}
}
async function cleanup(){
  try{const cut=F.Timestamp.fromMillis(Date.now()-KEEP);
    const old=await F.getDocs(F.query(F.collection(db,'chess_games'),F.where('t','<',cut),F.limit(10)));old.forEach(d=>F.deleteDoc(d.ref).catch(()=>{}));
    const oldT=await F.getDocs(F.query(F.collection(db,'chess_tours'),F.where('t','<',cut),F.limit(5)));oldT.forEach(d=>F.deleteDoc(d.ref).catch(()=>{}));
    const oldI=await F.getDocs(F.query(F.collection(db,'chess_invites'),F.where('to','==',me.uid)));oldI.forEach(d=>{const t=d.data().t;if(t&&t.toMillis()<Date.now()-24*3600*1000)F.deleteDoc(d.ref).catch(()=>{})});
  }catch(e){}
}

/* ---------- usernames ---------- */
async function claim(n){
  n=n.trim();if(!n||n.length>14){say('צריך שם משתמש של עד 14 אותיות.',1);return}
  if(!cleanName(n)){say('🙈 השם הזה לא מתאים. בחרו כינוי יפה.',1);return}
  try{const ref=F.doc(db,'chess_users',idOf(n));const ex=await F.getDoc(ref);
    if(ex.exists()&&ex.data().uid!==me.uid){say('😕 השם הזה כבר תפוס. נסו שם אחר.',1);return}
    if(!ex.exists())await F.setDoc(ref,{n,uid:me.uid,t:F.serverTimestamp()});
    myName=n;say('✅ נרשמת בשם '+n+'!')}
  catch(e){say('😕 לא הצלחתי לרשום את השם. נסו שוב.',1)}
}

/* ---------- invites ---------- */
let incoming=[],outgoing=[];
function listenInvites(){
  unsubIn&&unsubIn();unsubOut&&unsubOut();
  unsubIn=F.onSnapshot(F.query(F.collection(db,'chess_invites'),F.where('to','==',me.uid)),s=>{incoming=s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(x=>x.st==='wait');showPop();draw()});
  unsubOut=F.onSnapshot(F.query(F.collection(db,'chess_invites'),F.where('from','==',me.uid)),s=>{outgoing=s.docs.map(d=>Object.assign({id:d.id},d.data()));
    outgoing.forEach(x=>{if(x.st==='yes'&&x.g&&gameId!==x.g){F.deleteDoc(F.doc(db,'chess_invites',x.id)).catch(()=>{});join(x.g)}
      if(x.st==='no'){F.deleteDoc(F.doc(db,'chess_invites',x.id)).catch(()=>{});say('😕 '+x.toN+' לא רוצה לשחק עכשיו.',1)}});draw()});
}
async function invite(n){
  n=n.trim();if(!myName){say('קודם בוחרים שם משתמש.',1);return}
  if(!n)return;if(n===myName){say('אי אפשר להזמין את עצמך 🙂',1);return}
  try{const u=await F.getDoc(F.doc(db,'chess_users',idOf(n)));
    if(!u.exists()){say('😕 אין שחקן בשם "'+n+'". בדקו שהשם כתוב בדיוק נכון.',1);return}
    await F.addDoc(F.collection(db,'chess_invites'),{from:me.uid,fromN:myName,to:u.data().uid,toN:n,st:'wait',g:'',t:F.serverTimestamp()});
    say('📨 ההזמנה נשלחה ל'+n+'. מחכים שיאשר...')}
  catch(e){say('😕 לא הצלחתי לשלוח את ההזמנה.',1)}
}
async function answer(inv,yes){
  try{
    if(!yes){await F.updateDoc(F.doc(db,'chess_invites',inv.id),{st:'no'});return}
    const g=await F.addDoc(F.collection(db,'chess_games'),{w:inv.from,b:me.uid,wn:inv.fromN,bn:myName||'שחקן',mv:[],res:'',t:F.serverTimestamp(),t0:F.serverTimestamp()});
    await F.updateDoc(F.doc(db,'chess_invites',inv.id),{st:'yes',g:g.id});
    join(g.id);
  }catch(e){say('😕 משהו השתבש. נסו שוב.',1)}
}
function showPop(){
  const inv=incoming[0];pop.hidden=!inv||mode==='play';pop.innerHTML='';if(!inv||mode==='play')return;
  const tour=!!inv.tid,go=y=>tour?joinTour(inv,y):answer(inv,y);
  pop.append(E('span',null,tour?'🏆 '+inv.fromN+' מזמין אותך לטורניר +inv.tn+!':'♟️ '+inv.fromN+' מזמין אותך לשחמט!'),Object.assign(E('button','b',tour?'✅ להצטרף':'✅ לשחק'),{type:'button',style:'background:#2BB673;color:#fff',onclick:()=>go(true)}),Object.assign(E('button','b','❌ לא עכשיו'),{type:'button',style:'background:#e2574c;color:#fff',onclick:()=>go(false)}));
}

/* ---------- playing ---------- */
/* who won, by name: w = white won, b = black won, d = draw, rw/rb = white/black gave up */
function result(g){
  if(!g||!g.res)return '';
  if(g.res==='d')return '🤝 תיקו';
  const win=g.res==='w'||g.res==='rb'?g.wn:g.res==='b'||g.res==='rw'?g.bn:'';
  const how=g.res==='w'||g.res==='b'?'בשחמט':g.res==='rw'?'כי '+g.wn+' ויתר':g.res==='rb'?'כי '+g.bn+' ויתר':'';
  return win?'🏆 '+win+' ניצח '+how:'🏁 המשחק נגמר';
}
function parse(s){const[a,b]=String(s).split('-').map(Number);return{from:a,to:b}}
function findMove(state,from,to){return CORE.legal(state,from).find(m=>m.to===to)}
function stateAfter(moves,n){let s=CORE.initial();for(let k=0;k<n;k++){const p=parse(moves[k]),m=findMove(s,p.from,p.to);if(!m)break;s=CORE.makeMove(s,m)}return s}
function moveText(moves,k){const s=stateAfter(moves,k),p=parse(moves[k]),pc=s.b[p.from];if(!pc)return '';
  return (k%2?'⚫ שחור':'⚪ לבן')+': '+(PIECE[pc.toLowerCase()]||'')+' '+sqName(p.from)+' ← '+sqName(p.to)}
function join(id){
  leave(true);gameId=id;mode='play';ended=false;applied=0;panel.hidden=true;pop.hidden=true;
  unsubGame=F.onSnapshot(F.doc(db,'chess_games',id),d=>{if(!d.exists()){say('המשחק נמחק.',1);leave();return}
    game=d.data();myColor=game.w===me.uid?'w':game.b===me.uid?'b':null;
    if(applied===0){CORE.load(stateAfter(game.mv,game.mv.length));applied=game.mv.length;CORE.face(myColor)}
    while(applied<game.mv.length){const p=parse(game.mv[applied]),m=findMove(CORE.st,p.from,p.to);applied++;if(m&&!CORE.busy)CORE.play(m);else CORE.load(stateAfter(game.mv,applied))}
    if(game.res&&!ended){ended=true;tourResult(id,game);if(game.res==='rw'||game.res==='rb')CORE.showOver('המשחק נגמר',result(game)+'.')}
    drawBar()});
}
function leave(silent){
  unsubGame&&unsubGame();unsubGame=null;game=null;gameId=null;myColor=null;
  if(mode!=='local'){mode='local';CORE.newGame()}bar.hidden=true;showPop();if(!silent)draw();
}
async function sendMove(m){
  if(mode!=='play'||!game)return;
  const mv=game.mv.concat([m.from+'-'+m.to]);applied=mv.length;game.mv=mv;
  try{await F.updateDoc(F.doc(db,'chess_games',gameId),{mv,t:F.serverTimestamp()})}catch(e){say('📡 המהלך לא נשלח. בדקו את האינטרנט.',1)}
  drawBar();
}
async function resign(){if(mode!=='play'||!game||game.res)return;const res=myColor==='w'?'rw':'rb',g=Object.assign({},game,{res}),gid=gameId;try{await F.updateDoc(F.doc(db,'chess_games',gid),{res,t:F.serverTimestamp()});await tourResult(gid,g)}catch(e){}leave()}
function drawBar(){
  bar.innerHTML='';bar.hidden=mode==='local';if(mode==='local')return;
  if(mode==='play'&&game){const mine=CORE.st.turn===myColor&&!game.res;
    bar.append(E('span',null,(myColor==='w'?'⚪ ':'⚫ ')+game.wn+' נגד '+game.bn),E('span','mv',game.res?result(game):mine?'👉 התור שלך!':'⏳ מחכים למהלך של '+(myColor==='w'?game.bn:game.wn)),
      B(game.res?'🚪 לצאת':'🏳️ לוותר',null,()=>game.res?leave():resign()));
    if(game.res&&game.tour)bar.append(B('🏆 לטורניר','y',()=>{const t=game.tour;leave();openTour(t);panel.hidden=false}));
    return}
  if(mode==='watch'){const n=replay.moves.length;
    bar.append(E('span',null,'📺 '+replay.title),B('⏮','',()=>goto(0)),B('▶ הבא'.replace('▶','◀'),'',()=>goto(replay.at+1)),B('הקודם ▶','',()=>goto(replay.at-1)),B('⏭','',()=>goto(n)),
      E('span','mv',(replay.at?('מהלך '+replay.at+'/'+n+' · '+moveText(replay.moves,replay.at-1)):'פתיחה · '+n+' מהלכים')+(replay.at===n&&replay.g&&replay.g.res?' · '+result(replay.g):'')),B('🚪 לצאת','y',()=>{replay.unsub&&replay.unsub();leave()}));
  }
}
function goto(n){
  const N=replay.moves.length;n=Math.max(0,Math.min(N,n));
  if(n===replay.at+1&&!CORE.busy){const p=parse(replay.moves[n-1]),m=findMove(CORE.st,p.from,p.to);if(m){replay.at=n;CORE.play(m);drawBar();return}}
  replay.at=n;CORE.load(stateAfter(replay.moves,n));drawBar();
}
async function watch(id,g){
  leave(true);mode='watch';panel.hidden=true;replay={moves:g.mv||[],at:0,title:g.wn+' נגד '+g.bn,g};CORE.load(CORE.initial());CORE.face('w');drawBar();
  // a live game keeps adding moves while you watch
  replay.unsub=F.onSnapshot(F.doc(db,'chess_games',id),d=>{if(!d.exists())return;replay.g=d.data();const mv=d.data().mv||[];const follow=replay.at===replay.moves.length;replay.moves=mv;if(follow&&mv.length>replay.at)goto(replay.at+1);else drawBar()});
}

/* ---------- tournaments: 4 to 8 players, knockout bracket ---------- */
let myTours=[],pubTours=[],tourView=null,unsubTours=null,unsubTV=null,tourMsg='';
const RN=s=>s===8?['רבע גמר','חצי גמר','גמר']:['חצי גמר','גמר'];
function listenTours(){
  unsubTours&&unsubTours();
  unsubTours=F.onSnapshot(F.query(F.collection(db,'chess_tours'),F.where('pu','array-contains',me.uid)),s=>{
    myTours=s.docs.map(d=>Object.assign({id:d.id},d.data()));tourPop();draw()});
}
async function loadTours(){try{const s=await F.getDocs(F.query(F.collection(db,'chess_tours'),F.orderBy('t','desc'),F.limit(10)));pubTours=s.docs.map(d=>Object.assign({id:d.id},d.data()))}catch(e){pubTours=[]}draw()}
const pname=(T,i)=>i==null?'…':i<0?'— (עולה אוטומטית)':(T.players[i]||{}).n||'?';
// fill winners into the next round and say which games must be created
function advance(T){
  const S=T.size,R=S===8?3:2,games=[];
  for(let r=0;r<R;r++){T.m.filter(x=>x.r===r).forEach(x=>{
    if(x.win==null&&x.a!=null&&x.b!=null){if(x.a<0)x.win=x.b;else if(x.b<0)x.win=x.a;}
    if(x.win!=null&&r<R-1){const nx=T.m.find(y=>y.r===r+1&&y.i===Math.floor(x.i/2));if(x.i%2===0)nx.a=x.win;else nx.b=x.win}
    if(x.win==null&&x.a!=null&&x.b!=null&&x.a>=0&&x.b>=0&&!x.g)games.push(x);
  })}
  const fin=T.m.find(x=>x.r===R-1);if(fin&&fin.win!=null){T.st='done';T.champ=T.players[fin.win].n}
  return games;
}
function newGameDoc(T,x,swap){const A=T.players[swap?x.b:x.a],Bp=T.players[swap?x.a:x.b];
  return {w:A.uid,b:Bp.uid,wn:A.n,bn:Bp.n,mv:[],res:'',tour:T.id,t:F.serverTimestamp(),t0:F.serverTimestamp()}}
async function saveTour(fn){
  const ref=F.doc(db,'chess_tours',tourView?tourView.id:'');
  return F.runTransaction(db,async tx=>{const d=await tx.get(ref);if(!d.exists())throw 'gone';const T=Object.assign({id:d.id},d.data());
    if(fn(T,tx)===false)return;
    advance(T).forEach(x=>{const g=F.doc(F.collection(db,'chess_games'));tx.set(g,newGameDoc(T,x,false));x.g=g.id});
    const {id,...data}=T;data.t=F.serverTimestamp();tx.update(ref,data)});
}
async function createTour(name){
  name=name.trim();if(!myName){say('קודם בוחרים שם משתמש.',1);return}
  if(!name||name.length>30){say('צריך שם לטורניר, עד 30 אותיות.',1);return}
  if(!cleanName(name)){say('🙈 השם הזה לא מתאים.',1);return}
  try{const r=await F.addDoc(F.collection(db,'chess_tours'),{name,host:me.uid,hn:myName,players:[{uid:me.uid,n:myName}],pu:[me.uid],inv:[],st:'open',size:0,m:[],champ:'',t:F.serverTimestamp()});
    openTour(r.id);say('🏆 הטורניר נוצר! עכשיו מזמינים שחקנים.')}catch(e){say('😕 לא הצלחתי ליצור טורניר.',1)}
}
function openTour(id){unsubTV&&unsubTV();tourMsg='';msg='';unsubTV=F.onSnapshot(F.doc(db,'chess_tours',id),d=>{tourView=d.exists()?Object.assign({id:d.id},d.data()):null;draw()});}
function closeTour(){unsubTV&&unsubTV();unsubTV=null;tourView=null;draw()}
async function tourInvite(n){
  const T=tourView;n=n.trim();if(!T||!n)return;
  if(T.players.some(p=>p.n===n)){tourMsg='השחקן הזה כבר בטורניר.';draw();return}
  if(T.players.length>=8){tourMsg='הטורניר מלא (8 שחקנים).';draw();return}
  try{const u=await F.getDoc(F.doc(db,'chess_users',idOf(n)));
    if(!u.exists()){tourMsg='😕 אין שחקן בשם "'+n+'".';draw();return}
    const uid=u.data().uid;
    await F.updateDoc(F.doc(db,'chess_tours',T.id),{inv:[...new Set([...(T.inv||[]),uid])],t:F.serverTimestamp()});
    await F.addDoc(F.collection(db,'chess_invites'),{from:me.uid,fromN:myName,to:uid,toN:n,st:'wait',g:'',tid:T.id,tn:T.name,t:F.serverTimestamp()});
    tourMsg='📨 ההזמנה לטורניר נשלחה ל'+n+'.';draw()}
  catch(e){tourMsg='😕 לא הצלחתי לשלוח הזמנה.';draw()}
}
async function joinTour(inv,yes){
  try{
    if(yes){const ref=F.doc(db,'chess_tours',inv.tid);
      await F.runTransaction(db,async tx=>{const d=await tx.get(ref);if(!d.exists())throw 'gone';const T=d.data();
        if(T.st!=='open'||T.players.length>=8)throw 'closed';
        if(!T.pu.includes(me.uid)){T.players.push({uid:me.uid,n:myName||'שחקן'});T.pu.push(me.uid)}
        tx.update(ref,{players:T.players,pu:T.pu,t:F.serverTimestamp()})});
      openTour(inv.tid);panel.hidden=false;}
    await F.deleteDoc(F.doc(db,'chess_invites',inv.id));
  }catch(e){say(e==='closed'?'😕 הטורניר כבר התחיל או מלא.':'😕 לא הצלחתי להצטרף לטורניר.',1);F.deleteDoc(F.doc(db,'chess_invites',inv.id)).catch(()=>{})}
}
async function startTour(){
  const T=tourView;if(!T||T.host!==me.uid)return;
  if(T.players.length<4){tourMsg='צריך לפחות 4 שחקנים כדי להתחיל.';draw();return}
  tourMsg='';try{await saveTour(T=>{if(T.st!=='open')return false;
    const S=T.players.length<=4?4:8,idx=T.players.map((_,i)=>i).sort(()=>Math.random()-.5);while(idx.length<S)idx.push(-1);
    // spread the empty places so two "byes" never meet
    const seats=[];for(let k=0;k<S/2;k++){seats.push(idx[k]);seats.push(idx[S-1-k])}
    T.size=S;T.st='run';T.m=[];const R=S===8?3:2;
    for(let r=0;r<R;r++)for(let i=0;i<S/2**(r+1);i++)T.m.push(r===0?{r,i,a:seats[2*i],b:seats[2*i+1],g:'',win:null}:{r,i,a:null,b:null,g:'',win:null});
  })}catch(e){tourMsg='😕 לא הצלחתי להתחיל את הטורניר.';draw()}
}
// a finished tournament game moves the winner on (both players may report; the first one counts)
async function tourResult(gid,g){
  if(!g.tour||!g.res)return;
  const ref=F.doc(db,'chess_tours',g.tour);
  try{await F.runTransaction(db,async tx=>{const d=await tx.get(ref);if(!d.exists())return;const T=Object.assign({id:d.id},d.data());
    const x=T.m.find(y=>y.g===gid);if(!x||x.win!=null)return;
    const wu=g.res==='w'||g.res==='rb'?g.w:g.res==='b'||g.res==='rw'?g.b:null;
    if(!wu){ // draw: play again with colors swapped
      const n=F.doc(F.collection(db,'chess_games'));const swap=g.w===T.players[x.a].uid;tx.set(n,newGameDoc(T,x,swap));x.g=n.id;x.again=(x.again||0)+1}
    else x.win=T.players.findIndex(p=>p.uid===wu);
    advance(T).forEach(y=>{const n=F.doc(F.collection(db,'chess_games'));tx.set(n,newGameDoc(T,y,false));y.g=n.id});
    const {id,...data}=T;data.t=F.serverTimestamp();tx.update(ref,data)})}catch(e){}
}
function myMatch(T){if(!T||T.st!=='run')return null;const i=T.players.findIndex(p=>p.uid===me.uid);return T.m.find(x=>x.g&&x.win==null&&(x.a===i||x.b===i))}
let poppedFor='';
function tourPop(){
  if(mode==='play')return;
  for(const T of myTours){const x=myMatch(T);if(x&&poppedFor!==x.g){poppedFor=x.g;pop.hidden=false;pop.innerHTML='';
    pop.append(E('span',null,'🏆 המשחק שלך בטורניר "'+T.name+'" מוכן!'),Object.assign(E('button','b','▶ לשחק'),{type:'button',style:'background:#2BB673;color:#fff',onclick:()=>{pop.hidden=true;join(x.g)}}),Object.assign(E('button','b','אחר כך'),{type:'button',style:'background:#ccc',onclick:()=>{pop.hidden=true}}));return}}
}
function drawTour(T){
  box.appendChild(Object.assign(B('→ חזרה','',closeTour),{style:'align-self:flex-start'}));
  box.appendChild(E('h2',null,'🏆 '+T.name));
  const host=T.host===me.uid;
  box.appendChild(E('p','muted',T.st==='open'?'⏳ מחכים לשחקנים · '+T.players.length+' מתוך 4–8 · מארגן: '+T.hn:T.st==='run'?'⚔️ הטורניר באמצע!':'🏁 הטורניר נגמר'));
  if(T.st==='done')box.appendChild(Object.assign(E('p',null,'🏆🎉 האלוף: '+T.champ+' 🎉🏆'),{style:'font:700 26px var(--display);color:#F28C28;text-align:center'}));
  if(T.st==='open'){
    box.appendChild(E('h3',null,'👥 השחקנים'));const ul=E('div','row');T.players.forEach(p=>ul.appendChild(Object.assign(E('span','item',p.n),{style:'padding:6px 12px'})));box.appendChild(ul);
    if(host){const r=E('div','row'),i=E('input');i.maxLength=14;i.placeholder='שם משתמש של שחקן';i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')tourInvite(i.value)});
      r.append(i,B('📨 להזמין לטורניר','y',()=>tourInvite(i.value)));box.appendChild(r);
      box.appendChild(B('🚀 להתחיל את הטורניר'+(T.players.length<4?' (צריך עוד '+(4-T.players.length)+')':''),'g',startTour))}
    else box.appendChild(E('p','muted','המארגן יתחיל את הטורניר כשכולם יצטרפו.'));
  }
  if(T.st!=='open'){
    const S=T.size,R=S===8?3:2,names=RN(S),br=E('div','bracket');
    for(let r=0;r<R;r++){const col=E('div','bcol');col.appendChild(E('b','bt',names[r]));
      T.m.filter(x=>x.r===r).sort((a,b)=>a.i-b.i).forEach(x=>{const mt=E('div','bm'+(x.win!=null?' done':''));
        [x.a,x.b].forEach(pi=>{const row=E('div','bp'+(x.win!=null&&x.win===pi?' win':x.win!=null?' lose':''));row.textContent=(x.win===pi&&pi!=null?'🏅 ':'')+pname(T,pi);mt.appendChild(row)});
        const mine=x.g&&x.win==null&&[x.a,x.b].includes(T.players.findIndex(p=>p.uid===me.uid));
        if(x.again)mt.appendChild(E('small','muted','🤝 היה תיקו, משחקים שוב'));
        if(mine)mt.appendChild(B('▶ לשחק את המשחק שלך','g',()=>join(x.g)));
        else if(x.g)mt.appendChild(B(x.win!=null?'▶ שחזור':'👀 לצפות','',async()=>{const d=await F.getDoc(F.doc(db,'chess_games',x.g));if(d.exists())watch(x.g,d.data())}));
        col.appendChild(mt)});
      br.appendChild(col)}
    const cc=E('div','bcol');cc.appendChild(E('b','bt','🏆 אלוף'));cc.appendChild(Object.assign(E('div','bm champ'),{textContent:T.champ||'?'}));br.appendChild(cc);
    box.appendChild(br)}
  if(tourMsg)box.appendChild(E('p','msg',tourMsg));
}
function drawTourList(){
  box.appendChild(E('h3',null,'🏆 טורנירים'));
  box.appendChild(E('p','muted','טורניר של 4 עד 8 שחקנים: מי שמנצח עולה לשלב הבא, עד הגמר!'));
  if(myName){const r=E('div','row'),i=E('input');i.maxLength=30;i.placeholder='שם לטורניר, למשל: אליפות הכיתה';i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')createTour(i.value)});r.append(i,B('➕ טורניר חדש','y',()=>createTour(i.value)));box.appendChild(r)}
  const seen=new Set(),all=[...myTours,...pubTours].filter(T=>!seen.has(T.id)&&seen.add(T.id)).filter(T=>cleanName(T.name));
  if(!all.length)box.appendChild(E('p','muted','עוד אין טורנירים.'));
  all.forEach(T=>{const it=E('div','item'),mine=T.pu&&T.pu.includes(me.uid);
    it.append(E('span',null,(mine?'⭐ ':'')+T.name+' · '+(T.st==='open'?T.players.length+' שחקנים, מחכים':T.st==='run'?'⚔️ באמצע':'🏆 '+T.champ)),B('לפתוח','',()=>openTour(T.id)));box.appendChild(it)});
}

/* ---------- panel ---------- */
/* ---------- live broadcast: up to 4 games being played right now ---------- */
const LIVE_MIN=10*60*1000,PCH={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
let liveGames=[],unsubLive=null;const liveBox=E('div','live');
function isLive(g){return !g.res&&g.t&&Date.now()-g.t.toMillis()<LIVE_MIN&&cleanName(g.wn)&&cleanName(g.bn)}
function startLive(){if(unsubLive||!db)return;
  unsubLive=F.onSnapshot(F.query(F.collection(db,'chess_games'),F.orderBy('t','desc'),F.limit(20)),s=>{
    liveGames=s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(isLive).slice(0,4);drawLive()},()=>{});}
function stopLive(){unsubLive&&unsubLive();unsubLive=null}
function mini(g){const st=stateAfter(g.mv||[],(g.mv||[]).length),bd=E('div','mini'),last=(g.mv||[]).length?parse(g.mv[g.mv.length-1]):null;
  for(let r=7;r>=0;r--)for(let c=0;c<8;c++){const i=r*8+c,pc=st.b[i],sq=E('span',((r+c)%2?'l':'d')+(last&&(i===last.from||i===last.to)?' hl':''));
    if(pc){sq.textContent=PCH[pc.toLowerCase()];sq.classList.add(pc===pc.toUpperCase()?'pw':'pb')}bd.appendChild(sq)}
  return bd}
function drawLive(){liveBox.innerHTML='';
  liveBox.appendChild(E('h3',null,'🔴 שידור ישיר'));
  if(!liveGames.length){liveBox.appendChild(E('p','muted','אין עכשיו משחקים בשידור ישיר. כשמישהו יתחיל לשחק, המשחק יופיע כאן לבד.'));return}
  const grid=E('div','lgrid');
  liveGames.forEach(g=>{const n=(g.mv||[]).length,t=E('div','ltile');
    t.append(mini(g),E('b',null,'⚪ '+g.wn),E('b',null,'⚫ '+g.bn),E('small','muted',(n===1?'מהלך אחד':n+' מהלכים')+' · תור '+(n%2?'⚫ שחור':'⚪ לבן')),
      B('👀 לצפות עכשיו','g',()=>watch(g.id,g)));grid.appendChild(t)});
  liveBox.appendChild(grid)}
setInterval(()=>{if(unsubLive&&liveGames.some(g=>!isLive(g))){liveGames=liveGames.filter(isLive);drawLive()}},30000);
new MutationObserver(()=>{if(panel.hidden)stopLive();else startLive()}).observe(panel,{attributes:true,attributeFilter:['hidden']});
let recent=[];
async function loadRecent(){try{const s=await F.getDocs(F.query(F.collection(db,'chess_games'),F.orderBy('t','desc'),F.limit(15)));recent=s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(g=>cleanName(g.wn)&&cleanName(g.bn))}catch(e){recent=[]}draw()}
function draw(){
  if(panel.hidden)return;box.innerHTML='';
  box.appendChild(Object.assign(E('button','x','✖'),{type:'button',title:'סגירה',onclick:()=>{panel.hidden=true}}));
  box.appendChild(E('h2',null,'🌐 שחמט ברשת'));
  if(!db){box.appendChild(E('p','muted','⏳ מתחבר לשרת...'));if(msg)box.appendChild(E('p','msg'+(msgBad?' bad':''),msg));return}
  if(tourView){drawTour(tourView);if(msg)box.appendChild(E('p','msg'+(msgBad?' bad':''),msg));return}
  box.appendChild(E('p','safe','🔒 אין כאן צ׳אט: אפשר רק להזמין, לאשר או לסרב, ולשחק. מסרבים להזמנות ממי שלא מכירים.'));
  if(!myName){
    box.appendChild(E('h3',null,'1. בוחרים שם משתמש'));
    box.appendChild(E('p','muted','רק כינוי, בלי שם משפחה. החברים יזמינו אותך לפי השם הזה.'));
    const r=E('div','row'),i=E('input');i.maxLength=14;i.placeholder='למשל: איתן המלך';i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')claim(i.value)});
    r.append(i,B('✅ להירשם','y',()=>claim(i.value)));box.appendChild(r);
  }else{
    box.appendChild(E('p',null,'👤 שם המשתמש שלך: '+myName));
    box.appendChild(E('h3',null,'♟️ להזמין חבר'));
    const r=E('div','row'),i=E('input');i.maxLength=14;i.placeholder='שם המשתמש של החבר';i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')invite(i.value)});
    r.append(i,B('📨 להזמין','y',()=>invite(i.value)));box.appendChild(r);
    if(incoming.length){box.appendChild(E('h3',null,'📬 הזמנות אליך'));incoming.forEach(x=>{const it=E('div','item'),go=y=>x.tid?joinTour(x,y):answer(x,y);it.append(E('span',null,x.tid?x.fromN+' מזמין אותך לטורניר +x.tn+':x.fromN+' מזמין אותך'),B('✅ כן','g',()=>go(true)),B('❌ לא','r',()=>go(false)));box.appendChild(it)})}
    const waiting=outgoing.filter(x=>x.st==='wait'&&!x.tid);
    if(waiting.length){box.appendChild(E('h3',null,'⏳ מחכים לתשובה'));waiting.forEach(x=>{const it=E('div','item');it.append(E('span',null,x.toN),B('לבטל','',()=>F.deleteDoc(F.doc(db,'chess_invites',x.id))));box.appendChild(it)})}
  }
  drawLive();box.appendChild(liveBox);
  drawTourList();
  box.appendChild(E('h3',null,'📺 משחקים מהיום האחרון'));
  box.appendChild(E('p','muted','אפשר לצפות בכל משחק, מהלך אחרי מהלך. אחרי יום בלי מהלכים המשחק נמחק.'));
  if(!recent.length)box.appendChild(E('p','muted','עוד אין משחקים.'));
  recent.forEach(g=>{const it=E('div','item');const live=!g.res&&g.t&&Date.now()-g.t.toMillis()<10*60*1000;
    it.append(E('span',null,(live?'🔴 ':'')+g.wn+' נגד '+g.bn+' · '+((g.mv||[]).length===1?'מהלך אחד':(g.mv||[]).length+' מהלכים')+' · '+(g.res?result(g):live?'⏳ משחקים עכשיו':'⏸️ לא נגמר')),B(live?'👀 לצפות עכשיו':'▶ שחזור','',()=>watch(g.id,g)));box.appendChild(it)});
  if(msg)box.appendChild(E('p','msg'+(msgBad?' bad':''),msg));
}
async function open(){panel.hidden=false;msg='';draw();if(await connect()){startLive();draw();loadRecent();loadTours()}}
$('netBtn').onclick=open;
// "new game" and "undo" mean something else while playing online
$('newg').addEventListener('click',e=>{if(mode!=='local'){e.stopImmediatePropagation();if(mode==='play')resign();else{replay.unsub&&replay.unsub();leave()}}},true);
$('undo').addEventListener('click',e=>{if(mode!=='local')e.stopImmediatePropagation()},true);
addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden)panel.hidden=true});

window.ChessNet={
  nameOf(c){const g=mode==='play'?game:mode==='watch'?replay.g:null;return g?(c==='w'?g.wn:g.bn):''},
  canTap(st){if(mode==='watch')return false;if(mode==='play')return !!game&&!game.res&&st.turn===myColor&&!CORE.busy;return true},
  sent(m){if(mode==='play')sendMove(m)},
  async ended(res){if(mode==='play'&&game&&!game.res){try{await F.updateDoc(F.doc(db,'chess_games',gameId),{res,t:F.serverTimestamp()})}catch(e){}}}
};
// returning players: reconnect quietly so invitations can arrive
try{if(localStorage.getItem('chess-net')==='1')connect()}catch(e){}
$('netBtn').addEventListener('click',()=>{try{localStorage.setItem('chess-net','1')}catch(e){}});
})();
