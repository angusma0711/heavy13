import { act, newGame, view, requireRule } from './game.mjs?v=4';

const prefix = 'sample-lab-host-';
const clientUrl = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
let loading;
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!loading) loading = new Promise((resolve,reject)=>{
    const script = document.createElement('script');
    script.src = clientUrl;
    script.onload = () => window.Peer ? resolve(window.Peer) : reject(Error('未能載入投影服務。'));
    script.onerror = () => reject(Error('未能載入投影服務。'));
    document.head.append(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}
let closeSession = () => {};
let push = () => {};
let boardData;
export let peerStatus = '';
export function disconnectPeer() { closeSession(); closeSession=()=>{}; push=()=>{}; }

export function connectPeer(id, board) {
  disconnectPeer();
  boardData = undefined;
  peerStatus = '等待投影連線';
  let peer, link, stopped = false, timer;
  const viewers = new Set();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(prefix+id) : null;
  const snapshot = () => {
    const s = JSON.parse(localStorage.getItem(prefix+id));
    return { revision:s.revision, state:view(s.game,false) };
  };
  const receive = data => {
    if (data?.state && Number.isInteger(data.revision)) {
      boardData = data;
      peerStatus = '展示已連線';
    }
  };
  push = () => {
    const data = snapshot();
    channel?.postMessage(data);
    for (const connection of viewers) if (connection.open) connection.send(data);
  };
  if (channel) channel.onmessage = ({data}) => {
    if (board) receive(data);
    else if (data === 'ready') channel.postMessage(snapshot());
  };
  if (board) channel?.postMessage('ready');
  closeSession = () => {
    stopped=true;
    clearTimeout(timer);
    channel?.close();
    peer?.destroy();
  };
  function retry() {
    if (stopped) return;
    clearTimeout(timer);
    timer=setTimeout(()=>board && peer?.open ? join() : start(),3000);
  }
  function join() {
    if (link?.open) return;
    link?.close();
    link=peer.connect(prefix+id,{reliable:true,serialization:'json'});
    const connection=link;
    const watchdog=setTimeout(()=>{ if (!connection.open && connection===link) retry(); },7000);
    connection.on('data',receive);
    connection.on('open',()=>clearTimeout(watchdog));
    connection.on('close',()=>{clearTimeout(watchdog);if (connection===link && !stopped) {peerStatus='展示斷線 · 正在重連';retry();}});
    connection.on('error',()=>{clearTimeout(watchdog);if (connection===link) retry();});
  }
  async function start() {
    try {
      const Peer=await loadPeer();
      if (stopped) return;
      peer?.destroy();
      peer = board ? new Peer({secure:true}) : new Peer(prefix+id,{secure:true});
      peer.on('open',()=>{
        if (board) join();
        else peerStatus='投影服務已就緒';
      });
      peer.on('connection',connection=>{
        if (board) { connection.close(); return; }
        connection.on('open',()=>{viewers.add(connection);connection.send(snapshot());});
        const remove=()=>viewers.delete(connection);
        connection.on('close',remove);
        connection.on('error',remove);
      });
      peer.on('disconnected',()=>{peerStatus='投影服務斷線 · 正在重連';retry();});
      peer.on('error',()=>{peerStatus='等待投影連線 · 正在重試';retry();});
    } catch { peerStatus='投影服務未能連線 · 正在重試';retry(); }
  }
  start();
}

export async function peerRequest(path,{data} = {},board) {
  if (path === 'games') {
    const game = newGame(data.names,data.total,data.level);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
    localStorage.setItem(prefix+id,JSON.stringify({game,revision:0,past:[]}));
    connectPeer(id,false);
    return {id,revision:0,state:view(game,true)};
  }
  if (board) {
    requireRule(boardData,'等待導師連線。請讓導師平板保持開啟。');
    return boardData;
  }
  const id=path.split('/')[1], storageKey=prefix+id;
  const s=JSON.parse(localStorage.getItem(storageKey));
  requireRule(s,'找不到本瀏覽器的遊戲。請重新開局。');
  if (data) {
    requireRule(data.revision===s.revision,'遊戲已更新，請重試。');
    if (data.type==='undo') {
      requireRule(s.past.length,'沒有可撤銷的操作。');
      s.game=s.past.pop();
    } else {
      const next=act(s.game,data);
      s.past=data.type==='reveal' ? [] : [...s.past,s.game].slice(-12);
      s.game=next;
    }
    s.revision++;
    localStorage.setItem(storageKey,JSON.stringify(s));
    push();
  }
  return {revision:s.revision,state:view(s.game,true)};
}
