import { qrSvg } from './qr.mjs';
const app = document.querySelector('#app');
const params = new URLSearchParams(location.search);
const id = params.get('game');
const teacherUrl = new URL('./index.html',location.href);
const url = new URL('./board.html',location.href);
const hosted=location.hostname.endsWith('.github.io') || params.get('transport') === 'peer';
if (params.get('transport') === 'peer') {
  teacherUrl.searchParams.set('transport','peer');
  url.searchParams.set('transport','peer');
}
app.innerHTML = '<p class="eyebrow">課室 E-board</p><h1>投影設定</h1><section class="panel deploy-grid"><div><h2>在白板開啟展示頁</h2><p id="instructions"></p><p><a class="deploy-link" id="board-url"></a></p><div class="actions"><a class="as-button primary" id="launch" target="_blank" rel="noopener">開啟 E-board</a><button id="copy">複製網址</button><a class="as-button" id="return">返回導師平板</a></div></div><img alt="本局的 E-board 二維碼" id="qr"></section>';
document.querySelector('#return').href=teacherUrl;
if (!/^[a-f0-9]{16}$/.test(id ?? '')) {
  document.querySelector('#instructions').textContent='請先在導師平板建立一局，再開啟投影設定。';
  for (const selector of ['#launch','#copy','#qr']) document.querySelector(selector).hidden=true;
} else {
  url.searchParams.set('game',id);
  if (!hosted && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)) {
    try {
      const {hosts}=await (await fetch('./api/network')).json();
      if (hosts.length) url.hostname=hosts[0];
    } catch {}
  }
  document.querySelector('#instructions').textContent=hosted ?
    '用白板掃描二維碼或開啟下方網址。請保持導師平板的遊戲頁開啟。' :
    '讓兩部裝置連上同一個 Wi-Fi，再用白板掃描二維碼或開啟下方網址。';
  const link=document.querySelector('#board-url');
  link.href=url; link.textContent=url;
  document.querySelector('#launch').href=url;
  try { document.querySelector('#qr').src='data:image/svg+xml,'+encodeURIComponent(qrSvg(url.href)); }
  catch { document.querySelector('#qr').hidden=true; }
  document.querySelector('#copy').onclick=async()=> {
    try { await navigator.clipboard.writeText(url.href); document.querySelector('#copy').textContent='已複製'; }
    catch { prompt('複製展示網址',url.href); }
  };
}
