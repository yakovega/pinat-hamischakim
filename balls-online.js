/* Online race for "מרוץ הכדורים": one player makes a race and gets a 4-digit code, the friend types it in.
   Each device runs its own ball (no delay in control); positions are sent ~3 times a second and the friend's
   ball is drawn as a smoothed "ghost". Who wins is decided by each player's own race time. */
(()=>{
const SDK='https://www.gstatic.com/firebasejs/10.12.2/';
const CFG={apiKey:'AIzaSyAEzeKtx_O0sMlCNdEYCHK7vjwhIo04EXU',authDomain:'pinat-hamischakim.firebaseapp.com',projectId:'pinat-hamischakim',appId:'1:588809490877:web:0d514b89c8a2bf64f4c2d4'};
const BAD=['זונה','זין','כוס','שרמוט','מניאק','חרא','מזדיין','זיון','פאק','נאצי','היטלר','fuck','shit','bitch','dick','sex','porn','nazi','hitler'];
const clean=n=>{const t=n.toLowerCase().replace(/[\s._\-]/g,'');return !BAD.some(b=>t.includes(b))};
const $=id=>document.getElementById(id);
let F=null,db=null,me=null,code='',role=-1,unsub=null,sendT=null,started=false,lastSent='',seen=0;

async function connect(){
  if(me)return true;
  try{const appM=await import(SDK+'firebase-app.js'),A=await import(SDK+'firebase-auth.js');F=await import(SDK+'firebase-firestore.js');
    const app=appM.initializeApp(CFG,'balls');const auth=A.getAuth(app);db=F.getFirestore(app);
    me=(await A.signInAnonymously(auth)).user;return true}
  catch(e){say('😕 אין חיבור לשרת. בודקים אינטרנט ומנסים שוב.',true);return false}
}
function say(t,bad){const m=$('netMsg');m.textContent=t;m.style.color=bad?'#c0392b':'#1F2A44'}
function myName(){const n=$('netName').value.trim();if(!n){say('קודם כותבים כינוי 🙂',true);$('netName').focus();return null}
  if(!clean(n)){say('🙈 הכינוי הזה לא מתאים. בוחרים כינוי אחר.',true);return null}
  try{localStorage.setItem('balls-net-name',n)}catch(e){}return n}
function busy(b){['netCreate','netJoin'].forEach(id=>$(id).disabled=b)}
function reset(){unsub&&unsub();unsub=null;clearInterval(sendT);sendT=null;started=false;code='';role=-1;lastSent='';
  $('netShow').hidden=true;$('netGo').hidden=true;$('netBtns').hidden=false;busy(false)}

async function create(){const n=myName();if(!n)return;busy(true);say('⏳ יוצרים מרוץ…');if(!await connect()){busy(false);return}
  try{let c='';for(let k=0;k<8;k++){c=String(1000+Math.floor(Math.random()*9000));const d=await F.getDoc(F.doc(db,'balls_races',c));if(!d.exists())break;
      const old=d.data();if(old.t&&Date.now()-old.t.toMillis()>86400000)break;c=''}
    if(!c){say('😕 לא הצלחתי ליצור קוד. מנסים שוב.',true);busy(false);return}
    await F.setDoc(F.doc(db,'balls_races',c),{h:me.uid,hn:n,g:'',gn:'',st:'wait',seed:1+Math.floor(Math.random()*1e6),len:BallsCore.len,diff:BallsCore.diff,p0:null,p1:null,t:F.serverTimestamp()});
    code=c;role=0;$('netBtns').hidden=true;$('netShow').hidden=false;$('netShow').textContent=c;
    say('👆 זה הקוד של המרוץ. אומרים אותו לחבר, והוא מקליד אותו אצלו.');listen()}
  catch(e){say('😕 לא הצלחתי ליצור מרוץ. אולי צריך לעדכן את כללי השמירה ב-Firebase.',true);busy(false)}}

async function join(){const n=myName();if(!n)return;const c=$('netCode').value.replace(/\D/g,'');if(c.length!==4){say('הקוד הוא 4 ספרות.',true);return}
  busy(true);say('⏳ מחפשים את המרוץ…');if(!await connect()){busy(false);return}
  try{const ref=F.doc(db,'balls_races',c),d=await F.getDoc(ref);
    if(!d.exists()){say('😕 אין מרוץ עם הקוד '+c+'. בודקים שוב את הספרות.',true);busy(false);return}
    const r=d.data();if(r.h===me.uid){say('זה המרוץ שאתה יצרת 🙂 החבר צריך להקליד את הקוד.',true);busy(false);return}
    if(r.g&&r.g!==me.uid||r.st==='go'){say('😕 המרוץ הזה כבר מלא.',true);busy(false);return}
    await F.updateDoc(ref,{g:me.uid,gn:n,st:'ready'});code=c;role=1;$('netBtns').hidden=true;say('✅ הצטרפת למרוץ של '+r.hn+'! מחכים שיתחיל…');listen()}
  catch(e){say('😕 לא הצלחתי להצטרף. אולי צריך לעדכן את כללי השמירה ב-Firebase.',true);busy(false)}}

function listen(){unsub&&unsub();
  unsub=F.onSnapshot(F.doc(db,'balls_races',code),d=>{
    if(!d.exists()){if(started)BallsCore.left();else{say('😕 המרוץ בוטל.',true);reset()}return}
    const r=d.data();
    if(!started&&role===0&&r.st==='ready'){say('🎉 '+r.gn+' במרוץ! לוחצים להתחיל.');$('netGo').hidden=false}
    if(!started&&r.st==='go'){started=true;$('netGo').hidden=true;$('netCard').hidden=true;
      BallsCore.startNet({role,seed:r.seed,len:r.len,diff:r.diff,me:role?r.gn:r.hn,opp:role?r.hn:r.gn});
      sendT=setInterval(()=>push(false),330)}
    if(started){const o=r['p'+(1-role)];if(o)BallsCore.opp(o);if(r['left'+(1-role)])BallsCore.left()}
  },()=>{if(started)BallsCore.left()})}
async function push(force){if(!started||!db)return;const m=BallsCore.me(),k=JSON.stringify(m);if(!force&&k===lastSent)return;lastSent=k;
  try{await F.updateDoc(F.doc(db,'balls_races',code),{['p'+role]:m})}catch(e){}}
async function go(){$('netGo').hidden=true;try{await F.updateDoc(F.doc(db,'balls_races',code),{st:'go'})}catch(e){say('😕 לא הצלחתי להתחיל.',true);$('netGo').hidden=false}}
function over(){clearInterval(sendT);sendT=null;const c=code,r=role;setTimeout(()=>{unsub&&unsub();unsub=null},3000);
  if(r===0&&c)setTimeout(()=>F.deleteDoc(F.doc(db,'balls_races',c)).catch(()=>{}),30000);started=false;code=''}
async function leave(){if(code&&db){const c=code;try{if(started)await F.updateDoc(F.doc(db,'balls_races',c),{['left'+role]:true});else if(role===0)await F.deleteDoc(F.doc(db,'balls_races',c));else await F.updateDoc(F.doc(db,'balls_races',c),{g:'',gn:'',st:'wait'})}catch(e){}}reset()}
// old races are cleaned up after a day (the rules allow it)
async function cleanup(){try{const q=F.query(F.collection(db,'balls_races'),F.where('t','<',F.Timestamp.fromMillis(Date.now()-86400000)),F.limit(5));(await F.getDocs(q)).forEach(d=>F.deleteDoc(d.ref).catch(()=>{}))}catch(e){}}

$('netOpen').onclick=()=>{document.querySelector('#ov .card').hidden=true;$('netCard').hidden=false;try{$('netName').value=localStorage.getItem('balls-net-name')||''}catch(e){}say('');
  connect().then(ok=>ok&&cleanup())};
$('netBack').onclick=()=>{leave();$('netCard').hidden=true;document.querySelector('#ov .card').hidden=false};
$('netCreate').onclick=create;$('netJoin').onclick=join;$('netGo').onclick=go;
['netName','netCode'].forEach(id=>$(id).addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')(id==='netCode'?join:create)()}));
addEventListener('pagehide',()=>{if(started)leave()});
window.BallsNet={push,over};
})();
