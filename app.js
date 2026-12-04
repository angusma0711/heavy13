import { connectPeer, disconnectPeer, peerRequest, peerStatus } from './peer.js?v=4';

const app = document.querySelector('#app');
const status = document.querySelector('#connection');
const notice = document.querySelector('#notice');
const board = document.body.dataset.screen === 'board' || location.pathname.endsWith('/board');
document.body.classList.toggle('board',board);
const colorNames = {red:'紅色',green:'綠色',blue:'藍色',wild:'彩虹'};
const phases = {submit:'秘密提交',revealed:'選擇已公開',place:'依序放置',summary:'回合結算',finished:'遊戲結束'};
const phaseHelp = {submit:'先小組討論，再由代表向導師小聲提交重量和籌碼。',revealed:'按隊列準備放置。彩虹組在實際放置時才選平台。',place:'觀察平台重量，輪到的小組可口頭指示導師。',summary:'檢查本輪罰分和剩餘資源，準備下一回合。',finished:'累積罰分最少的小組勝出。'};
const levels = {junior:'P1–3 初階版',senior:'P4–6 高階版'};
const levelTips = {junior:'共 7 回合。輪到便放置，彩虹可選任一平台。',senior:'可選 7 或 14 回合。每組每 7 回合可延後兩次。'};
const escape = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
const hosted = location.hostname.endsWith('.github.io') || params.get('transport') === 'peer';
const saveKey=hosted?'sample-lab-pages':'sample-lab';
let saved;
try { saved = JSON.parse(localStorage.getItem(saveKey) || 'null'); } catch {}
let id = board ? params.get('game') : saved?.id;
let key = board ? null : saved?.key;
let pane = board ? 'teams' : 'control', teamPage = 0, historyRound = 0;
const rulesLink = document.querySelector('#rules-link');
function updateGuide(level) { rulesLink.href='./rules.html?level='+level; }
let state, revision = -1, busy = false, selected = 0, pairingUrl, timer;
function notify(message) {
  notice.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(()=>{notice.textContent='';},4200);
}
async function request(path, options = {}) {
  if (hosted) return peerRequest(path,options,board);
  const response = await fetch('./api/'+path,{method:options.method ?? 'GET',
    headers:{...(key ? {Authorization:'Bearer '+key}:{}),...(options.data ? {'Content-Type':'application/json'}:{})},
    body:options.data ? JSON.stringify(options.data) : undefined});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function newPlacement(previous, next) {
  if (!previous || next.serial <= previous.serial) return null;
  const event = next.events.findLast(item => item.type === 'place');
  if (!event) return null;
  return {
    ...event,
    removed: event.removed ?? (event.overload && next.serial === previous.serial + 1 ? previous.platforms[event.color] : [])
  };
}
function accept(data) {
  if (data.revision <= revision) return;
  revision = data.revision;
  const placement = board ? newPlacement(state, data.state) : null;
  const newPhase = state?.phase !== data.state.phase;
  state = data.state;
  if (board && newPhase) pane = state.phase === 'submit' ? 'teams' : 'activity';
  if (state.submitted[selected]) {
    const pending = state.submitted.indexOf(false);
    if (pending >= 0) selected = pending;
  }
  render(placement);
}
function setup() {
  status.textContent = '導師控制台';
  app.innerHTML = '<section class="setup"><div><p class="eyebrow">P1–P6 小組策略遊戲</p><h1>限重 13<br>樣本隔離室</h1><p class="sub">三個平台，一個安全上限。小組秘密分配樣本，推算其他組的選擇。</p></div><form class="panel" id="setup"><h2>開新一局</h2><label>年級版本<select name="level"><option value="junior">P1–3 初階版</option><option value="senior" selected>P4–6 高階版</option></select></label><p class="hint" id="level-tip"></p><label>小組數<select name="count"><option>2</option><option selected>3</option><option>4</option></select></label><label>回合數<select name="total"><option value="7">7 回合</option><option value="14">14 回合</option></select></label><div id="names"></div><button class="primary">建立遊戲</button></form></section>';
  const form = document.querySelector('#setup');
  const names = document.querySelector('#names');
  const updateNames = () => {
    const previous = [...names.querySelectorAll('input')].map(input=>input.value);
    names.innerHTML = Array.from({length:+form.elements.count.value},(_,i)=>'<label>第 '+(i+1)+' 組<input name="team" maxlength="20" required value="'+escape(previous[i] ?? '第 '+(i+1)+' 組')+'"></label>').join('');
  };
  const updateLevel = () => {
    const level = form.elements.level.value;
    const junior = level === 'junior';
    const total = form.elements.total;
    if (junior) total.value = '7';
    total.querySelector('[value="14"]').disabled = junior;
    document.querySelector('#level-tip').textContent = levelTips[level];
    updateGuide(level);
  };
  updateNames();
  updateLevel();
  form.elements.level.onchange = updateLevel;
  form.elements.count.onchange = updateNames;
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    form.querySelector('button').disabled = true;
    try {
      const data = await request('games',{method:'POST',data:{names:new FormData(form).getAll('team'),total:+form.elements.total.value,level:form.elements.level.value}});
      id=data.id; key=data.key; revision=-1;
      try { localStorage.setItem(saveKey, JSON.stringify({id,key})); } catch {}
      await setPairing();
      status.textContent = '導師控制台';
      accept(data);
    } catch(err) { notify(err.message); }
    finally { busy=false; form.querySelector('button').disabled=false; }
  };
}
const teamName = i => escape(state.teams[i].name);
const button = (action,label,primary=false,disabled=false) =>
  '<button type="button" data-action="'+action+'" class="'+(primary?'primary':'')+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const pebble = (weight, extra = '') => '<span class="pebble '+extra+'">'+weight+'</span>';
