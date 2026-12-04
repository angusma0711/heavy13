export const colors = ['red', 'green', 'blue'];
export const chips = [...colors, 'wild'];
const supplies = () => ({ cards: [0, 1, 2, 3, 4, 5, 6], chips: {red: 2, green: 2, blue: 2, wild: 1} });
export function requireRule(ok, message) { if (!ok) throw new Error(message); }

const delayBudget = 2;
const delaysLeft = (game, team) => {
  const first = game.round > 7 ? 8 : 1;
  const used = [...game.history.filter(r => r.round >= first && r.round < game.round).flatMap(r => r.events), ...game.events]
    .filter(event => event.type === 'delay' && event.team === team).length;
  return Math.max(0, delayBudget - used);
};

export function newGame(names, total, level = 'senior') {
  requireRule(Array.isArray(names) && names.length >= 2 && names.length <= 4 &&
    names.every(n => typeof n === 'string' && n.trim().length > 0 && n.trim().length <= 20), '請輸入 2–4 個組名（每個最多 20 字）。');
  requireRule(total === 7 || total === 14, '請選擇 7 或 14 回合。');
  requireRule(level === 'junior' || level === 'senior', '請選擇適用年級。');
  requireRule(level !== 'junior' || total === 7, 'P1–3 版使用 7 回合。');
  return { level, total, round: 1, phase: 'submit', priority: 0, teams: names.map(name => ({
    name: name.trim(), ...supplies(), points: 0, lastPenalty: null
  })), platforms: { red: [], green: [], blue: [] }, choices: {}, queue: [], delayed: [],
    events: [], history: [], lastHit: null, serial: 0 };
}

export function view(game, teacher) {
  const {choices, ...state} = game;
  return { ...state, level: game.level ?? 'senior',
    delayRemaining: game.teams.map((_, i) => game.level === 'junior' ? 0 : delaysLeft(game, i)),
    submitted: game.teams.map((_, i) => Object.hasOwn(choices, i)),
    choices: teacher || game.phase !== 'submit' ? choices : {},
    rankings: game.phase === 'finished' ? rankings(game.teams) : [] };
}

function rankings(teams) {
  const sorted = teams.map((team, index) => ({...team, index})).sort((a,b) =>
    a.points - b.points || (a.lastPenalty ?? -1) - (b.lastPenalty ?? -1));
  return sorted.map((team,i) => {
    const first = sorted.findIndex(t => t.points === team.points && t.lastPenalty === team.lastPenalty);
    return { team: team.index, rank: Math.min(i, first) + 1 };
  });
}

export function act(game, action) {
  const g = structuredClone(game);
  const { type, team, weight, chip, color } = action;
  const current = g.queue[0];
  if (type === 'submit' || type === 'clear') {
    requireRule(g.phase === 'submit' && Number.isInteger(team) && g.teams[team], '目前不能修改提交。');
    if (type === 'clear') delete g.choices[team];
    else {
      requireRule(g.teams[team].cards.includes(weight) && chips.includes(chip) && g.teams[team].chips[chip] > 0, '這張牌或籌碼已用完。');
      g.choices[team] = {weight, chip};
    }
  } else if (type === 'reveal') {
    requireRule(g.phase === 'submit' && Object.keys(g.choices).length === g.teams.length, '請先完成所有組的提交。');
    const n = g.teams.length;
    g.queue = g.teams.map((_,i) => i).sort((a,b) =>
      Number(g.choices[b].chip === 'wild') - Number(g.choices[a].chip === 'wild') ||
      g.choices[b].weight - g.choices[a].weight ||
      (a - g.priority + n) % n - (b - g.priority + n) % n);
    for (const [i, c] of Object.entries(g.choices)) {
      g.teams[i].cards = g.teams[i].cards.filter(w => w !== c.weight);
      g.teams[i].chips[c.chip]--;
    }
    g.phase = 'revealed';
  } else if (type === 'start') {
    requireRule(g.phase === 'revealed', '請先公開所有選擇。');
    g.phase = 'place';
  } else if (type === 'delay') {
    requireRule(g.level !== 'junior' && g.phase === 'place' && g.queue.length > 1 &&
      !g.delayed.includes(current) && delaysLeft(g, current) > 0, '這組現在不能延後。');
    g.queue.shift();
    // Put new delays ahead of earlier delays.
    const next = g.queue.findIndex(i => g.delayed.includes(i));
    g.queue.splice(next < 0 ? g.queue.length : next, 0, current);
    g.delayed.push(current);
    g.events.push({ type: 'delay', team: current });
  } else if (type === 'place') {
    requireRule(g.phase === 'place' && current !== undefined, '目前不能放置。');
    const c = g.choices[current];
    const target = c.chip === 'wild' ? color : c.chip;
    requireRule(colors.includes(target), '請選擇平台。');
    const previous = g.platforms[target];
    const attempt = previous.reduce((sum, stone) => sum + stone, c.weight);
    const overload = attempt >= 13;
    const penalty = overload ? previous.length : 0;
    g.serial++;
    g.platforms[target] = overload ? [c.weight] : [...previous, c.weight];
    if (overload) {
      g.teams[current].points += penalty;
      g.teams[current].lastPenalty = g.serial;
      g.lastHit = current;
    }
    g.events.push({type: 'place', team: current, color: target, weight: c.weight, attempt, penalty, overload,
      removed: overload ? previous : [],
      result: g.platforms[target].reduce((sum, w) => sum + w, 0)});
    g.queue.shift();
    if (!g.queue.length) {
      if (g.lastHit !== null) g.priority = g.lastHit;
      g.history.push({round: g.round, choices: g.choices, events: g.events});
      g.phase = g.round === g.total ? 'finished' : 'summary';
    }
  } else if (type === 'next') {
    requireRule(g.phase === 'summary', '請先完成本回合。');
    g.round++;
    if (g.round === 8) g.teams.forEach(t => Object.assign(t, supplies()));
    Object.assign(g, {phase: 'submit', choices: {}, queue: [], delayed: [], events: [], lastHit: null});
  } else throw new Error('不支援的操作。');
  return g;
}
