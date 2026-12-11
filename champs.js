/* champs.js – טבלת אלופים משותפת לפינת המשחקים.
   Every game calls Champs.init({...}) once and Champs.submit(score) at the end.
   Scores live on this computer and on the world server (Firebase / Firestore),
   in a collection named g_<game>_<level>. The admin password is checked by the server. */
(function(){
const FB={key:'AIzaSyAEzeKtx_O0sMlCNdEYCHK7vjwhIo04EXU',proj:'pinat-hamischakim'};
const FS='https://firestore.googleapis.com/v1/projects/'+FB.proj+'/databases/(default)/documents';
const ADMIN_EMAIL='admin@pinat-hamischakim.com';
const BAD=['זונה','זין','כוס','שרמוט','מניאק','חרא','מזדיין','זיון','פאק','נאצי','היטלר','fuck','shit','bitch','dick','sex','porn','nazi','hitler'];
const cleanName=n=>{const t=String(n).toLowerCase().replace(/[\s._\-]/g,'');return !BAD.some(w=>t.includes(w))};
const idOf=n=>'p'+[...new TextEncoder().encode(n)].map(b=>b.toString(16).padStart(2,'0')).join('');
const LS={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const J=(k,d)=>{try{return JSON.parse(LS.get(k,'null'))??d}catch(e){return d}};

let C=null,pname=LS.get('champs-name','')||LS.get('drill-name','')||LS.get('flappy-name',''),bmode=LS.get('champs-bmode','world'),showAll=false;
const world={},werr={},raw={};
let admin=null,adminOpen=false,amsg='',amsgBad=false,lastRank='';

const lv=()=>String(C.level()).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12)||'x';
const col=()=>'g_'+C.game+'_'+lv();
const lkey=()=>'champs-'+C.game+'-'+lv();
const localBoard=()=>J(lkey(),[]);
function recordLocal(sc){const n=pname||'שחקן',b=localBoard(),i=b.findIndex(r=>r.n===n);
  if(i>=0){if(sc>b[i].s){b[i].s=sc;b[i].t=Date.now()}}else b.push({n,s:sc,t:Date.now()});
  b.sort((a,c)=>c.s-a.s||a.t-c.t);LS.set(lkey(),JSON.stringify(b.slice(0,20)))}

async function load(){
  const c=col();
  try{const r=await fetch(FS+':runQuery?key='+FB.key,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({structuredQuery:{from:[{collectionId:c}],orderBy:[{field:{fieldPath:'s'},direction:'DESCENDING'}],limit:50}})});
    if(!r.ok)throw 0;const j=await r.json();
    raw[c]=j.filter(x=>x.document&&x.document.fields).map(x=>({id:x.document.name.split('/').pop(),n:String(x.document.fields.n&&x.document.fields.n.stringValue||'?'),s:+(x.document.fields.s&&x.document.fields.s.integerValue||0),t:Date.parse(x.document.updateTime)||0})).sort((a,b)=>b.s-a.s||a.t-b.t);
    world[c]=raw[c].filter(r=>r.s>0&&cleanName(r.n));werr[c]=false}
  catch(e){werr[c]=true}
  render();
}
async function put(c,n,sc,id,auth){
  const h={'Content-Type':'application/json'};if(auth)h.Authorization='Bearer '+auth;
  return fetch(FS+'/'+c+'/'+(id||idOf(n))+'?key='+FB.key,{method:'PATCH',headers:h,body:JSON.stringify({fields:{n:{stringValue:n},s:{integerValue:String(sc)}}})});
}
async function flush(){
  const q=J('champs-pending',[]);if(!q.length)return;const left=[];
  for(const it of q){try{const r=await put(it.c,it.n,it.s);if(!r.ok&&r.status!==403&&r.status!==400)throw 0}catch(e){left.push(it)}}
  LS.set('champs-pending',JSON.stringify(left));if(left.length<q.length)load();
}

/* ---------- drawing ---------- */
const el=(t,cls,txt)=>{const e=document.createElement(t);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
function visible(e){return e&&!e.closest('[hidden]')&&e.isConnected}
function render(){
  if(!C)return;
  document.querySelectorAll('[data-champs-name]').forEach(drawName);
  document.querySelectorAll('[data-champs]').forEach(b=>{if(visible(b))drawBoard(b)});
}
function drawName(box){
  if(box.querySelector('input'))return;
  const lab=el('label',null,'איך קוראים לך?'),inp=el('input');inp.maxLength=14;inp.placeholder='כינוי, למשל: איתן המלך';inp.autocomplete='off';inp.value=pname;
  const id='champs-n-'+Math.random().toString(36).slice(2,7);inp.id=id;lab.htmlFor=id;
  inp.addEventListener('input',()=>{box.classList.remove('ch-need');pname=inp.value.trim();LS.set('champs-name',pname);document.querySelectorAll('[data-champs-name] input').forEach(x=>{if(x!==inp)x.value=inp.value});render()});
  inp.addEventListener('keydown',e=>e.stopPropagation());
  box.append(lab,inp,el('small',null,'🌍 הכינוי יופיע בטבלת האלופים של כל העולם, אז כותבים רק כינוי, בלי שם משפחה.'));
}
function drawBoard(box){
  const c=col(),b=bmode==='world'&&world[c]?world[c]:localBoard(),me=pname;
  box.innerHTML='';box.classList.add('champs');
  box.appendChild(el('h3',null,'🏆 טבלת האלופים · '+(C.levels[C.level()]||C.level())));
  const seg=el('div','ch-seg');
  [['world','🌍 כל העולם'],['local','💻 המחשב הזה']].forEach(([m,t])=>{const x=el('button',null,t);x.type='button';x.setAttribute('aria-pressed',bmode===m);
    x.onclick=()=>{bmode=m;LS.set('champs-bmode',m);showAll=false;render();if(m==='world')load()};seg.appendChild(x)});
  box.appendChild(seg);
  box.appendChild(el('span','ch-stat',bmode==='world'?(world[c]?'🌍 '+C.unit+' במשחק אחד, מכל המחשבים':werr[c]?'📡 אין חיבור לשרת, מוצגת הטבלה של המחשב הזה':'⏳ טוען...'):'💻 רק מי ששיחק במחשב הזה'));
  if(lastRank){box.appendChild(el('span','ch-rank',lastRank))}
  const pod=el('div','ch-pod');
  if(!b.length)pod.appendChild(el('p','ch-empty','עוד אין שיאים ברמה הזאת. מי יהיה ראשון? 🏁'));
  else[1,0,2].forEach(k=>{const r=b[k],d=el('div','pod p'+(k+1)+(r?'':' empty')+(r&&r.n===me?' me':''));
    d.append(el('span','nm',r?r.n:'—'),el('span','sc',r?r.s:''),el('div','blk',['🥇','🥈','🥉'][k]));pod.appendChild(d)});
  box.appendChild(pod);
  if(b.length>3){const ol=el('ol','ch-rest');ol.hidden=!showAll;
    b.slice(3,50).forEach((r,i)=>{const li=el('li',r.n===me?'me':null);li.append(el('span',null,(i+4)+'. '+r.n),el('b',null,r.s));ol.appendChild(li)});
    const mb=el('button','ch-link',showAll?'להסתיר':'להראות עוד מקומות ('+(b.length-3)+')');mb.type='button';mb.onclick=()=>{showAll=!showAll;render()};box.append(ol,mb)}
  const ab=el('button','ch-link','🔧 מנהל');ab.type='button';ab.onclick=()=>{adminOpen=!adminOpen;if(adminOpen){bmode='world';load()}render()};box.appendChild(ab);
  if(adminOpen)box.appendChild(adminPanel());
}

/* ---------- admin ---------- */
const say=(t,bad)=>{amsg=t;amsgBad=!!bad;render()};
async function login(pw){
  if(!pw)return;say('⏳ בודק את הסיסמה...');
  try{const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+FB.key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:ADMIN_EMAIL,password:pw,returnSecureToken:true})});
    const j=await r.json().catch(()=>({}));
    if(!r.ok){const m=(j.error&&j.error.message)||'';say(/INVALID|PASSWORD|LOGIN_CREDENTIALS/.test(m)?'🚫 הסיסמה לא נכונה.':/EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(m)?'🚫 עוד לא הוגדר משתמש מנהל ב-Firebase.':/OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED/.test(m)?'🚫 צריך להפעיל ב-Firebase כניסה עם סיסמה.':/TOO_MANY/.test(m)?'⏳ יותר מדי ניסיונות. חכו כמה דקות.':'😕 הכניסה לא הצליחה. (קוד: '+(m||r.status)+')',1);return}
    admin={token:j.idToken,until:Date.now()+50*60*1000};say('')}
  catch(e){say('📡 אין חיבור לשרת. מצב מנהל עובד רק באתר פינת המשחקים, עם אינטרנט.',1)}
}
function tok(){if(!admin||Date.now()>admin.until){admin=null;say('⏰ עבר זמן רב מדי. היכנסו שוב עם הסיסמה.',1);return null}return admin.token}
async function aSave(n,sc,id){
  n=(n||'').trim();if(!n||n.length>14){say('צריך כינוי של עד 14 אותיות.',1);return}
  if(!Number.isInteger(sc)||sc<1||sc>400){say('השיא צריך להיות מספר שלם בין 1 ל-400.',1);return}
  const t=tok();if(!t)return;
  try{const r=await put(col(),n,sc,id,t);if(r.status===403){say('🚫 השרת לא נתן לשמור. צריך לעדכן את כללי השמירה ב-Firebase.',1);return}if(!r.ok)throw 0;await load();say('✅ נשמר: '+n+' – '+sc)}
  catch(e){say('😕 לא הצלחתי לשמור. בדקו את החיבור לאינטרנט.',1)}
}
async function aDel(r){
  const t=tok();if(!t)return;
  try{const x=await fetch(FS+'/'+col()+'/'+r.id+'?key='+FB.key,{method:'DELETE',headers:{Authorization:'Bearer '+t}});
    if(x.status===403){say('🚫 השרת לא נתן למחוק. צריך לעדכן את כללי השמירה ב-Firebase.',1);return}if(!x.ok)throw 0;await load();say('🗑️ נמחק: '+r.n)}
  catch(e){say('😕 לא הצלחתי למחוק. בדקו את החיבור לאינטרנט.',1)}
}
function adminPanel(){
  const box=el('div','ch-admin');const p=el('p');p.innerHTML='<b>🔧 מצב מנהל</b> · רק מי שיודע את סיסמת המנהל יכול לשנות את הטבלה העולמית.';box.appendChild(p);
  if(!admin){const row=el('div','ch-row'),pw=el('input');pw.type='password';pw.placeholder='סיסמת מנהל';pw.autocomplete='current-password';pw.setAttribute('aria-label','סיסמת מנהל');
    const go=el('button',null,'🔑 כניסה');go.type='button';go.onclick=()=>login(pw.value);pw.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')login(pw.value)});row.append(pw,go);box.appendChild(row)}
  else{
    box.appendChild(el('p',null,'✅ אתה במצב מנהל · רמה: '+(C.levels[C.level()]||C.level())));
    const list=el('div','ch-list'),rows=raw[col()]||[];
    if(!rows.length)list.appendChild(el('p',null,werr[col()]?'אין חיבור לשרת.':'אין עדיין שיאים ברמה הזאת.'));
    rows.forEach(r=>{const d=el('div','ch-arow'),inp=el('input');inp.type='number';inp.min=1;inp.max=400;inp.value=r.s;inp.setAttribute('aria-label','שיא של '+r.n);inp.addEventListener('keydown',e=>e.stopPropagation());
      const sv=el('button',null,'💾');sv.type='button';sv.title='לשמור';sv.onclick=()=>aSave(r.n,+inp.value,r.id);
      const del=el('button',null,'🗑️');del.type='button';del.title='למחוק';del.onclick=()=>{if(del.dataset.arm)aDel(r);else{del.dataset.arm=1;del.textContent='בטוח?'}};
      d.append(el('span',null,r.n+(cleanName(r.n)?'':' 🙈')),inp,sv,del);list.appendChild(d)});
    box.appendChild(list);
    const ap=el('p');ap.innerHTML='<b>➕ להוסיף או לתקן שיא</b> (ברמה שנבחרה):';box.appendChild(ap);
    const row=el('div','ch-row'),an=el('input'),as=el('input');an.maxLength=14;an.placeholder='כינוי';as.type='number';as.min=1;as.max=400;as.placeholder=C.unit;as.style.maxWidth='7em';
    [an,as].forEach(x=>x.addEventListener('keydown',e=>e.stopPropagation()));
    const ad=el('button',null,'💾 לשמור');ad.type='button';ad.onclick=()=>{const n=an.value.trim(),ex=(raw[col()]||[]).find(r=>r.n===n);aSave(n,+as.value,ex&&ex.id)};
    row.append(an,as,ad);box.appendChild(row);
    const out=el('button','ch-link','🚪 יציאה ממצב מנהל');out.type='button';out.onclick=()=>{admin=null;say('יצאת ממצב מנהל.')};box.appendChild(out)}
  if(amsg){const m=el('p','ch-msg'+(amsgBad?' bad':''),amsg);m.setAttribute('aria-live','polite');box.appendChild(m)}
  return box;
}

/* ---------- styles (work on the dark cards of every game) ---------- */
const CSS=`
[data-champs-name]{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center}
[data-champs-name] label{font-weight:700}
[data-champs-name] input{flex:1;min-width:160px;max-width:260px;background:#0b1122;border:2px solid #33416A;border-radius:12px;padding:9px 12px;font:500 17px inherit;color:#FFF8EC}
[data-champs-name] input:focus{outline:none;border-color:#FFC94A}
[data-champs-name] small{flex-basis:100%;text-align:center;color:#C9D2E6;font-size:13px}
[data-champs-name].ch-need input{border-color:#ff8a7a;animation:chShake .35s}
@keyframes chShake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
.champs{background:#ffffff10;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;align-items:center;color:#FFF8EC;width:100%;box-sizing:border-box}
.champs h3{margin:0;font-family:'Fredoka','Arial Rounded MT Bold',Arial,sans-serif;font-size:20px;color:#FFC94A;text-align:center}
.ch-seg{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.ch-seg button{border:0;border-radius:99px;padding:6px 12px;background:#33416A;color:#FFF8EC;font:600 14px inherit;cursor:pointer;min-height:36px}
.ch-seg button[aria-pressed=true]{background:#FFC94A;color:#1F2A44}
.ch-stat{color:#C9D2E6;font-size:13px;text-align:center}
.ch-rank{color:#FFC94A;font-weight:700;text-align:center}
.ch-empty{color:#C9D2E6;margin:0;text-align:center}
.ch-pod{display:flex;align-items:flex-end;justify-content:center;gap:8px;width:100%;min-height:110px}
.ch-pod .pod{flex:1;max-width:130px;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
.ch-pod .nm{font-weight:700;font-size:15px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-pod .sc{font-family:'Fredoka',Arial,sans-serif;font-weight:700;font-size:20px;color:#FFC94A}
.ch-pod .blk{width:100%;border-radius:10px 10px 4px 4px;display:grid;place-items:center;font-size:26px}
.ch-pod .p1 .blk{height:62px;background:linear-gradient(#FFE28A,#FFC94A)}
.ch-pod .p2 .blk{height:44px;background:linear-gradient(#eef1f6,#c9d2e6)}
.ch-pod .p3 .blk{height:32px;background:linear-gradient(#f6cfa6,#e3a36b)}
.ch-pod .me .nm{color:#FFC94A}.ch-pod .empty{opacity:.35}
.ch-rest{list-style:none;margin:0;padding:0;width:100%;max-width:320px;display:flex;flex-direction:column;gap:3px;font-size:15px}
.ch-rest li{display:flex;justify-content:space-between;gap:8px;background:#ffffff12;border-radius:8px;padding:4px 10px}
.ch-rest li.me{background:#FFC94A33;font-weight:700}
.ch-link{border:0;background:none;color:#C9D2E6;font:600 13px inherit;text-decoration:underline;cursor:pointer;padding:4px}
.ch-admin{width:100%;background:#0b1122;border:2px solid #33416A;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;text-align:start;box-sizing:border-box}
.ch-admin p{margin:0;font-size:14px}
.ch-admin input{background:#1F2A44;border:2px solid #33416A;border-radius:10px;padding:7px 9px;font:500 15px inherit;color:#FFF8EC;min-width:0;flex:1}
.ch-admin button:not(.ch-link){border:0;border-radius:10px;padding:7px 12px;background:#FFC94A;color:#1F2A44;font:700 14px inherit;cursor:pointer;min-height:38px}
.ch-list{display:flex;flex-direction:column;gap:4px;max-height:240px;overflow:auto}
.ch-arow{display:flex;gap:6px;align-items:center;background:#ffffff10;border-radius:8px;padding:4px 6px}
.ch-arow span{flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ch-arow input{flex:none;width:5.5em;padding:4px 6px}
.ch-row{display:flex;gap:6px;flex-wrap:wrap}
.ch-msg{font-weight:700;color:#3DDC97}.ch-msg.bad{color:#ff8a7a}`;

/* ---------- public API ---------- */
window.Champs={
  /* {game, levels:{key:name}, level:()=>key, unit:'נקודות', setup:'setup', end:'end', start:'start'} */
  init(o){
    C=Object.assign({unit:'נקודות',setup:'setup',end:'end',start:'start'},o);
    const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
    const setup=document.getElementById(C.setup),end=document.getElementById(C.end),start=document.getElementById(C.start);
    if(start&&!document.querySelector('[data-champs-name]')){const n=el('div');n.setAttribute('data-champs-name','');start.parentNode.insertBefore(n,start)}
    if(setup&&!setup.querySelector('[data-champs]')){const b=el('div');b.setAttribute('data-champs','');setup.appendChild(b)}
    if(end&&!end.querySelector('[data-champs]')){const b=el('div');b.setAttribute('data-champs','');const row=end.querySelector('.row');row?end.insertBefore(b,row):end.appendChild(b)}
    if(start)start.addEventListener('click',e=>{if(!Champs.needName())return;e.stopImmediatePropagation();e.preventDefault()},true);
    if(setup)setup.addEventListener('click',e=>{if(e.target.closest('.chip,.chips button'))setTimeout(()=>{showAll=false;lastRank='';render();if(bmode==='world')load()},0)});
    // redraw a board when its screen becomes visible
    new MutationObserver(ms=>{if(ms.some(m=>!m.target.closest||!m.target.closest('[data-champs]')))render()}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['hidden']});
    render();load();flush();
  },
  /* true when there is no name yet (and it points the player to the name field) */
  needName(){
    if(pname)return false;
    const b=document.querySelector('[data-champs-name]');if(b){b.classList.remove('ch-need');void b.offsetWidth;b.classList.add('ch-need');const i=b.querySelector('input');if(i){i.focus();i.placeholder='קודם כותבים כינוי 🙂'}}
    return true;
  },
  /* call at the end of a game with the final score */
  async submit(score){
    score=Math.round(+score||0);lastRank='';
    if(!C||score<=0){render();return}
    const n=pname||'שחקן',prev=(localBoard().find(r=>r.n===n)||{s:0}).s;
    recordLocal(score);render();
    if(!pname||score<=prev)return;
    if(!cleanName(n)){lastRank='🙈 הכינוי הזה לא יעלה לטבלה של כל העולם.';render();return}
    const c=col();
    try{const r=await put(c,n,score);if(!r.ok&&r.status!==403&&r.status!==400)throw 0;await load();
      const i=(world[c]||[]).findIndex(r=>r.n===n&&r.s===score);
      if(i>=0)lastRank=i<3?`🌍 מקום ${['ראשון 🥇','שני 🥈','שלישי 🥉'][i]} בכל העולם!`:`🌍 מקום ${i+1} בכל העולם`;render()}
    catch(e){const q=J('champs-pending',[]);q.push({c,n,s:score});LS.set('champs-pending',JSON.stringify(q.slice(-40)))}
  },
  refresh(){showAll=false;lastRank='';render();if(bmode==='world')load()},
  render
};
})();