function tray(stones, placement) {
  const removed = placement?.removed ?? [];
  const pebbles = stones.map((weight, index) => pebble(weight, placement && index === stones.length - 1 ? 'pebble-in' : '')).join('');
  return '<div class="tray"><img class="tray-image" src="./lab-tray.png" alt="" draggable="false">'+
    '<div class="tray-floor '+(stones.length>8?'crowded':'')+'" aria-label="石頭重量">'+(pebbles || '<span class="tray-empty">空盤</span>')+'</div>'+
    (removed.length ? '<div class="tray-floor removed '+(removed.length>8?'crowded':'')+'" aria-hidden="true">'+removed.map(weight=>pebble(weight)).join('')+'</div>' : '')+'</div>';
}
function platforms(placement) {
  return '<section class="platforms" aria-label="平台">'+Object.entries(state.platforms).map(([color,stones])=>{
    const total = stones.reduce((a,b)=>a+b,0);
    const incoming = placement?.color===color ? placement : null;
    return '<article class="platform '+color+(incoming?.overload?' tray-overload':'')+'"><div class="platform-heading"><h2>'+colorNames[color]+'平台</h2><div class="weight">'+total+' <small>/ 13</small></div></div>'+
      (board ? tray(stones,incoming) : '<div class="meter"><span style="width:'+(total/13*100)+'%"></span></div><div class="stones" aria-label="石頭重量">'+(stones.length?stones.map(n=>'<span class="stone">'+n+'</span>').join(''):'<span class="hint">空置</span>')+'</div>')+'</article>';
  }).join('')+'</section>';
}
function teams() {
  const entries = state.teams.map((t,i)=>({t,i}));
  const visible = board ? entries : entries.slice(teamPage*2,teamPage*2+2);
  return '<section class="teams" aria-label="小組">'+visible.map(({t,i})=>{
    const c = state.choices[i];
    return '<article class="team'+(state.phase==='place'&&state.queue[0]===i?' active':'')+'"><h3>'+teamName(i)+'</h3><p class="penalty">'+t.points+' 罰分</p>'+
    (state.priority===i?'<span class="badge live">同重量優先</span>':'')+'<p>數字牌 '+(t.cards.join(' · ')||'—')+'</p><p>籌碼 '+Object.entries(t.chips).map(([c,n])=>colorNames[c]+' '+n).join('　')+'</p>'+
    (state.phase==='submit' ? '<p class="hint">'+(state.submitted[i]?'已提交':'待提交')+'</p>' : '')+
    (c?'<p>選擇 '+c.weight+' · '+colorNames[c.chip]+'</p>':'')+'</article>';
  }).join('')+'</section>'+ (!board && state.teams.length>2?'<div class="row team-pager">'+button('team-prev','上一組',false,teamPage===0)+button('team-next','下一組',false,teamPage*2+2>=state.teams.length)+'</div>':'');
}
function eventLine(e) {
  if (e.type==='delay') return teamName(e.team)+' 延後放置';
  return teamName(e.team)+' · '+colorNames[e.color]+'平台 +'+e.weight+
    (e.overload ? ' → '+e.attempt+'，超載！移走 '+e.penalty+' 顆舊石頭，罰 '+e.penalty+' 分。留下新石頭（重量 '+e.result+'）。' : ' → '+e.result);
}
function gameStatus() {
  const last = state.events.at(-1);
  return (state.rankings.length ? '<section class="panel"><h2>最終排名</h2><ul>'+state.rankings.map(r=>'<li>第 '+r.rank+' 名 · '+teamName(r.team)+' · '+state.teams[r.team].points+' 罰分</li>').join('')+'</ul></section>' : '')+
    (state.queue.length ? '<section class="panel"><h2>放置順序</h2><div class="queue">'+state.queue.map((i,j)=>'<span class="badge '+(j===0?'live':'')+'">'+(j+1)+' · '+teamName(i)+'</span>').join('')+'</div></section>' : '')+
    (last && state.phase!=='finished' ? '<section class="panel '+(last.overload?'alert':'')+'"><h2>最新動態</h2><p>'+eventLine(last)+'</p></section>':'');
}
function submission() {
  const team = state.teams[selected], choice = state.choices[selected];
  return '<form id="entry" class="entry"><label class="wide">提交小組<select id="team">'+state.teams.map((_,i)=>'<option value="'+i+'" '+(selected===i?'selected':'')+'>'+teamName(i)+(state.submitted[i]?'（已提交）':'')+'</option>').join('')+'</select></label>'+
    '<label>重量<select name="weight" required><option value="">選擇數字</option>'+[0,1,2,3,4,5,6].map(w=>'<option '+(!team.cards.includes(w)?'disabled':'')+' '+(choice?.weight===w?'selected':'')+'>'+w+'</option>').join('')+'</select></label>'+
    '<label>籌碼<select name="chip" required><option value="">選擇籌碼</option>'+Object.entries(team.chips).map(([c,n])=>'<option value="'+c+'" '+(!n?'disabled':'')+' '+(choice?.chip===c?'selected':'')+'>'+colorNames[c]+'（'+n+'）</option>').join('')+'</select></label>'+
    '<div class="row wide"><button>'+ (choice?'更新提交':'確認提交')+'</button>'+(choice?button('clear','清除提交'):'')+'</div></form>'+
    '<div class="actions">'+button('reveal','公開所有選擇',true,!state.submitted.every(Boolean))+'</div>';
}
function controls() {
  let content = '';
  if (state.phase==='submit') content=submission();
  if (state.phase==='revealed') content=button('start','開始放置',true);
  if (state.phase==='place') {
    const i=state.queue[0], c=state.choices[i];
    const place = c.chip==='wild' ? Object.keys(state.platforms).map(color=>button('place:'+color,'放到'+colorNames[color]+'平台',true)).join('') :
      button('place','放到'+colorNames[c.chip]+'平台',true);
    content='<p>'+teamName(i)+' · 重量 '+c.weight+'</p><div class="actions">'+place+
      (state.level==='senior'?button('delay','延後放置（剩 '+state.delayRemaining[i]+' 次）',false,state.queue.length<2||state.delayed.includes(i)||!state.delayRemaining[i]):'')+'</div>';
  }
  if (state.phase==='summary') content=button('next','下一回合',true);
  return '<div class="controls"><section class="panel"><h2>導師操作</h2>'+content+
    '<div class="actions">'+button('undo','撤銷上一步',false,state.phase==='revealed')+button('restart','開新一局')+'</div></section></div>';
}
function render(placement = null) {
  updateGuide(state.level);
  const tabs = [...(board ? [] : [['control','導師操作']]),['teams','小組資源'],['activity','放置及結算'],...(board ? [] : [['pair','投影設定']])];
  const tabButtons = tabs.map(([id,label])=>'<button type="button" data-action="pane:'+id+'" aria-pressed="'+(pane===id)+'">'+label+'</button>').join('');
  let content = pane==='control'?controls():pane==='teams'?teams():pane==='activity'?gameStatus():
    '<section class="panel"><h2>E-board 投影</h2><p class="hint">在新視窗查看本局二維碼及白板網址。</p><a class="as-button primary" href="'+escape(pairingUrl)+'" target="_blank" rel="noopener">開啟投影設定</a></section>';
  if (pane==='activity' && !content) content='<p class="hint">揭曉後會顯示放置次序及結算。</p>';
  if (!board && pane==='activity' && state.history.length) {
    const round = state.history[Math.min(historyRound,state.history.length-1)];
    const lastPlacement = round.events.filter(event=>event.type==='place').at(-1);
    if (lastPlacement) content += '<div class="row history-nav">'+button('history-prev','較早回合',false,historyRound===0)+'<span>第 '+round.round+' 回合最後一次放置：'+eventLine(lastPlacement)+'</span>'+button('history-next','較後回合',false,historyRound>=state.history.length-1)+'</div>';
  }
  app.innerHTML='<section class="hero"><div><p class="eyebrow">'+(board?'課室 E-board':'導師控制台')+' · '+levels[state.level]+'</p><h1>'+phases[state.phase]+'</h1><p class="sub phase-help">'+phaseHelp[state.phase]+'</p></div><span class="counter">第 '+state.round+' / '+state.total+' 回合</span></section>'+
    platforms(placement)+'<nav class="pane-nav" aria-label="遊戲畫面">'+tabButtons+'</nav><div class="pane">'+content+'</div>';
  const entry = document.querySelector('#entry');
  if (entry) {
    entry.querySelector('#team').onchange = e => {selected=+e.target.value;render();};
    entry.onsubmit = e => {e.preventDefault();const data = new FormData(entry);send({type:'submit',team:selected,weight:+data.get('weight'),chip:data.get('chip')});};
  }
}
app.addEventListener('click',e=>{
  const action=e.target.closest('button')?.dataset.action;
  if (!action) return;
  if (action==='restart') {
    if (busy || !confirm('離開目前遊戲並返回開局設定？')) return;
    if (hosted) disconnectPeer();
    id=null;key=null;state=null;selected=0;pane='control';teamPage=0;historyRound=0;
    try { localStorage.removeItem(saveKey); } catch {}
    setup();
    return;
  }
  const [type,color]=action.split(':');
  if (type==='pane') {pane=color; render();return;}
  if (type==='team-prev' || type==='team-next') {teamPage+=type==='team-next'?1:-1;render();return;}
  if (type==='history-prev' || type==='history-next') {historyRound+=type==='history-next'?1:-1;render();return;}
  send({type,color,team:selected});
});
async function send(action) {
  if (busy) return;
  busy = true;
  try { accept(await request('games/'+id,{method:'POST',data:{...action,revision}})); }
  catch(err) { notify(err.message); }
  finally { busy=false; }
}
function setPairing() {
  const url=new URL('./deploy.html',location.href);
  url.searchParams.set('game',id);
  if (params.get('transport')==='peer') url.searchParams.set('transport','peer');
  pairingUrl=url.href;
}
async function poll() {
  const active = id;
  if (active && !busy) {
    try {
      const data = await request('games/'+active);
      if (id===active && !busy) {
        accept(data);
        status.textContent=hosted ? peerStatus : board?'展示已連線':'導師控制台';
      }
    } catch(err) {
      if (id===active) {
        status.textContent=hosted ? peerStatus : '連線中斷 · 自動重試';
        if (!state) app.innerHTML='<section class="panel"><h2>暫時無法加入</h2><p>'+escape(err.message)+'</p>'+(board?'':'<button data-action="restart">回到開局設定</button>')+'</section>';
      }
    }
  }
  setTimeout(poll,750);
}
if (board && !id) app.innerHTML='<section class="panel"><h1>等候連線</h1><p>請從導師畫面開啟本局的展示連結。</p></section>';
if (!board && !id) setup();
if (!board && id) setPairing();
if (hosted && /^[a-f0-9]{16}$/.test(id ?? '')) connectPeer(id,board);
poll();
