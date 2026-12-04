const badge = (label, classes = '') => '<span class="sample '+classes+'">'+label+'</span>';
const group = (html, label) => '<div class="diagram-group">'+html+'<small>'+label+'</small></div>';
const arrow = '<span class="diagram-arrow" aria-hidden="true">→</span>';
const card = (title, diagram, prose) => '<article class="rule-card"><div class="diagram" aria-hidden="true">'+diagram+'</div><h3>'+title+'</h3><p>'+prose+'</p></article>';
export function rules(level) {
  return '<details class="rules"><summary>圖解玩法</summary><div class="rule-grid">'+
    card('秘密選擇',group(badge('5')+badge('紅','sample-red'),'重量 ＋ 籌碼')+arrow+group(badge('🔒'),'口頭提交'),
      '小組先討論。代表向導師小聲說一個重量和一個籌碼。每次只放一顆石頭。')+
    card('揭曉及放置',group(badge('彩虹','sample-wild')+badge('6')+badge('3'),'由左至右'),
      '彩虹先放，輪到時可選任一平台。其他組由重到輕。同重量由優先組起按組號排。')+
    card('剛好 13 也超載',group(badge('6')+badge('0')+badge('4'),'舊石頭 10')+group(badge('+3','sample-green'),'新石頭')+arrow+group(badge('3','sample-green'),'只剩新石頭'),
      '10 ＋ 3 ＝ 13。移走 6、0、4 三顆舊石頭，留下 3，放置的組罰 3 分。')+
    card('罰分最少勝出',group(badge('1','sample-green'),'甲組')+group(badge('3'),'乙組'),
      '甲組勝出。罰分相同時，最後一次被罰較早的一組排名較高；完全相同則並列。最後被罰的組，下輪同重量優先。')+
    (level==='senior'?card('高階版可延後',group(badge('2'),'每 7 回合')+arrow+group(badge('1'),'用掉一次'),
      '每組每 7 回合可延後兩次，每回合最多一次。最後一組不可延後。先延後的組排在後面。'):'')+
    '</div></details>';
}
