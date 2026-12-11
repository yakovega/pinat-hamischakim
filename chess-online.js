/* chess-online.js – שחמט ברשת: שמות משתמש, הזמנות, משחק בזמן אמת, וצפייה במשחקים מהיומיים האחרונים.
   Uses the Firebase JS SDK (anonymous sign-in + Firestore realtime). No chat on purpose. */
(function(){
const CORE=window.ChessCore;if(!CORE)return;
const SDK='https://www.gstatic.com/firebasejs/10.12.2/';
const CFG={apiKey:'AIzaSyAEzeKtx_O0sMlCNdEYCHK7vjwhIo04EXU',authDomain:'pinat-hamischakim.firebaseapp.com',projectId:'pinat-hamischakim',appId:'1:588809490877:web:0d514b89c8a2bf64f4c2d4'};
const KEEP=2*24*3600*1000; // games stay for two days after the last move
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
    listenInvites();cleanup();
    return true;
  }catch(e){const c=(e&&e.code)||'';db=null;
    say(c.includes('admin-restricted')||c.includes('operation-not-allowed')?'🚫 צריך להפעיל ב-Firebase כניסה אנונימית (Authentication → Sign-in method → Anonymous).':'📡 לא הצלחתי להתחבר לשרת. שחמט ברשת עובד רק באתר פינת המשחקים, עם אינטרנט.',1);return false}
}
async function cleanup(){
  try{const cut=F.Timestamp.fromMillis(Date.now()-KEEP);
    const old=await F.getDocs(F.query(F.collection(db,'chess_games'),F.where('t','<',cut),F.limit(10)));old.forEach(d=>F.deleteDoc(d.ref).catch(()=>{}));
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
  pop.append(E('span',null,'♟️ '+inv.fromN+' מזמין אותך לשחמט!'),Object.assign(E('button','b','✅ לשחק'),{type:'button',style:'background:#2BB673;color:#fff',onclick:()=>answer(inv,true)}),Object.assign(E('button','b','❌ לא עכשיו'),{type:'button',style:'background:#e2574c;color:#fff',onclick:()=>answer(inv,false)}));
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
    if(game.res&&!ended){ended=true;if(game.res==='rw'||game.res==='rb')CORE.showOver('המשחק נגמר',result(game)+'.')}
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
async function resign(){if(mode!=='play'||!game||game.res)return;try{await F.updateDoc(F.doc(db,'chess_games',gameId),{res:myColor==='w'?'rw':'rb',t:F.serverTimestamp()})}catch(e){}leave()}
function drawBar(){
  bar.innerHTML='';bar.hidden=mode==='local';if(mode==='local')return;
  if(mode==='play'&&game){const mine=CORE.st.turn===myColor&&!game.res;
    bar.append(E('span',null,(myColor==='w'?'⚪ ':'⚫ ')+game.wn+' נגד '+game.bn),E('span','mv',game.res?result(game):mine?'👉 התור שלך!':'⏳ מחכים למהלך של '+(myColor==='w'?game.bn:game.wn)),
      B(game.res?'🚪 לצאת':'🏳️ לוותר',null,()=>game.res?leave():resign()));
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

/* ---------- panel ---------- */
let recent=[];
async function loadRecent(){try{const s=await F.getDocs(F.query(F.collection(db,'chess_games'),F.orderBy('t','desc'),F.limit(15)));recent=s.docs.map(d=>Object.assign({id:d.id},d.data())).filter(g=>cleanName(g.wn)&&cleanName(g.bn))}catch(e){recent=[]}draw()}
function draw(){
  if(panel.hidden)return;box.innerHTML='';
  box.appendChild(Object.assign(E('button','x','✖'),{type:'button',title:'סגירה',onclick:()=>{panel.hidden=true}}));
  box.appendChild(E('h2',null,'🌐 שחמט ברשת'));
  if(!db){box.appendChild(E('p','muted','⏳ מתחבר לשרת...'));if(msg)box.appendChild(E('p','msg'+(msgBad?' bad':''),msg));return}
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
    if(incoming.length){box.appendChild(E('h3',null,'📬 הזמנות אליך'));incoming.forEach(x=>{const it=E('div','item');it.append(E('span',null,x.fromN+' מזמין אותך'),B('✅ לשחק','g',()=>answer(x,true)),B('❌ לא','r',()=>answer(x,false)));box.appendChild(it)})}
    const waiting=outgoing.filter(x=>x.st==='wait');
    if(waiting.length){box.appendChild(E('h3',null,'⏳ מחכים לתשובה'));waiting.forEach(x=>{const it=E('div','item');it.append(E('span',null,x.toN),B('לבטל','',()=>F.deleteDoc(F.doc(db,'chess_invites',x.id))));box.appendChild(it)})}
  }
  box.appendChild(E('h3',null,'📺 משחקים מהיומיים האחרונים'));
  box.appendChild(E('p','muted','אפשר לצפות בכל משחק, מהלך אחרי מהלך. אחרי יומיים בלי מהלכים המשחק נמחק.'));
  if(!recent.length)box.appendChild(E('p','muted','עוד אין משחקים.'));
  recent.forEach(g=>{const it=E('div','item');const live=!g.res&&g.t&&Date.now()-g.t.toMillis()<10*60*1000;
    it.append(E('span',null,(live?'🔴 ':'')+g.wn+' נגד '+g.bn+' · '+((g.mv||[]).length===1?'מהלך אחד':(g.mv||[]).length+' מהלכים')+' · '+(g.res?result(g):live?'⏳ משחקים עכשיו':'⏸️ לא נגמר')),B(live?'👀 לצפות עכשיו':'▶ שחזור','',()=>watch(g.id,g)));box.appendChild(it)});
  if(msg)box.appendChild(E('p','msg'+(msgBad?' bad':''),msg));
}
async function open(){panel.hidden=false;msg='';draw();if(await connect()){draw();loadRecent()}}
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
