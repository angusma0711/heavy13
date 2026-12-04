const senior = new URLSearchParams(location.search).get('level') !== 'junior';
const stages = [
  { title:'小組討論', image:0, alt:'幾名學生圍着桌子討論數字牌和顏色籌碼。',
    copy:'看看三個平台有多重。每組選一張重量牌和一個顏色籌碼。', example:'例如：重量 5 ＋ 紅色籌碼' },
  { title:'代表秘密提交', image:1, alt:'學生在導師身旁小聲說話，導師用平板輸入。',
    copy:'一組派一位代表，小聲把重量和籌碼告訴導師。白板只會顯示哪組已提交。' },
  { title:'同時揭曉', image:2, alt:'同學望向白板，導師指着三個顏色平台。',
    copy:'全部提交後，導師一次公開。彩虹先放，其餘由重到輕。同重量由優先組起按組號排。',
    example:'彩虹先放 → 重量 6 → 重量 3' },
  { title:'輪流放一顆', image:3, alt:'一位學生把一顆紫色石頭放到藍色平台。',
    copy:'數字是一顆石頭的重量。紅、綠、藍籌碼放到同色平台；彩虹輪到實際放置時才選平台。' },
  ...(senior?[{title:'高階版可以延後', image:3, alt:'接近平台的石頭還未放下。',
    copy:'每組每 7 回合可延後兩次，每輪最多一次。最後一組不可延後，先延後的組排在後面。'}]:[]),
  { title:'到 13，就超載！', image:4, alt:'導師移走平台上的舊石頭，留下一顆新的紫色石頭。',
    copy:'達到或超過 13：移走所有舊石頭，只留新石頭。每顆舊石頭罰 1 分，重量 0 也計算。',
    example:'舊石頭 6、0、4 ＋ 新石頭 3 → 留下 3，罰 3 分' },
  { title:'結算，再玩下一輪', image:5, alt:'兩組學生與導師在白板旁一起看結果。',
    copy:'最後被罰的組，下輪同重量優先。用過的牌和籌碼要等補充。完局罰分最少的一組勝出。',
    example:senior?'14 回合模式：完成第 7 回合後補牌。':'初階版：共 7 回合。' }
];
let current=0;
const get = id => document.getElementById(id);
get('level').textContent = senior?'P4–6 高階版':'P1–3 初階版';
const dots = stages.map((stage, index)=>{
  const button=document.createElement('button');
  button.textContent=String(index+1);
  button.setAttribute('aria-label','第 '+(index+1)+' 頁：'+stage.title);
  button.onclick=()=>show(index);
  get('dots').append(button);
  return button;
});
function show(index) {
  if (index<0 || index>=stages.length) return;
  current=index;
  const stage=stages[index];
  get('scene').style.backgroundPosition = (stage.image%3*50)+'% '+(stage.image>=3?'100%':'0%');
  get('scene').setAttribute('aria-label',stage.alt);
  get('progress').textContent=(index+1)+' / '+stages.length;
  get('slide-title').textContent=stage.title;
  get('slide-copy').textContent=stage.copy;
  get('example').textContent=stage.example??'';
  get('prev').disabled=index===0;
  get('next').textContent=index===stages.length-1?'由頭再看':'下一頁';
  dots.forEach((dot,i)=>dot.setAttribute('aria-current',i===index?'step':'false'));
}
get('prev').onclick=()=>show(current-1);
get('next').onclick=()=>show(current===stages.length-1?0:current+1);
document.addEventListener('keydown',event=>{
  if (event.key==='ArrowLeft') show(current-1);
  if (event.key==='ArrowRight') show(current+1);
});
show(0);
