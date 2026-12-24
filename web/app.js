'use strict';
/* 트레센 공방(서폿카 편성기) — 데이터: window.COURSES / SKILLS / GAINS / CARDS (build/build_data.py 생성) */

const IMG_CARD = '../umamusumedb-main/public/img/cards/';
// 같은 경기장·노면·거리에 코스가 둘인 곳(니가타 2000, 교토 1400·1600)은 안쪽/바깥쪽 코스
const laneTxt = c => c && c.lane ? ` ${c.lane}` : '';
const IMG_ROOT = '../umamusumedb-main/public';
const PAGE = 30;          // 랭킹 한 번에 보여줄 개수
const PICK_PAGE = 60;     // 카드 선택창 한 번에 보여줄 개수
const STYLE_NAME = { 1: '도주', 2: '선행', 3: '선입', 4: '추입' };
const TYPE_NAME = { speed: '스피드', stamina: '스태미나', power: '파워', guts: '근성', wisdom: '지능', friend: '친구', group: '그룹' };
const EFFECT = [
  ['friendship_bonus', '우정 보너스', '%'], ['motivation_bonus', '의욕 효과 업', '%'], ['training_bonus', '트레이닝 효과 업', '%'],
  ['initial_bond', '초기 인연 게이지', ''], ['specialty_priority', '득의율 업', ''], ['race_bonus', '레이스 보너스', '%'],
  ['fan_bonus', '팬 수 보너스', '%'], ['hint_levels', '힌트 Lv 업', ''], ['hint_frequency', '힌트 발생률 업', '%'],
  ['skill_point_bonus', '스킬 Pt 보너스', ''], ['speed_bonus', '스피드 보너스', ''], ['stamina_bonus', '스태미나 보너스', ''],
  ['power_bonus', '파워 보너스', ''], ['guts_bonus', '근성 보너스', ''], ['wisdom_bonus', '지능 보너스', ''],
  ['initial_speed', '초기 스피드', ''], ['initial_stamina', '초기 스태미나', ''], ['initial_power', '초기 파워', ''],
  ['initial_guts', '초기 근성', ''], ['initial_wisdom', '초기 지능', ''], ['wisdom_friendship_recovery', '지능 우정 체력 회복', ''],
  ['event_effectiveness', '이벤트 효과 업', '%'], ['event_recovery', '이벤트 회복량 업', '%'],
  ['failure_protection', '실패율 감소', '%'], ['energy_cost_reduction', '체력 소비 감소', '%'],
];
const EFFECT_MAP = Object.fromEntries(EFFECT.map(([k, n, u]) => [k, { n, u }]));

// ---------------------------------------------------------------- 인덱스
// 진화 스킬(data/evo.js): 스킬 표·코스별 마신에 합친다. 발동 위치는 data/evo/코스ID.js(posOf)
const EVO_OF = new Map();   // 우마무스메(의상) id → 진화 스킬 id들
if (window.EVO) {
  Object.assign(SKILLS, EVO.skills);
  for (const [cid, rows] of Object.entries(EVO.gains)) if (GAINS[cid]) GAINS[cid].push(...rows);
  for (const s of Object.values(EVO.skills)) for (const c of s.cards || []) { if (!EVO_OF.has(c)) EVO_OF.set(c, []); EVO_OF.get(c).push(s.id); }
  for (const l of EVO_OF.values()) l.sort((a, b) => String(a).localeCompare(String(b)));   // (대도주)처럼 갈라 놓은 스킬(id 뒤에 숫자가 더 붙음)을 원래 스킬 바로 뒤로
}
const CARD_BY_ID = new Map(CARDS.map(c => [c.id, c]));
const SKILL_CARDS = new Map(); // skillId -> [{card, event}]
for (const c of CARDS) {
  for (const s of c.hint) pushMap(SKILL_CARDS, s, { card: c, event: false });
  for (const s of c.event) pushMap(SKILL_CARDS, s, { card: c, event: true });
}
function pushMap(m, k, v) { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }
// ◎ 스킬은 ○ 스킬을 얻은 뒤 이어서 배우는 것이라 얻는 곳이 ○와 같다. 데이터에는 ○에만 적혀 있으므로 ◎를 ○로 바꿔 찾는다
const UPPER_OF = new Map();   // ○ id → ◎ id
const LOWER_OF = new Map();   // ◎ id → ○ id
for (const s of Object.values(SKILLS)) {
  const lo = s.kind === 'common' && /◎$/.test(s.name) && SKILLS[s.id + 1];
  if (!lo || lo.name !== s.name.slice(0, -1) + '○') continue;
  UPPER_OF.set(lo.id, s.id); LOWER_OF.set(s.id, lo.id);
  if (SKILL_CARDS.has(lo.id)) SKILL_CARDS.set(s.id, SKILL_CARDS.get(lo.id));
}
const srcId = sid => LOWER_OF.get(sid) || sid;
/** 부정적 스킬(×, 서투름, 버릇 등): 게임에서 보라색 아이콘을 쓰며 아이콘 번호가 4로 끝난다 */
const isNegative = s => /4\.webp$/.test(s.icon || '');

// ---------------------------------------------------------------- 상태
const saved = (() => { try { return JSON.parse(localStorage.getItem('spk-state') || '{}'); } catch { return {}; } })();
const emptyDeck = () => [null, null, null, null, null, null];
const PILL = { rare: '금', normal: '흰', unique: '고유' };
function rarityPill(s) { return s.kind === 'evo' ? '<span class="rarity-pill evo" title="육성마가 각성·초기 스킬을 진화시켜 얻는 스킬">진화</span>' : s.evo ? '<span class="rarity-pill evo" title="계승 원천 우마무스메가 부모일 때 진화">진화</span>' : s.kind === 'inherit' ? '<span class="rarity-pill inherit">계승</span>' : `<span class="rarity-pill ${s.rarity}">${PILL[s.rarity] || '흰'}</span>`; }
const CAT_LABEL = { acc: '가속', spd: '속도', pas: '패시브' };
const state = {
  deck: Array.isArray(saved.deck) && saved.deck.length === 6 ? saved.deck : emptyDeck(),
  deckB: Array.isArray(saved.deckB) && saved.deckB.length === 6 ? saved.deckB : emptyDeck(),  // ③ 인자작 편성
  courseId: saved.courseId || (COURSES.find(c => c.track === '도쿄' && c.surface === '잔디' && c.dist === 2400) || COURSES[0]).id,
  style: saved.style || 2,
  server: ['kr', 'jp'].includes(saved.server) ? saved.server : 'kr',   // 한섭 / 일섭
  cart: Array.isArray(saved.cart) ? saved.cart : [],
  tab: 'home',   // 접속하면 항상 메인 화면부터. 마지막으로 쓴 탭은 lastTab에 둔다('이어서 하기')
  lastTab: ['deck', 'race', 'compare', 'bp'].includes(saved.tab) ? saved.tab : 'deck',
  cat: 'acc',
  shown: PAGE,
  preview: null,   // 랭킹에서 마우스를 올린 스킬
  selected: { A: null, B: null },   // 상세를 펼친 슬롯
  pickDeck: 'A',
  pickSlot: null,
  pickShown: PICK_PAGE,
};
state.deck = state.deck.map(d => (d && CARD_BY_ID.has(d.id) ? d : null));
state.deckB = state.deckB.map(d => (d && CARD_BY_ID.has(d.id) ? d : null));
// ---- 서버: 한섭은 일섭과 같은 순서로 약 1년 4개월 늦게 출시된다고 보고 '일섭 출시일 + 476일'로 계산한다
// (예: 스테이 골드 일섭 2025-08-24 → 한섭 2026-12-13)
const KR_LAG_DAYS = 476;
function krDate(rel) {
  if (!rel) return null;
  const d = new Date(rel + 'T00:00:00'); if (isNaN(d)) return null;
  d.setDate(d.getDate() + KR_LAG_DAYS); return d;
}
function isKr(rel) { const d = krDate(rel); return !!d && d <= new Date(); }
const fmtDate = d => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
// 출시임박: 한섭 출시까지 30일 이하 남은 것. 한섭 기준에서도 미리 골라 세팅해 볼 수 있게 함께 보여 준다
const KR_SOON_DAYS = 30;
function krDaysLeft(rel) { const d = krDate(rel); return d ? Math.ceil((d - new Date()) / 86400000) : null; }
function isKrSoon(rel) { const n = krDaysLeft(rel); return n !== null && n > 0 && n <= KR_SOON_DAYS; }
const srvBadge = x => (isKr(x.release) ? 'KR' : isKrSoon(x.release) ? `출시임박 D-${krDaysLeft(x.release)}` : 'JP');
const srvTag = x => `<span class="srv${isKrSoon(x.release) ? ' soon' : ''}">${srvBadge(x)}</span>`;
function srvText(x) {
  const d = krDate(x.release);
  if (isKr(x.release)) return `한섭 ${fmtDate(d)} 출시(추정)`;
  if (isKrSoon(x.release)) return `<span class="soon-txt">출시임박</span> · 한섭 ${fmtDate(d)} 출시 예정(추정, D-${krDaysLeft(x.release)})`;
  return `일섭 전용 · 한섭 ${d ? fmtDate(d) + ' 예정(추정)' : '미정'}`;
}
const krOk = rel => isKr(rel) || isKrSoon(rel);
const umaServerOk = u => state.server === 'jp' || krOk(u.release);
function save() {
  localStorage.setItem('spk-state', JSON.stringify({
    deck: state.deck, deckB: state.deckB, courseId: state.courseId, style: state.style, server: state.server, cart: state.cart, tab: state.lastTab,
    bp: state.bp,
  }));
}
// ---------------------------------------------------------------- ④ 청사진 상태: 육성마 c, 부모 p1·p2, 조부모 g11·g12(부모 1) g21·g22(부모 2)
const UMA_BY_ID = new Map((window.UMAS || []).map(u => [u.id, u]));
const BP_KEYS = ['c', 'p1', 'p2', 'g11', 'g12', 'g21', 'g22'];
// 적인자(적성 인자): 적성 하나 + 1~3성. 부모·조부모 상세 화면에서 적성을 눌러 지정
const RED_NAME = { turf: '잔디', dirt: '더트', sprint: '단거리', mile: '마일', medium: '중거리', long: '장거리',
  escape: '도주', lead: '선행', between: '선입', chase: '추입' };
const redText = r => `${RED_NAME[r.apt]} ${'★'.repeat(r.star)}`;
// 청인자(능력치 인자): 스피드·스태미나·파워·근성·지능 중 하나 + 1~3성
const WHT_NAME = { speed: '스피드', stamina: '스태미나', power: '파워', guts: '근성', wit: '지능' };
const whtText = w => `${WHT_NAME[w.stat]} ${'★'.repeat(w.star)}`;
const starHtml = n => `<span class="stars">${'★'.repeat(n)}<i>${'★'.repeat(3 - n)}</i></span>`;
// 스킬이 아닌 흰 인자: 히든 인자·유전자·각성(kind 'hid'), G1 레이스 인자(kind 'race'), 시나리오 인자(kind 'scen').
// 마신 계산·계승 스킬 목록에는 쓰지 않고, 완성 된 인자 창의 검색이나 스크린샷 인식으로만 넣는다.
// 출처: 디시 우마무스메 갤 「히든인자 총정리」(2026.11) · GameTora 「G1 레이스와 G1 레이스의 인자 목록」(한섭, 2026.12.04) · 나무위키 계승 문서
const EXT_FAC = (() => {
  const out = [];
  // alias: 인자 이름과 다른 레이스 정식 이름 등(검색·인식에 함께 쓴다)
  const add = (kind, grp, list) => { for (const [name, desc, alias] of list) out.push({ key: kind + ':' + name, kind, grp, name, desc, alias: alias || '' }); };
  add('hid', '유전자', ['잔디', '더트', '단거리', '마일', '중거리', '장거리', '도주', '선행', '선입', '추입'].map(a =>
    [`${a} 유전자`, `${a} 적성 랭크 상승 · 부모·조부모 적인자 별 6개 이상부터 확률 획득(12개 이상 확정)`]));
  add('hid', '각성', [['시계(우) 방향 각성', '시계(우) 방향○ 획득 · 시계 방향 레이스 6승 이상'], ['반시계(좌) 방향 각성', '반시계(좌) 방향○ 획득 · 반시계 방향 레이스 6승 이상'],
    ...['봄', '여름', '가을', '겨울'].map(t => [`${t} 각성`, `${t} 우마무스메○ 획득 · ${t} 레이스 6승 이상`]),
    ...['스피드', '스태미나', '파워', '근성', '지능'].map(t => [`${t} 각성`, `${t} 상승 · ${t} 훈련 12회 이상 성공`])]);
  add('hid', '히든 인자', [
    ['연전연승', '2회 이상 연속 출주한 뒤 승리'], ['동쪽의 영웅', '동일본(도쿄·나카야마) G1 7승 이상'], ['서쪽의 영웅', '서일본(교토·한신) G1 7승 이상'],
    ['여행자', '서로 다른 경기장 7곳 이상에서 출주'], ['모든 거리 제패', '단거리·마일·중거리·장거리 G1 각 1승 이상'],
    ['퍼펙트 크라운', '사츠키상·일본 더비·국화상과 각 트라이얼 레이스 우승'], ['퍼펙트 티아라', '벚꽃상·오크스·추화상과 각 트라이얼 레이스 우승'],
    ['신문 배달원', '교토·고베·츄니치·도쿄 신문배 모두 우승'], ['새해 목표는', '나카야마 금배 또는 교토 금배 우승'],
    ['SSS', '서머 스프린트 시리즈 대상 레이스 3승 이상'], ['SMS', '서머 마일 시리즈 대상 레이스 3승 이상'], ['S2000', '서머 2000 시리즈 대상 레이스 3승 이상'],
    ['별님에게 소원을', '별자리 이름이 들어간 대상 레이스 3승 이상'], ['주얼리', '보석 이름이 들어간 대상 레이스 3승 이상'],
    ['아가씨', '단아한 발걸음 + 품행방정 습득'], ['태양계', '이름에 ○가 들어간 스킬을 정확히 8개 습득'], ['노 브레이크', '내리막 관련 스킬 3개 이상 습득'],
    ['쌩쌩', "이름에 '風'이 들어간 스킬 2개 이상 습득"], ['반짝반짝', "이름에 '光'·'電'이 들어간 스킬 2개 이상 습득"], ['이판사판', '무모함 + 앞뒤 가리지 않고 습득'],
    ['산 아가씨', '오르막 관련 스킬 3개 이상 습득'], ['전천후', '맑은 날○·흐린 날○·비 오는 날○·눈 오는 날○ 모두 습득'],
    ['능숙한 플래너', "이름에 'プラン'이 들어간 스킬 3개 이상 습득"], ['책략가', "이름에 '策'이 들어간 스킬 2개 이상 습득"],
    ['우마무스메여, 큰 뜻을 품어라', "이름에 '志'가 들어간 스킬 3개 이상 습득"], ['뛰어난 폐활량', "이름에 '呼吸'·'息'이 들어간 스킬 3개 이상 습득"],
    ['동분서주', '경기장 패시브 스킬 3개 이상을 ◎로 습득'], ['뜻을 잇는 자', '계승 고유 스킬 3개 이상 습득'], ['무기력', '디버프 패시브 스킬을 가진 채 육성 완료'],
    ['건투', '조건 미정(근소한 차이로 여러 번 승리로 추정)'], ['실전 단련형', '조건 미정(연속 출주 관련으로 추정)'], ['이도류', '잔디·더트 적성 모두 A 이상'],
    ['포기하지 않는 마음', '조건 미정(실패·패배 뒤 승리 관련으로 추정)'], ['신뢰의 증표', '일반 외출 6회 이상'], ['자유자재', '도주·선행·선입·추입 적성 모두 A 이상'],
    ['SMILE', '단거리·마일·중거리·장거리 적성 모두 A 이상'], ['재충전', '온천 여행 이벤트 발생'], ['밸런스 중시', '5가지 훈련을 각각 1번 이상 성공'],
    ['반골 정신', '적성 D 이하 종목의 레이스에서 승리'], ['잭팟', '능력치 3개 이상을 정확히 777로'],
  ].map(([n, d]) => [n, `기초 능력치 상승 · ${d}`]));
  // G1 레이스 인자: [인자 이름, 주는 것(스탯 2개, 또는 스킬 힌트 + 스탯)]
  add('race', 'G1 레이스 인자', [
    ['아사히배 FS', '스피드·근성'], ['한신 JF', '스피드·파워'], ['호프풀 S', '스피드·스태미나'], ['전 일본 주니어 우준', '야간○ 힌트·파워'],
    ['벚꽃상', '한신 경기장○ 힌트·근성'], ['사츠키상', '나카야마 경기장○ 힌트·파워'], ['NHK 마일컵', '스피드·파워'], ['오크스', '도쿄 경기장○ 힌트·스태미나'],
    ['일본 더비', '도쿄 경기장○ 힌트·근성'], ['야스다 기념', '도쿄 경기장○ 힌트·스피드'], ['타카라즈카 기념', '여름 우마무스메○ 힌트·근성'],
    ['JD 더비', '오이 경기장○ 힌트·파워', '재팬 더트 더비'], ['스프린터스 S', '근간거리○ 힌트·스피드'], ['마일 CS 남부배', '모리오카 경기장○ 힌트·지능'],
    ['국화상', '교토 경기장○ 힌트·스태미나'], ['추화상', '교토 경기장○ 힌트·지능'], ['텐노상 (가을)', '가을 우마무스메○ 힌트·스피드'],
    ['JBC 클래식', '스태미나·근성'], ['JBCL 클래식', '스피드·근성', 'JBC 레이디스 클래식'], ['JBC 스프린트', '파워·근성'], ['엘리자베스 여왕배', '비근간거리○ 힌트·스태미나'],
    ['재팬컵', '도쿄 경기장○ 힌트·스태미나'], ['마일 CS', '근간거리○ 힌트·스피드'], ['챔피언스컵', '츄쿄 경기장○ 힌트·파워'], ['아리마 기념', '나카야마 경기장○ 힌트·근성'],
    ['도쿄 대상전', '오이 경기장○ 힌트·파워'], ['가와사키 기념', '가와사키 경기장○ 힌트·지능'], ['페브러리 S', '겨울 우마무스메○ 힌트·파워'],
    ['오사카배', '근간거리○ 힌트·근성'], ['타카마츠노미야 기념', '츄쿄 경기장○ 힌트·스피드'], ['텐노상 (봄)', '봄 우마무스메○ 힌트·스태미나'],
    ['카시와 기념', '후나바시 경기장○ 힌트·스피드'], ['빅토리아 마일', '스피드·파워'], ['제왕상', '오이 경기장○ 힌트·파워'],
  ].map(([n, d, a]) => [n, `${d} 상승${a ? ` (${a})` : ''}`, a]));
  add('scen', '시나리오 인자', [
    ['URA 시나리오', '스피드·스태미나'], ['아오하루배 시나리오', '파워·지능'], ['클라이맥스 시나리오', '스태미나·근성'], ['그랜드 라이브 시나리오', '스피드·근성'],
    ['그랜드 마스터즈 시나리오', '스피드·파워'], ["L'Arc 시나리오", '스태미나·파워'],
    ['U.A.F. 시나리오・스피어', '스피드·스킬 Pt'], ['U.A.F. 시나리오・파이트', '파워·스킬 Pt'], ['U.A.F. 시나리오・프리', '근성·스킬 Pt'],
    ...[['당근', '스피드'], ['마늘', '스태미나'], ['감자', '파워'], ['고추', '근성'], ['딸기', '지능']].map(([t, v]) => [`풍식제 시나리오・${t}`, `${v}·스킬 Pt`]),
    ...[['SPD', '스피드'], ['STM', '스태미나'], ['POW', '파워'], ['GUTS', '근성'], ['WIT', '지능']].map(([t, v]) => [`메카 우마무스메 시나리오・${t}`, `${v}·스킬 Pt`]),
    ['Legends 시나리오', '파워·근성'], ['무인도 시나리오', '스태미나·지능'],
    // 아래는 한섭 미출시(일섭 기준 이름) — 효과 미확인
    ['온천향 시나리오', ''], ['Dreams 시나리오', ''], ['트레센켄 시나리오', ''],
  ].map(([n, d]) => [n, d ? `육성 시나리오 인자 · ${d} 상승` : '육성 시나리오 인자 · 한섭 미출시']));
  return out;
})();
const EXT_BY_KEY = new Map(EXT_FAC.map(x => [x.key, x]));
const extOk = a => (Array.isArray(a) ? a : []).filter(x => EXT_BY_KEY.has(x));
let bpWhtPick = false;   // 상세 화면의 청인자 고르기 창이 열려 있는지
let bpGrnPick = false;   // 상세 화면의 녹인자(고유 스킬 인자) 별 고르기가 열려 있는지
// 녹인자 = 그 우마무스메 고유 스킬의 인자(1~3성). 노드에는 별 수만 두고 스킬은 그 자리 우마무스메의 고유 스킬
const grnSkill = key => { const u = UMA_BY_ID.get(state.bp[key].uma); return u && u.uniq && SKILLS[u.uniq] ? SKILLS[u.uniq] : null; };
const BP_SLOTS = ['p1', 'p2', 'g11', 'g12', 'g21', 'g22'];   // 계승 원천을 놓을 수 있는 자리
/** 계승 스킬 id → 그 계승 스킬을 주는 우마무스메(의상)들 */
const INH_SOURCES = new Map();
for (const u of window.UMAS || []) if (u.inh) { if (!INH_SOURCES.has(u.inh)) INH_SOURCES.set(u.inh, []); INH_SOURCES.get(u.inh).push(u); }
const BP_NAME = { c: '육성마', p1: '부모 1', p2: '부모 2', g11: '조부모 1-1', g12: '조부모 1-2', g21: '조부모 2-1', g22: '조부모 2-2' };
state.bp = Object.fromEntries(BP_KEYS.map(k => {
  const n = (saved.bp || {})[k] || {};
  const deck = Array.isArray(n.deck) && n.deck.length === 6 ? n.deck : emptyDeck();
  const ok = a => (Array.isArray(a) ? a : []).filter(x => SKILLS[x]);
  // inh = 계승으로 받아올 스킬(직접 추가분), fac = 완성 된 인자(부모·조부모).
  // 예전 저장본은 부모·조부모의 inh가 곧 '보유 인자'였으므로 fac로 옮긴다
  const old = k !== 'c' && !Array.isArray(n.fac);
  return [k, { uma: UMA_BY_ID.has(n.uma) ? n.uma : null, deck: deck.map(d => (d && CARD_BY_ID.has(d.id) ? d : null)),
    inh: old ? [] : ok(n.inh), fac: old ? ok(n.inh) : ok(n.fac),
    red: n.red && RED_NAME[n.red.apt] && [1, 2, 3].includes(n.red.star) ? { apt: n.red.apt, star: n.red.star } : null,
    wht: n.wht && WHT_NAME[n.wht.stat] && [1, 2, 3].includes(n.wht.star) ? { stat: n.wht.stat, star: n.wht.star } : null,
    grn: n.grn && [1, 2, 3].includes(n.grn.star) ? { star: n.grn.star } : null, ext: extOk(n.ext) }];
}));
state.bpOpen = null;     // 펼친 원(노드 키)
state.bpCart = false;    // 장바구니 펼침

/** k = 'A'(① 편성) | 'B'(③ 인자작 편성) | 'bp:노드'(④ 청사진의 각 우마무스메 편성) */
const getDeck = k => (k === 'B' ? state.deckB : String(k).startsWith('bp:') ? state.bp[k.slice(3)].deck : state.deck);
const DECK_LABEL = { A: '1번 편성', B: '인자작 편성' };
const deckLabel = k => DECK_LABEL[k] || (String(k).startsWith('bp:') ? `청사진 ${BP_NAME[k.slice(3)]} 편성` : k);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmt = v => (Math.round(v * 100) / 100).toFixed(2);

// ---------------------------------------------------------------- 카드 계산
const LB_LEVEL = { SSR: [30, 35, 40, 45, 50], SR: [25, 30, 35, 40, 45], R: [20, 25, 30, 35, 40] };
function cardLevel(card, lb) { return (LB_LEVEL[card.rarity] || LB_LEVEL.SSR)[lb] || card.maxLv; }
function effAt(table, lv) {
  // table: {lv1: v, lv25: v, ...}. 표에 없는 레벨은 앞뒤 값으로 선형 보간
  const pts = Object.entries(table).map(([k, v]) => [parseInt(k.slice(2), 10), v]).sort((a, b) => a[0] - b[0]);
  if (!pts.length) return 0;
  let prev = pts[0];
  for (const p of pts) {
    if (p[0] === lv) return p[1];
    if (p[0] > lv) {
      if (prev[0] >= lv) return p[1];
      return Math.floor(prev[1] + (p[1] - prev[1]) * (lv - prev[0]) / (p[0] - prev[0]));
    }
    prev = p;
  }
  return prev[1];
}
function cardEffects(card, lb) {
  const lv = cardLevel(card, lb);
  const out = {};
  for (const [k, t] of Object.entries(card.eff || {})) out[k] = effAt(t, lv);
  return out;
}
function deckCards(k = 'A') { return getDeck(k).map(d => d && { ...d, card: CARD_BY_ID.get(d.id) }).filter(Boolean); }

/** 편성에서 얻을 수 있는 스킬: skillId -> [{card, event}] */
function deckSkillMap(k = 'A') {
  const m = new Map();
  for (const d of deckCards(k)) {
    for (const s of d.card.hint) pushMap(m, s, { card: d.card, event: false });
    for (const s of d.card.event) pushMap(m, s, { card: d.card, event: true });
  }
  return m;
}

// ---------------------------------------------------------------- 코스·마신
const courseById = new Map(COURSES.map(c => [c.id, c]));
function currentGains() {
  const rows = GAINS[state.courseId] || [];
  const m = new Map();
  for (const r of rows) {
    const g = r[state.style];
    if (g !== null && g !== undefined) m.set(r[0], g);
  }
  return m;
}

// ---------------------------------------------------------------- 상단 컨트롤
function fillSelect(sel, values, cur, label = v => v) {
  sel.innerHTML = values.map(v => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label(v))}</option>`).join('');
}
function uniq(a) { return [...new Set(a)]; }
function renderCourseControls() {
  const cur = courseById.get(state.courseId);
  const tracks = uniq(COURSES.map(c => c.track));
  fillSelect($('selTrack'), tracks, cur.track);
  const surfaces = uniq(COURSES.filter(c => c.track === cur.track).map(c => c.surface));
  fillSelect($('selSurface'), surfaces, cur.surface);
  const dists = COURSES.filter(c => c.track === cur.track && c.surface === cur.surface);
  fillSelect($('selDist'), dists.map(c => c.id), cur.id, id => { const c = courseById.get(Number(id)); return `${c.dist}m${laneTxt(c)} (${c.dtypeName})`; });
  document.querySelectorAll('#segStyle button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === state.style));
  document.querySelectorAll('#segServer button').forEach(b => b.classList.toggle('on', b.dataset.v === state.server));
  renderPvp();
}
function pickCourse(track, surface, dist) {
  let list = COURSES.filter(c => c.track === track);
  const bySurf = list.filter(c => c.surface === surface);
  if (bySurf.length) list = bySurf;
  const cur = courseById.get(state.courseId);
  const target = dist ?? cur.dist;
  list.sort((a, b) => Math.abs(a.dist - target) - Math.abs(b.dist - target));
  state.courseId = list[0].id;
}
$('selTrack').addEventListener('change', e => { pickCourse(e.target.value, courseById.get(state.courseId).surface); onCourseChange(); });
$('selSurface').addEventListener('change', e => { pickCourse(courseById.get(state.courseId).track, e.target.value); onCourseChange(); });
$('selDist').addEventListener('change', e => { state.courseId = Number(e.target.value); onCourseChange(); });
$('segStyle').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.style = Number(b.dataset.v); onCourseChange();
});
$('segServer').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.v === state.server) return;
  state.server = b.dataset.v; SKILL_OK.clear(); state.shown = PAGE;
  renderCourseControls(); onDeckChange();
  if (!$('pickerModal').hidden) { state.pickShown = PICK_PAGE; renderPicker(); }
  if (!$('umaModal').hidden) renderUmaPicker();
  toast(state.server === 'kr' ? '한섭 기준으로 카드·우마무스메·스킬을 보여 줍니다' : '일섭 기준(전체)으로 보여 줍니다');
});
// ---- 임박한 이벤트(챔피언스 미팅·리그 오브 히어로스·기능 시험·인자 연구): 고른 서버의 진행 중·예정 일정. 누르면 코스 조건에 적용(기능 시험·인자 연구는 코스 없음)
// 처음에는 창 높이에 맞춰 2~4개만 보이고(sidebar.css) '더 보기'로 펼친다
const PVP_KIND = { cm: '챔미', loh: 'LoH', exam: '기능시험', factor: '인자연구' }, PVP_FULL = { cm: '챔피언스 미팅', loh: '리그 오브 히어로스' };
const PVP_SHOW = 10;
let pvpAll = false;
function pvpUpcoming() {
  const n = new Date(), today = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const day = s => new Date(s + 'T00:00:00');
  return (window.PVP || []).map(e => ({ e, t: e[state.server] })).filter(x => x.t && day(x.t.end) >= today)
    .sort((a, b) => a.t.start.localeCompare(b.t.start)).slice(0, PVP_SHOW)
    .map(x => ({ ...x, left: Math.round((day(x.t.start) - today) / 86400000) }));
}
function pvpDate(t) {
  const [y, m, d] = t.start.split('-').map(Number), [y2, m2, d2] = t.end.split('-').map(Number);
  const yy = y !== new Date().getFullYear() ? `${y}.` : '';
  return t.rough ? `${y}년 ${t.rough}` : `${yy}${m}.${d} ~ ${y2 !== y ? y2 + '.' : ''}${m2}.${d2}`;
}
const pvpHead = (e, name, left) => `<span class="r1"><i>${PVP_KIND[e.kind]}</i><b>${esc(name)}</b><em${left <= 0 ? ' class="now"' : ''}>${left <= 0 ? '진행 중' : 'D-' + left}</em></span>`;
function renderPvp() {
  const list = pvpUpcoming();
  $('pvpPanel').hidden = !list.length;
  $('pvpPanel').classList.toggle('all', pvpAll);
  $('pvpPanel').innerHTML = `<h2>임박한 이벤트<button type="button" class="pvp-more" aria-expanded="${pvpAll}">${pvpAll ? '접기' : '더 보기'}</button></h2>` + list.map(({ e, t, left }) => {
    if (e.kind === 'exam' || e.kind === 'factor')       // 정해진 코스가 없어 이름과 날짜만
      return `<div class="pvp-ev k-${e.kind}">${pvpHead(e, '', left)}
      <span class="r2">${e.kind === 'exam' ? esc(e.name) + ' 시나리오' : '타키온의 인자연구 ' + esc(e.name)}</span>
      <span class="r3">${pvpDate(t)}${t.est ? ' <u>예상</u>' : ''}</span></div>`;
    const c = courseById.get(e.course), on = !!c && c.id === state.courseId;
    const place = e.track ? `${e.track} ${e.surface} ${e.dist}m${e.lane ? ' ' + e.lane : ''}` : `${e.tbd} (경기장 미공개)`;
    const info = [e.dtypeName, ...(e.cond || [])].filter(Boolean).join(' · ');
    const tip = `${PVP_FULL[e.kind]} ${e.name}\n${pvpDate(t)}${t.est ? ' (예상)' : ''}\n${place}${info ? '\n' + info : ''}${e.noDebuff ? '\n디버프 스킬 발동 무효(진화·고유 제외)' : ''}\n${c ? '누르면 코스 조건에 적용' : '이 코스는 아직 마신 데이터가 없어 적용할 수 없습니다'}`;
    return `<button type="button" class="pvp-ev k-${e.kind}${on ? ' on' : ''}"${c ? ` data-course="${c.id}"` : ' disabled'} aria-pressed="${on}" title="${esc(tip)}">
      ${pvpHead(e, e.name, left)}
      <span class="r2">${esc(place)}</span>
      <span class="r3">${pvpDate(t)}${t.est ? ' <u>예상</u>' : ''}</span>
      ${info ? `<span class="r3">${esc(info)}${e.noDebuff ? ' · <s>디버프</s>' : ''}</span>` : ''}
    </button>`;
  }).join('');
}
$('pvpPanel').addEventListener('click', e => {
  if (e.target.closest('.pvp-more')) { pvpAll = !pvpAll; renderPvp(); $('pvpPanel').querySelector('.pvp-more').focus({ preventScroll: true }); return; }
  const b = e.target.closest('[data-course]'); if (!b) return;
  const c = courseById.get(Number(b.dataset.course));
  if (c.id !== state.courseId) { state.courseId = c.id; onCourseChange(); $('pvpPanel').querySelector(`[data-course="${c.id}"]`)?.focus({ preventScroll: true }); }
  toast(`코스 조건: ${c.track} ${c.surface} ${c.dist}m${laneTxt(c)} (${c.dtypeName})`);
});
function onCourseChange() {
  state.shown = PAGE; state.preview = null; save();
  renderCourseControls(); renderCourse(); renderRanking(); renderDeckSkills(); renderCardDetail('A'); renderCardDetail('B');
  renderCart(); renderCompare(); renderBp();
}

// ---------------------------------------------------------------- 탭
const TAB_EL = { home: ['tabHome', null], deck: ['tabDeck', 'cartSlotDeck'], race: ['tabRace', 'cartSlotRace'], compare: ['tabCompare', 'cartSlotCompare'], bp: ['tabBp', 'cartSlotBp'] };
const TAB_TITLE = { deck: '① 서포트 카드 편성', race: '② 마신표', compare: '③ 인자작 편성', bp: '④ 청사진' };
function setTab(tab) {
  state.tab = tab;
  if (tab !== 'home') state.lastTab = tab;
  save();
  for (const [t, [el]] of Object.entries(TAB_EL)) $(el).hidden = t !== tab;
  document.body.classList.toggle('at-home', tab === 'home');     // 메인 화면에서는 상단 바를 숨긴다
  document.querySelectorAll('#mainTabs button').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
  if (tab === 'home') { renderHome(); window.scrollTo(0, 0); return; }
  $(TAB_EL[tab][1]).appendChild($('cartPanel'));
  if (tab === 'race') renderCourse();
  if (tab === 'compare') renderCompare();
  if (tab === 'bp') {
    renderBp();
    // 휴대폰: 청사진 판이 화면보다 넓으므로 가운데(육성마)가 보이게 가로 스크롤을 맞춘다
    const m = $('tabBp');
    if (matchMedia('(max-width: 760px)').matches) setTimeout(() => { m.scrollLeft = (m.scrollWidth - m.clientWidth) / 2; }, 80);
  }
  if (matchMedia('(max-width: 760px)').matches) window.scrollTo(0, 0);
}
$('mainTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.v); });
$('brandHome').addEventListener('click', () => setTab('home'));

// ---------------------------------------------------------------- 메인 화면
// ---- 왼쪽 메뉴 숨기기/고정 (폭 761px 이상). 숨기면 화면 왼쪽 끝에 마우스를 대거나 손잡이를 누를 때만 밀려 나온다
const SIDE_KEY = 'spk-side', sideWide = matchMedia('(min-width: 761px)');
const sideBar = document.querySelector('.topbar');
let sideTimer = 0;
const sideHidden = () => sideWide.matches && document.body.classList.contains('side-hidden');
function sidePeek(on) {
  clearTimeout(sideTimer); sideTimer = 0;
  document.body.classList.toggle('side-peek', on && sideHidden());
  // 숨은 메뉴 안에 키보드 초점이 남지 않게
  if (!on && sideHidden() && sideBar.contains(document.activeElement)) document.activeElement.blur();
}
function sideLeave(ms) { if (!sideTimer) sideTimer = setTimeout(() => sidePeek(false), ms); }
function setSideHidden(hide) {
  document.body.classList.toggle('side-hidden', hide);
  localStorage.setItem(SIDE_KEY, hide ? 'hidden' : 'pinned');
  sidePeek(false); sideLabel();
}
function sideLabel() {
  const t = document.body.classList.contains('side-hidden') ? '메뉴 고정하기' : '메뉴 숨기기 — 왼쪽 끝에 마우스를 대면 다시 나옵니다';
  $('sideBtn').title = t; $('sideBtn').setAttribute('aria-label', t);
}
document.body.classList.toggle('side-hidden', localStorage.getItem(SIDE_KEY) === 'hidden');
sideLabel();
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('side-ready')));   // 첫 화면에서는 움직이지 않게
$('sideBtn').addEventListener('click', () => setSideHidden(!document.body.classList.contains('side-hidden')));
$('sideHandle').addEventListener('click', () => sidePeek(true));
$('brandHome').addEventListener('click', () => sidePeek(false));
document.addEventListener('mousemove', e => {
  if (!sideHidden() || tour.i >= 0) return;
  if (!document.body.classList.contains('side-peek')) {
    if (e.clientX <= 8 && !e.buttons && !e.target.closest('.modal')) sidePeek(true);   // 끌어 옮기는 중이나 창이 떠 있을 때는 제외
  } else if (sideBar.contains(e.target) || e.clientX <= 8) { clearTimeout(sideTimer); sideTimer = 0; }
  else sideLeave(300);
});
// 마우스가 빠르게 움직여 창 왼쪽 밖으로 나가 버린 경우
document.documentElement.addEventListener('mouseleave', e => {
  if (!sideHidden() || tour.i >= 0 || e.buttons) return;
  if (e.clientX <= 0 && !document.querySelector('.modal:not([hidden])')) sidePeek(true);
  sideLeave(1200);
});
document.addEventListener('pointerdown', e => {
  if (tour.i < 0 && document.body.classList.contains('side-peek') && !sideBar.contains(e.target) && !e.target.closest('#sideHandle')) sidePeek(false);
});
sideBar.addEventListener('focusin', () => { if (sideHidden()) sidePeek(true); });
sideBar.addEventListener('focusout', e => { if (sideHidden() && tour.i < 0 && e.relatedTarget && !sideBar.contains(e.relatedTarget)) sidePeek(false); });
sideBar.addEventListener('transitionend', e => { if (e.target === sideBar) tourPlace(); });

let homeArtDone = false;
function renderHome() {
  $('homeContinue').innerHTML = `이어서 하기 <b>${TAB_TITLE[state.lastTab]}</b> →`;
  document.querySelectorAll('#segServerHome button').forEach(b => b.classList.toggle('on', b.dataset.v === state.server));
  const cards = (window.CARDS || []).filter(serverOk).length, umas = (window.UMAS || []).filter(umaServerOk).length;
  const nSk = Object.values(SKILLS).filter(s => s.kind !== 'card').length;
  $('homeStats').innerHTML = [[cards, '서포트 카드'], [umas, '육성 우마무스메'], [nSk, '스킬'], [(window.COURSES || []).length, '코스']]
    .map(([n, t]) => `<div><b>${n.toLocaleString()}</b><span>${t}</span></div>`).join('');
  if (!homeArtDone) {   // 출시된 우마무스메 중 무작위로 몇 명을 배경에
    const pool = (window.UMAS || []).filter(u => u.img && umaServerOk(u));
    const pick = [];
    while (pick.length < 2 && pool.length) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    $('homeArt').innerHTML = pick.map((u, i) => `<img src="${IMG_ROOT}${u.img}" alt="">`).join('');
    homeArtDone = true;
  }
}
$('homeContinue').addEventListener('click', () => setTab(state.lastTab));
document.querySelector('.home-grid').addEventListener('click', e => { const c = e.target.closest('[data-go]'); if (c) setTab(c.dataset.go); });
// ---------------------------------------------------------------- 튜토리얼 (스포트라이트 투어)
// 각 단계: 어느 탭에서, 어떤 요소를 짚고, 무슨 말을 할지. sel 이 없으면 화면 가운데 안내창만.
const TOUR = [
  { tab: 'home', title: '트레센 공방에 오신 걸 환영해요 👋',
    body: '서포트 카드 편성부터 스킬 마신 계산, 인자 계승 청사진까지 한곳에서 해결하는 도우미예요.<br>1분이면 주요 기능을 모두 둘러볼 수 있어요. <b>→ / Enter</b> 로 넘기고 <b>Esc</b> 로 언제든 닫을 수 있어요.' },
  { tab: 'home', sel: '.home-grid', title: '네 가지 도구',
    body: '① 편성 → ② 마신표 → ③ 비교 편성 → ④ 청사진 순서로 쓰면 자연스러워요. 카드를 누르면 바로 그 화면으로 이동해요.' },
  { tab: 'home', sel: '#segServerHome', title: '기준 서버',
    body: '<b>한섭</b>은 일섭 출시일 + 1년 4개월로 계산한 출시분만, <b>일섭</b>은 전체 카드·우마무스메·스킬을 보여 줘요.' },
  { tab: 'deck', sel: '#mainTabs', title: '도구 메뉴',
    body: '메인 화면 밖에서는 이 메뉴로 도구를 오가요. 편성·장바구니 등 작업 내용은 자동 저장돼요.' },
  { tab: 'deck', sel: '.topbar .controls', title: '코스와 각질',
    body: '경기장·노면·거리·각질을 고르면 모든 탭의 스킬 이득(마신)이 이 조건으로 다시 계산돼요.' },
  { tab: 'deck', sel: '#slots', title: '서포트 카드 6장 편성',
    body: '빈 칸을 눌러 카드를 고르세요. 넣은 카드를 누르면 돌파 단계와 상세 정보를 바꿀 수 있어요.' },
  { tab: 'deck', sel: '#totals', title: '편성 합계',
    body: '편성한 카드의 트레이닝 효과·우정 보너스 등 수치 합계를 한눈에 보여 줘요.' },
  { tab: 'deck', sel: '#deckSkillPanel', title: '편성으로 얻는 스킬',
    body: '카드가 주는 힌트·이벤트 스킬을 마신 이득 순으로 정리해요. 스킬을 누르면 <b>장바구니</b>에 담겨요.' },
  { tab: 'deck', sel: '#cartPanel', title: '스킬 장바구니',
    body: '모든 탭에서 같이 쓰는 장바구니예요. 원하는 스킬을 모아 두면 합계 마신과 함께, 그 스킬을 주는 카드·계승 원천을 추천해 줘요.' },
  { tab: 'race', sel: '#coursePanel', title: '② 마신표 — 코스 정보',
    body: '고른 코스의 지도와 구간(코너·직선·오르막 등)을 보여 줘요. 스킬이 어디서 발동하는지 가늠할 때 써요.' },
  { tab: 'race', sel: '#rankTabs', title: '코스별 스킬 마신 순위',
    body: '아래 목록은 레이스 시뮬레이션으로 계산한 스킬별 기대 이득(마신)이에요. 종류·레어도·이름으로 거르고, 눌러서 장바구니에 담을 수 있어요.' },
  { tab: 'compare', sel: '#deckBPanel', title: '③ 인자작 편성 — 비교 편성',
    body: '두 번째 편성을 만들어 1번 편성과 견줘요. <b>1번 편성 복사</b> 후 몇 장만 바꿔 보는 식으로 쓰면 편해요.' },
  { tab: 'compare', sel: '#cmpPanel', title: '두 편성의 스킬 비교',
    body: '어느 편성에만 있는 스킬, 둘 다 있는 스킬을 마신과 함께 나란히 보여 줘요.' },
  { tab: 'bp', sel: '#bpStage', title: '④ 청사진 — 계승 가계도',
    body: '육성할 우마무스메와 부모·조부모 6명을 배치해요. 박스를 누르면 우마무스메·편성·인자(청·적·녹·흰)를 고르는 상세 창이 열려요.' },
  { tab: 'bp', sel: '#bpAff', title: '상성',
    body: '배치한 우마무스메끼리의 상성 점수와 등급(◎/○/△)을 실시간으로 계산해요.' },
  { tab: 'bp', sel: '#bpCartBtn', title: '장바구니와 🧩 자동 배치',
    body: '장바구니를 펼쳐 계승 원천 스킬을 담고 <b>🧩 자동 배치</b>를 누르면, 상성이 가장 높은 조합으로 부모·조부모를 채워 줘요.' },
  { tab: 'bp', sel: '#bpPresetBtn', title: '저장 · 이미지',
    body: '청사진을 이름 붙여 저장·불러오거나, 옆 버튼으로 화면을 PNG 이미지로 저장할 수 있어요.' },
  { tab: 'bp', sel: '#brandHome', title: '메인 화면으로',
    body: '왼쪽 위 <b>트레센 공방</b> 글자를 누르면 언제든 메인 화면으로 돌아와요. 튜토리얼도 메인 화면에서 다시 볼 수 있어요. 즐거운 육성 되세요! 🏇' },
];
const tour = { i: -1, back: null, el: null };
function tourStart() {
  tour.back = state.lastTab;     // 투어가 탭을 옮겨 다녀도 '이어서 하기'는 원래대로
  localStorage.setItem('tourSeen', '1'); $('tourNew').hidden = true;
  if (!tour.el) {
    const el = document.createElement('div');
    el.className = 'tour'; el.hidden = true;
    el.innerHTML = `<div class="tour-block"></div><div class="tour-hole"></div>
      <div class="tour-pop" role="dialog" aria-live="polite"><div class="tour-bar"><i></i></div><div class="tour-step"></div><h3></h3><p></p>
        <div class="tour-nav"><button class="ghost small" data-t="skip">건너뛰기</button>
          <button class="ghost small" data-t="prev">← 이전</button><button class="small" data-t="next">다음 →</button></div></div>`;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-t]');
      if (b) ({ skip: tourEnd, prev: () => tourGo(tour.i - 1), next: () => tourGo(tour.i + 1) })[b.dataset.t]();
    });
    document.body.appendChild(el); tour.el = el;
  }
  tour.el.hidden = false; document.body.classList.add('touring');
  tourGo(0);
}
function tourEnd() {
  if (!tour.el || tour.el.hidden) return;
  tour.el.hidden = true; tour.i = -1; document.body.classList.remove('touring');
  sidePeek(false);
  state.lastTab = tour.back;
  setTab('home');
}
function tourGo(i) {
  if (i < 0) return;
  if (i >= TOUR.length) return tourEnd();
  tour.i = i;
  const st = TOUR[i], pop = tour.el.querySelector('.tour-pop');
  if (state.tab !== st.tab) setTab(st.tab);
  pop.querySelector('.tour-step').textContent = `${i + 1} / ${TOUR.length}`;
  pop.querySelector('h3').textContent = st.title;
  pop.querySelector('p').innerHTML = st.body;
  pop.querySelector('.tour-bar i').style.width = ((i + 1) / TOUR.length * 100) + '%';
  pop.querySelector('[data-t="prev"]').disabled = i === 0;
  pop.querySelector('[data-t="next"]').textContent = i === TOUR.length - 1 ? '마치기 ✓' : '다음 →';
  const t = st.sel && document.querySelector(st.sel);
  sidePeek(!!(t && sideBar.contains(t)));     // 숨겨 둔 메뉴를 설명할 때는 꺼내서 보여 준다
  if (t && t.getBoundingClientRect().height > 0)    // 화면보다 큰 요소는 위쪽부터 보이게
    t.scrollIntoView({ block: t.offsetHeight > innerHeight * 0.7 ? 'start' : 'center', inline: 'nearest' });
  tourPlace();
  pop.querySelector('[data-t="next"]').focus({ preventScroll: true });
}
function tourPlace() {
  if (tour.i < 0) return;
  const st = TOUR[tour.i], hole = tour.el.querySelector('.tour-hole'), pop = tour.el.querySelector('.tour-pop');
  const t = st.sel && document.querySelector(st.sel);
  let r = t && t.getBoundingClientRect();
  if (r && sideWide.matches && sideBar.contains(t)) r = new DOMRect(r.left - sideBar.getBoundingClientRect().left, r.top, r.width, r.height);   // 밀려 나오는 중이어도 다 나온 자리 기준
  const vw = innerWidth, vh = innerHeight, pad = 6, gap = 12;
  if (!r || !r.width) {          // 짚을 요소가 없으면 화면 가운데
    hole.classList.add('none');
    pop.style.left = Math.max(8, (vw - pop.offsetWidth) / 2) + 'px';
    pop.style.top = Math.max(8, (vh - pop.offsetHeight) / 2) + 'px';
    return;
  }
  hole.classList.remove('none');
  const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad);
  const w = Math.min(vw - 4, r.right + pad) - x, h = Math.min(vh - 4, r.bottom + pad) - y;
  Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let top;
  if (y + h + gap + ph <= vh - 8) top = y + h + gap;          // 아래
  else if (y - gap - ph >= 8) top = y - gap - ph;             // 위
  else top = Math.max(8, vh - ph - 12);                       // 둘 다 안 되면 화면 아래쪽에 겹쳐서
  const left = Math.min(Math.max(8, x + w / 2 - pw / 2), vw - pw - 8);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}
window.addEventListener('resize', tourPlace);
window.addEventListener('scroll', tourPlace, { passive: true });
document.addEventListener('keydown', e => {
  if (tour.i < 0) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); tourEnd(); }
  else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); tourGo(tour.i + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); tourGo(tour.i - 1); }
}, true);
$('btnTour').addEventListener('click', tourStart);
$('tourNew').hidden = !!localStorage.getItem('tourSeen');

$('segServerHome').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.v === state.server) return;
  $('segServer').querySelector(`[data-v="${b.dataset.v}"]`).click();
  homeArtDone = false; renderHome();
});

// ---------------------------------------------------------------- ① 편성
const SLOTS_EL = { A: 'slots', B: 'slotsB' };
const DETAIL_EL = { A: 'cardDetail', B: 'cardDetailB' };
function renderSlots(k = 'A') {
  const other = getDeck(k === 'A' ? 'B' : 'A');
  $(SLOTS_EL[k]).innerHTML = getDeck(k).map((d, i) => {
    if (!d) return `<div class="slot empty" data-i="${i}"><div class="plus">＋</div><div class="sub">슬롯 ${i + 1}</div></div>`;
    const c = CARD_BY_ID.get(d.id);
    const lbOpts = [0, 1, 2, 3, 4].map(lb => `<option value="${lb}"${lb === d.lb ? ' selected' : ''}>${lb}돌 (Lv${cardLevel(c, lb)})</option>`).join('');
    // ③ 인자작 편성에서는 1번 편성에 없는 카드를 표시
    const isNew = k === 'B' && !other.some(o => o && o.id === d.id);
    return `<div class="slot filled${state.selected[k] === i ? ' selected' : ''}${isNew ? ' new-card' : ''}" data-i="${i}">
      ${isNew ? '<span class="new-badge">NEW</span>' : ''}
      <span class="type-badge t-${c.type}">${TYPE_NAME[c.type] || c.type} ${c.rarity}</span>
      <button class="x" data-act="remove" title="빼기">✕</button>
      ${c.img ? `<img src="${IMG_CARD}${c.img}" alt="" loading="lazy">` : ''}
      <div class="nm">${esc(c.name)}</div>
      <div class="sub" title="${esc(c.title)}">${esc(c.title)}</div>
      <select class="lb" data-act="lb">${lbOpts}</select>
    </div>`;
  }).join('');
}
for (const k of ['A', 'B']) {
  $(SLOTS_EL[k]).addEventListener('click', e => {
    const slot = e.target.closest('.slot'); if (!slot) return;
    const i = Number(slot.dataset.i);
    const deck = getDeck(k);
    if (e.target.dataset.act === 'remove') {
      deck[i] = null; if (state.selected[k] === i) state.selected[k] = null;
      onDeckChange(); return;
    }
    if (e.target.dataset.act === 'lb') return;
    if (!deck[i]) { openPicker(k, i); return; }
    state.selected[k] = state.selected[k] === i ? null : i;
    renderSlots(k); renderCardDetail(k);
  });
  $(SLOTS_EL[k]).addEventListener('change', e => {
    if (e.target.dataset.act !== 'lb') return;
    const i = Number(e.target.closest('.slot').dataset.i);
    getDeck(k)[i].lb = Number(e.target.value);
    save(); renderTotals(); renderCardDetail(k); renderCompare();
  });
  $(DETAIL_EL[k]).addEventListener('click', e => { const t = e.target.closest('[data-skill]'); if (t) toggleCart(Number(t.dataset.skill)); });
}
$('btnClearDeck').addEventListener('click', () => { state.deck = emptyDeck(); state.selected.A = null; onDeckChange(); });
$('btnClearDeckB').addEventListener('click', () => { state.deckB = emptyDeck(); state.selected.B = null; onDeckChange(); });
$('btnCopyDeck').addEventListener('click', async () => {
  if (state.deckB.some(Boolean) && !await askConfirm({ title: '비교 편성을 덮어쓸까요?',
    message: '③ 인자작 편성의 카드가 ① 1번 편성의 카드로 바뀝니다.', ok: '덮어쓰기' })) return;
  state.deckB = state.deck.map(d => (d ? { ...d } : null)); state.selected.B = null; onDeckChange();
});
$('btnSwapDeck').addEventListener('click', () => {
  [state.deck, state.deckB] = [state.deckB, state.deck]; state.selected = { A: null, B: null }; onDeckChange();
});

function renderCardDetail(k = 'A') {
  const box = $(DETAIL_EL[k]);
  const d = state.selected[k] !== null ? getDeck(k)[state.selected[k]] : null;
  if (!d) { box.innerHTML = ''; return; }
  const c = CARD_BY_ID.get(d.id);
  const eff = cardEffects(c, d.lb);
  const effHtml = EFFECT.filter(([k]) => k in eff).map(([k, n, u]) => `<div><span>${n}</span><b>${eff[k]}${u}</b></div>`).join('') ||
    '<div class="muted">수치 효과 없음</div>';
  const gains = currentGains();
  const chips = [...c.hint.map(s => [s, false]), ...c.event.map(s => [s, true])].map(([s, ev]) => skillChip(s, ev, gains)).join('');
  box.innerHTML = `<div class="cd-head"><span class="cd-title">${esc(c.name)} <span class="muted">${esc(c.title)}</span></span>
    <span class="muted">${TYPE_NAME[c.type]} ${c.rarity} · Lv${cardLevel(c, d.lb)} · ${srvText(c)}</span></div>
    <div class="eff-grid">${effHtml}</div>
    <div class="muted" style="margin-bottom:4px">보유 스킬 (클릭하면 장바구니)</div>
    <div class="chip-skills">${chips}</div>`;
}
function skillChip(sid, event, gains) {
  const s = SKILLS[sid]; if (!s) return '';
  const g = gains.get(sid);
  const cls = ['chip', s.rarity, state.cart.includes(sid) ? 'in-cart' : ''].join(' ');
  return `<span class="${cls}" data-skill="${sid}" title="${esc(s.desc)}">${esc(s.name)}${g !== undefined ? ` <b>${fmt(g)}</b>` : ''}${event ? '<span class="ev">이벤트</span>' : ''}</span>`;
}
/** 편성 효과 합계와 타입별 장수 */
function deckTotals(k = 'A') {
  const sum = {}, types = {};
  for (const d of deckCards(k)) {
    types[d.card.type] = (types[d.card.type] || 0) + 1;
    for (const [e, v] of Object.entries(cardEffects(d.card, d.lb))) sum[e] = (sum[e] || 0) + v;
  }
  return { sum, types };
}
function renderTotals() {
  if (!deckCards('A').length) { $('totals').innerHTML = '<div class="empty-msg" style="grid-column:1/-1">카드를 편성하면 합계가 표시됩니다.</div>'; return; }
  const { sum, types } = deckTotals('A');
  const tc = Object.entries(types).map(([t, n]) => `<span class="t-${t}">${TYPE_NAME[t]} ${n}</span>`).join('');
  $('totals').innerHTML = `<div class="type-count">${tc}</div>` +
    EFFECT.filter(([k]) => k in sum).map(([k, n, u]) => `<div><span>${n}</span><b>${sum[k]}${u}</b></div>`).join('');
}

function renderDeckSkills() {
  const m = deckSkillMap();
  const gains = currentGains();
  const onlyRank = $('chkDeckOnlyRank').checked;
  let list = [...m.keys()].filter(s => SKILLS[s]);
  if (onlyRank) list = list.filter(s => gains.has(s));
  list.sort((a, b) => (gains.get(b) ?? -1) - (gains.get(a) ?? -1) ||
    (SKILLS[b].rarity === 'rare') - (SKILLS[a].rarity === 'rare') || SKILLS[a].name.localeCompare(SKILLS[b].name, 'ko'));
  $('deckSkillCount').textContent = m.size ? `${list.length}개` : '';
  if (!list.length) { $('deckSkills').innerHTML = `<div class="empty-msg">${m.size ? '조건에 맞는 스킬이 없습니다.' : '카드를 편성하면 획득 가능한 스킬이 모입니다.'}</div>`; return; }
  // 이벤트로 얻을 수 있는 스킬(어느 카드에서든)을 위로 모음
  const isEvent = sid => m.get(sid).some(x => x.event);
  const ev = list.filter(isEvent), hint = list.filter(s => !isEvent(s));
  const row = sid => {
    const s = SKILLS[sid];
    const g = gains.get(sid);
    const src = m.get(sid).map(x => esc(x.card.name) + (x.event ? ' (이벤트)' : ' (힌트)')).join(', ');
    const cat = s.cat ? `<span class="tag cat-${s.cat}">${CAT_LABEL[s.cat]}</span>` : '';
    const inCart = state.cart.includes(sid);
    return `<div class="sk-row bg-${s.rarity}${inCart ? ' in-cart' : ''}" data-skill="${sid}" title="${esc(s.desc)}">
      ${s.icon ? `<img class="sk-icon" src="${IMG_ROOT}${s.icon}" alt="" loading="lazy">` : '<span></span>'}
      <div>${rarityPill(s)} <b>${esc(s.name)}</b> ${cat}<div class="src">${src}</div></div>
      <div class="gain">${g !== undefined ? fmt(g) + ' 마신' : ''}</div>
      <span class="chk-mark">${inCart ? '✓' : '＋'}</span>
    </div>`;
  };
  $('deckSkills').innerHTML =
    (ev.length ? `<div class="sk-group-title">이벤트 획득 <span class="muted">${ev.length}개 · 육성 이벤트에서 바로 얻는 스킬</span></div>${ev.map(row).join('')}` : '') +
    (hint.length ? `<div class="sk-group-title">힌트 획득 <span class="muted">${hint.length}개 · 트레이닝 힌트로 얻는 스킬</span></div>${hint.map(row).join('')}` : '');
}
$('deckSkills').addEventListener('click', e => { const t = e.target.closest('[data-skill]'); if (t) toggleCart(Number(t.dataset.skill)); });
$('chkDeckOnlyRank').addEventListener('change', renderDeckSkills);

function onDeckChange() {
  save(); renderSlots('A'); renderSlots('B'); renderCardDetail('A'); renderCardDetail('B');
  renderTotals(); renderDeckSkills(); renderRanking(); renderCart(); renderCompare(); renderBp();
}

// ---------------------------------------------------------------- ② 랭킹
// 검색: 띄어쓰기·문장부호를 무시하고 스킬 이름·보유 우마무스메에서 찾는다
const normQ = t => (t || '').toLowerCase().replace(/[\s・·,，!！?？:：、。『』「」()（）☆★♪~〜\-—]/g, '');
function skillMatches(s, q) { const n = normQ(q); return !n || normQ(s.name).includes(n) || normQ(s.owner).includes(n); }

// ---- 스킬 Pt: 그 스킬을 처음부터 사는 데 드는 Pt(힌트 할인 전). 고유 스킬은 pt 없음, 계승 스킬은 200.
// 상위 스킬은 하위 스킬을 먼저 사야 하므로 하위 pt를 모두 더한다. 하위 스킬은 id 끝자리로 찾는다:
//   …1 금·◎ → …2 (흰·○)   …2·…3 금 → 바로 앞 id (터다지기→만반의 준비, 단거리 직선○→자전일섬)   …4 금(~의 귀신 등) → …1 ◎ → …2 ○
function skillLower(s) {
  if (!s || s.kind !== 'common') return null;
  if (s.id === 204942) return SKILLS[204943] || null;   // 섬각기예는 서 → 파 → 급 3단계
  const d = s.id % 10, rare = s.rarity === 'rare';
  const lo = d === 1 ? SKILLS[s.id + 1] : rare && (d === 2 || d === 3) ? SKILLS[s.id - 1] : rare && d === 4 ? SKILLS[s.id - 3] : null;
  return lo && lo.kind === 'common' && lo.rarity === 'normal' && lo.pt && !/×$/.test(lo.name) ? lo : null;
}
function skillPt(sid) {
  const s = SKILLS[sid];
  if (s && s.kind === 'evo') { const p = skillPt(s.from); return p && { ...p, evoFrom: SKILLS[s.from].name }; }   // 진화에는 Pt가 들지 않는다: 진화 전 스킬의 Pt
  if (!s || !s.pt) return null;
  const chain = [];
  for (let lo = skillLower(s); lo && chain.length < 3; lo = skillLower(lo)) chain.push(lo);
  return { total: s.pt + chain.reduce((a, x) => a + x.pt, 0), own: s.pt, chain };
}
const ptTitle = p => p.evoFrom ? `진화 전 스킬 '${esc(p.evoFrom)}'을(를) 배우는 데 필요한 Pt ${p.total} (힌트 할인 전)` : p.chain.length
  ? `필요 스킬 Pt ${p.total} = ${p.chain.slice().reverse().map(x => `${esc(x.name)} ${x.pt}`).join(' + ')} + 이 스킬 ${p.own} (힌트 할인 전)`
  : `필요 스킬 Pt ${p.total} (힌트 할인 전)`;
/** 100pt당 마신 */
const ptEff = (g, p) => (p && p.total ? g / p.total * 100 : null);
let rankSort = localStorage.getItem('spk-ranksort') === 'eff' ? 'eff' : 'gain';

function rankingList(cat, forTab = false) {
  const gains = currentGains();
  const owned = deckSkillMap();
  const q = $('rankSearch').value.trim();
  const rar = $('rankRarity').value;
  const kind = $('rankKind').value;
  const onlyOwned = $('chkOwned').checked, notOwned = $('chkNotOwned').checked;
  const hideDyn = $('chkHideDyn').checked;
  const out = [];
  for (const [sid, g] of gains) {
    const s = SKILLS[sid];
    if (!s || !s.cat || isNegative(s) || !skillOk(sid)) continue;
    if (s.cat !== cat && (forTab || !q)) continue;  // 검색 중에는 가속·속도·패시브 탭 구분 없이 보여 줌
    if (!q && (s.kind || 'common') !== kind) continue;  // 검색어가 있으면 공용·계승·고유 전체에서 찾음
    if (rar !== 'all' && s.rarity !== rar) continue;
    if (onlyOwned && !owned.has(srcId(sid))) continue;
    if (notOwned && owned.has(srcId(sid))) continue;
    if (hideDyn && s.tags.includes('dyn')) continue;
    if (condSel.size && !(s.tags.includes('dyn') && condWords(s).some(w => condSel.has(w)))) continue;
    if (q && !skillMatches(s, q)) continue;
    const p = skillPt(sid);
    out.push({ s, g, owned: owned.has(srcId(sid)), p, e: ptEff(g, p) });
  }
  out.sort((a, b) => (rankSort === 'eff' ? (b.e ?? -Infinity) - (a.e ?? -Infinity) : 0)   // Pt가 없는 고유 스킬은 맨 뒤
    || b.g - a.g || (b.s.rarity === 'rare') - (a.s.rarity === 'rare') || a.s.name.localeCompare(b.s.name, 'ko'));
  return out;
}
function renderRanking() {
  document.querySelectorAll('#rankTabs button').forEach(b => {
    b.classList.toggle('on', b.dataset.v === state.cat);
    b.innerHTML = `${CAT_LABEL[b.dataset.v]}<span class="cnt">${rankingList(b.dataset.v, true).length}</span>`;
  });
  const list = rankingList(state.cat);
  const q = $('rankSearch').value.trim();
  // 검색어에 맞지만 이 코스·각질에서는 발동하지 않는 스킬(각질·거리·경기장 조건 등)도 아래에 보여 준다
  const gainsNow = currentGains();
  const off = q ? Object.values(SKILLS).filter(s => s.cat && !isNegative(s) && !gainsNow.has(s.id) && skillOk(s.id) && skillMatches(s, q))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko')) : [];
  const eff = rankSort === 'eff';
  const max = list.length ? Math.max(eff ? (list[0].e ?? 0) : list[0].g, 0.01) : 1;
  const view = list.slice(0, state.shown);
  $('rankList').innerHTML = view.length ? view.map((x, i) => {
    const s = x.s;
    const inCart = state.cart.includes(s.id);
    const tags = [
      x.owned ? '<span class="tag owned">편성 보유</span>' : '',
      s.tags.includes('dyn') ? '<span class="tag dyn">조건부</span>' + condTags(s) : '',
      s.tags.includes('inferred') ? '<span class="tag inferred">추정</span>' : '',
      s.tags.includes('nopos') ? '<span class="tag nopos">시점 불명</span>' : '',
      s.tags.includes('twice') ? `<span class="tag twice" title="레이스 중 ${s.times || 2}번 발동 (발동 위치에서 2회째 파랑, 3회째 초록)">${s.times || 2}회 발동</span>` : '',
      s.mix ? '<span class="tag enh" title="발동한 지점에 따라 효과가 강화됩니다. 마신은 강화·기본을 발동 비율대로 합산한 값이고, 발동 위치에서 강화된 채 발동하는 구간은 분홍색입니다">구간 강화</span>' : '',
      (s.sa || (s.fx && s.fx.some(f => f[4]))) ? '<span class="tag spurt" title="전력 스퍼트 중 가속도 상승(뻗어 나간다)">전력 스퍼트</span>' : '',
      lateDelayTag(s),
    ].join('');
    const effT = effText(s);
    return `<li class="rank-item bg-${s.rarity}${x.owned ? ' owned' : ''}${inCart ? ' in-cart' : ''}" data-skill="${s.id}"
        title="${esc(s.desc)}${s.cond ? '\n\n조건식: ' + esc(s.cond) : ''}${s.dc ? '\n상황 조건: ' + esc(s.dc) : ''}">
      <span class="no">${i + 1}</span>
      ${s.icon ? `<img class="sk-icon" src="${IMG_ROOT}${s.icon}" alt="" loading="lazy">` : '<span></span>'}
      <div class="main">
        <div class="title">${rarityPill(s)}<b>${esc(s.name)}</b>${tags}</div>
        <div class="meta">${s.owner ? esc(s.owner) + ' · ' : ''}${esc(effT)} · ${esc(s.zone || (s.kind === 'evo' ? s.desc : ''))}</div>
      </div>
      <div class="gain">${hasEvent(s) ? '<span class="ev-mark" title="사건 조건이 맞아 발동했을 때의 마신">조건 충족 시</span>' : ''}${eff ? (x.e != null ? `${fmt(x.e)}<small> /100pt</small>` : '<small>Pt 없음</small>') : fmt(x.g) + ' 마신'}
        <div class="pt"${x.p ? ` title="${ptTitle(x.p)}"` : ''}>${eff ? fmt(x.g) + ' 마신 · ' : ''}${x.p ? `${x.p.total}pt` : (s.kind === 'unique' ? '고유' : '')}</div>
        <div class="bar"><i style="width:${Math.max(0, (eff ? (x.e ?? 0) : x.g) / max * 100)}%"></i></div></div>
      <button class="cart-btn" title="장바구니">${inCart ? '✓' : '＋'}</button>
    </li>`;
  }).join('') : (off.length ? '' : '<li class="empty-msg">이 코스·각질에서 해당하는 스킬이 없습니다.</li>');
  if (off.length) {
    $('rankList').innerHTML += `<li class="off-head">이 코스·${STYLE_NAME[state.style]}에서는 발동하지 않는 스킬 ${off.length}개</li>` + off.map(s => {
      const inCart = state.cart.includes(s.id);
      return `<li class="rank-item off bg-${s.rarity}${inCart ? ' in-cart' : ''}" data-skill="${s.id}" title="${esc(s.desc)}${s.cond ? '\n\n조건식: ' + esc(s.cond) : ''}">
        <span class="no">–</span>
        ${s.icon ? `<img class="sk-icon" src="${IMG_ROOT}${s.icon}" alt="" loading="lazy">` : '<span></span>'}
        <div class="main">
          <div class="title">${rarityPill(s)}<b>${esc(s.name)}</b><span class="tag cat-${s.cat}">${CAT_LABEL[s.cat]}</span></div>
          <div class="meta">${s.owner ? esc(s.owner) + ' · ' : ''}${esc(effText(s))} · ${esc(s.zone || s.env || (s.kind === 'evo' ? s.desc : ''))}</div>
        </div>
        <div class="gain off-note">발동 안 함</div>
        <button class="cart-btn" title="장바구니">${inCart ? '✓' : '＋'}</button>
      </li>`;
    }).join('');
  }
  const more = list.length - view.length;
  $('btnMore').hidden = more <= 0;
  $('btnMore').textContent = `더보기 (+${Math.min(PAGE, more)} / 남은 ${more}개)`;
}
$('rankTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.cat = b.dataset.v; state.shown = PAGE; renderRanking(); });
$('btnMore').addEventListener('click', () => { state.shown += PAGE; renderRanking(); });
$('rankList').addEventListener('click', e => { const li = e.target.closest('[data-skill]'); if (li) toggleCart(Number(li.dataset.skill)); });
$('rankList').addEventListener('mouseover', e => {
  const li = e.target.closest('[data-skill]');
  const sid = li ? Number(li.dataset.skill) : null;
  if (sid !== state.preview) { state.preview = sid; renderActRows(); }
});
$('rankList').addEventListener('mouseleave', () => { if (state.preview !== null) { state.preview = null; renderActRows(); } });
$('rankSort').value = rankSort;
$('rankSort').addEventListener('change', () => { rankSort = $('rankSort').value; localStorage.setItem('spk-ranksort', rankSort); state.shown = PAGE; renderRanking(); });
['rankSearch', 'rankKind', 'rankRarity'].forEach(id => $(id).addEventListener(id === 'rankSearch' ? 'input' : 'change', () => { state.shown = PAGE; renderRanking(); }));

// ---------------------------------------------------------------- ② 목록 설정(톱니바퀴)
const RANK_OPTS = ['chkOwned', 'chkNotOwned', 'chkHideDyn', 'chkDetail'];
const condSel = new Set();   // 조건 필터: 고른 수식어(전방·추월 등)
try {
  const o = JSON.parse(localStorage.getItem('spk-rankopt') || '{}');
  RANK_OPTS.forEach(id => { $(id).checked = !!o[id]; });
  (o.cond || []).forEach(w => condSel.add(w));
} catch (e) { /* 무시 */ }
function saveRankOpt() {
  localStorage.setItem('spk-rankopt', JSON.stringify({ ...Object.fromEntries(RANK_OPTS.map(k => [k, $(k).checked])), cond: [...condSel] }));
}
function rankOptDot() {   // 걸러 내는 설정이 켜져 있으면 톱니바퀴에 점 표시
  $('rankOptDot').hidden = !(['chkOwned', 'chkNotOwned', 'chkHideDyn'].some(id => $(id).checked) || condSel.size);
}
const RANK_WORDS = ['선두', '전방', '중위권 이내', '중위권', '중위권 이후', '2위 이후', '후방'];
function renderCondChips() {
  // 수식어마다 지금 고른 코스·각질·스킬 종류(공용·계승·고유)에서 해당하는 스킬 수(가속·속도·패시브 합계)
  const cnt = {}, kind = $('rankKind').value;
  for (const [sid] of currentGains()) {
    const s = SKILLS[sid];
    if (s && s.cat && !isNegative(s) && s.tags.includes('dyn') && skillOk(sid) && (s.kind || 'common') === kind) for (const w of condWords(s)) cnt[w] = (cnt[w] || 0) + 1;
  }
  const chip = w => `<button class="cond-chip${condSel.has(w) ? ' on' : ''}${cnt[w] ? '' : ' zero'}" data-w="${w}">${w}<i>${cnt[w] || 0}</i></button>`;
  $('condChips').innerHTML = `<div class="grp"><span>순위</span>${RANK_WORDS.map(chip).join('')}</div>
    <div class="grp"><span>상황</span>${[...new Set(COND_WORDS.map(x => x[1]))].map(chip).join('')}</div>`;
  $('condSelClear').hidden = !condSel.size;
}
$('condChips').addEventListener('click', e => {
  const b = e.target.closest('[data-w]'); if (!b) return;
  const w = b.dataset.w;
  if (condSel.has(w)) condSel.delete(w); else condSel.add(w);
  if (condSel.size && $('chkHideDyn').checked) $('chkHideDyn').checked = false;   // 조건부를 숨기면 필터 결과가 비므로 끈다
  saveRankOpt(); rankOptDot(); renderCondChips();
  state.shown = PAGE; renderRanking();
});
$('condSelClear').addEventListener('click', () => { condSel.clear(); saveRankOpt(); rankOptDot(); renderCondChips(); state.shown = PAGE; renderRanking(); });
rankOptDot();
$('rankOptPop').addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'chkOwned' && e.target.checked) $('chkNotOwned').checked = false;     // 보유만 ↔ 미보유만은 하나만
  if (id === 'chkNotOwned' && e.target.checked) $('chkOwned').checked = false;
  if (id === 'chkHideDyn' && e.target.checked && condSel.size) { condSel.clear(); renderCondChips(); }   // 조건부 숨기기 ↔ 조건 필터
  saveRankOpt();
  rankOptDot();
  state.shown = PAGE; renderRanking();
});
$('btnRankOpt').addEventListener('click', e => {
  e.stopPropagation();
  const open = $('rankOptPop').hidden;
  $('rankOptPop').hidden = !open; $('btnRankOpt').setAttribute('aria-expanded', open);
  // 톱니바퀴가 왼쪽에 있으면(좁은 화면에서 줄바꿈) 오른쪽으로, 아니면 왼쪽으로 펼친다
  if (open) { $('rankOptPop').classList.toggle('to-right', $('btnRankOpt').getBoundingClientRect().right < 330); renderCondChips(); }
});
document.addEventListener('click', e => {
  // 칩을 누르면 칩 목록을 다시 그려 눌린 요소가 문서에서 빠지므로, 클릭 경로로 바깥 클릭인지 본다
  if (!$('rankOptPop').hidden && !e.composedPath().some(n => n.classList && n.classList.contains('rank-opt'))) { $('rankOptPop').hidden = true; $('btnRankOpt').setAttribute('aria-expanded', false); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('rankOptPop').hidden) { $('rankOptPop').hidden = true; } });

// ---------------------------------------------------------------- ② 상황 조건 요약(조건부 옆 한 단어 / 상세: 9인·12인 순위)
// order: 등수, order_rate: 기준 등수 = 반올림(출전 수 × 비율 ÷ 100)과 비교 (예: order_rate 30~40 → 9인 3~4위(2.7→3, 3.6→4), 12인 4~5위),
// order_rate_inXX_continue: 계속 상위 XX% 이내, order_rate_outXX_continue: 계속 상위 XX% 밖
function rankRange(terms, N) {
  let lo = 1, hi = N, any = false;
  for (const [v, op, x] of terms) {
    let a = 1, b = N;
    if (v === 'order') {
      if (op === '==') a = b = x; else if (op === '>=') a = x; else if (op === '>') a = x + 1; else if (op === '<=') b = x; else if (op === '<') b = x - 1; else continue;
    } else if (v === 'order_rate') {
      const r = Math.round(N * x / 100 + 1e-9);
      if (op === '>=') a = r; else if (op === '>') a = r + 1; else if (op === '<=') b = r; else if (op === '<') b = r - 1; else continue;
    } else {
      const m = v.match(/^order_rate_(in|out)(\d+)_continue$/);
      if (!m || x !== 1) continue;
      const r = Math.round(N * Number(m[2]) / 100 + 1e-9);
      if (m[1] === 'in') b = r; else a = r + 1;
    }
    any = true; lo = Math.max(lo, Math.max(1, a)); hi = Math.min(hi, Math.min(N, b));
  }
  return any ? [lo, hi] : null;
}
const COND_WORDS = [   // 순위 외 상황 조건 → 한 단어 (앞에 있을수록 먼저, 최대 2개)
  [/^(is_overtake|overtake_target_time|change_order_onetime|change_order_up_\w+|order_up_\w+|is_behind_in)$/, '추월'],
  [/^compete_fight_count$/, '추월 경쟁'],                                // 追い比べ: 최종 직선에서 나란히 다툼
  [/^blocked_side_continuetime$/, '경합'],                               // 옆에 붙어 달림(競り合い) = 스킬 설명의 '경합'
  [/^(infront_near_lane_time|blocked_front\w*)$/, '막힘'],               // 앞이 막힘
  [/^(near_count\w*|is_surrounded|behind_near_lane_time\w*)$/, '혼잡'],
  [/^(bashin_diff_\w+|distance_diff_\w+)$/, '거리차'],
  [/^temptation_count$/, '흥분 없음'],   // 조건식은 모두 temptation_count==0 = 흥분하지 않았을 때
  [/^(activate_count_\w+|is_activate_other_skill_detail|is_activate_any_skill|is_used_skill_id)$/, '스킬 연계'],
  [/^popularity$/, '인기'],
  [/^hp_per$/, '체력'],
  [/^(is_badstart|is_goodstart)$/, '출발'],
  [/^(lane_type|is_move_lane)$/, '진로'],
  [/^base_(speed|stamina|power|guts|wiz)$/, '스탯'],
  [/^ground_condition$/, '마장'],
  [/^weather$/, '날씨'],
  [/^season$/, '계절'],
];
const COND_INFO = new Map();
function condInfo(s) {
  if (COND_INFO.has(s.id)) return COND_INFO.get(s.id);
  const parse = txt => (txt || '').split(/\s*[\/@]\s*/).filter(Boolean).map(b => b.split('&').map(t => {
    const m = t.trim().match(/^([a-z_0-9]+)\s*(==|>=|<=|!=|>|<)\s*(-?\d+)/);
    return m ? [m[1], m[2], Number(m[3])] : null;
  }).filter(Boolean));
  // dc: 위치 계산에서 빠진 상황 조건(고유 스킬의 전제 조건, 시뮬레이터 데이터의 상황 조건, 추월 경쟁) → 발동 분기마다 함께 만족
  const bc = parse(s.cond), bd = parse(s.dc);
  const brs = !bd.length ? bc : (bc.length ? bc : [[]]).flatMap(x => bd.map(y => [...x, ...y]));
  const rr = N => {
    // 분기(/ 또는 @)마다 순위 구간을 구해 겹치거나 맞닿은 구간은 하나로 합친다
    const rs = brs.map(b => rankRange(b, N)).filter(r => r && r[0] <= r[1]).sort((x, y) => x[0] - y[0]);
    const m = [];
    for (const r of rs) { const t = m[m.length - 1]; if (t && r[0] <= t[1] + 1) t[1] = Math.max(t[1], r[1]); else m.push([...r]); }
    return m;
  };
  const r9 = rr(9), r12 = rr(12);
  let word = '';
  if (r9.length) {
    const lo = Math.min(...r9.map(r => r[0])), hi = Math.max(...r9.map(r => r[1]));
    // 9인 기준: 1위만 선두 · 5위 안쪽 전방(상위 50% = 반올림 4.5 → 5위) · 1위부터 그보다 넓으면 중위권 이내
    //           꼴찌까지: 2위부터 '2위 이후' · 3~5위부터 '중위권 이후' · 6위부터 후방 · 5위 안쪽이면 전방 · 나머지 중위권
    word = hi === 1 ? '선두' : lo === 1 ? (hi <= 5 ? '전방' : hi < 9 ? '중위권 이내' : '')
      : hi === 9 ? (lo === 2 ? '2위 이후' : lo <= 5 ? '중위권 이후' : '후방') : hi <= 5 ? '전방' : '중위권';
  }
  const vars = new Set(brs.flat().map(t => t[0]));
  const extra = COND_WORDS.filter(([re]) => [...vars].some(v => re.test(v))).slice(0, 2).map(x => x[1]);
  const out = { word, extra, r9, r12 };
  COND_INFO.set(s.id, out);
  return out;
}
const condWords = s => { const c = condInfo(s); return c.word ? [c.word, ...c.extra] : c.extra; };
const fmtRanks = rs => rs.map(([a, b]) => a === b ? `${a}위` : `${a}~${b}위`).join(' 또는 ');
function condTags(s) {
  const c = condInfo(s);
  let h = '';
  if (c.r9.length && (c.word || $('chkDetail').checked)) {
    h += $('chkDetail').checked
      ? `<span class="tag rank-cond" title="순위 조건 (출전 9인 / 12인 기준)">9인 ${fmtRanks(c.r9)} · 12인 ${fmtRanks(c.r12)}</span>`
      : `<span class="tag rank-cond">${c.word}</span>`;
  }
  for (const x of c.extra) h += EVENT_WORDS[x]
    ? `<span class="tag ev-cond ev-${EVENT_WORDS[x][1]}" title="${EVENT_WORDS[x][0]} · 마신은 이 일이 일어나 발동했다고 가정한 값입니다">${x}</span>`
    : `<span class="tag rank-cond">${x}</span>`;
  return h;
}
// 레이스마다 일어날 수도, 안 일어날 수도 있는 사건 조건: 마신에 확률을 곱하지 않으므로 눈에 띄게 표시한다
const EVENT_WORDS = {   // [설명, 발동 난이도 1 쉬움 ~ 3 어려움] — 어려울수록 태그 색이 진하다
  '추월': ['추월하거나 추월하려 할 때만 발동', 1],
  '진로': ['진로를 바꿀 때만 발동', 1],
  '혼잡': ['주변에 우마무스메가 몰려 있을 때만 발동', 2],
  '경합': ['옆 우마무스메와 붙어 달릴 때만 발동', 2],
  '추월 경쟁': ['최종 직선에서 나란히 다툴 때만 발동', 2],
  '출발': ['스타트 결과(좋은 출발·늦은 출발)에 따라 발동', 2],
  '인기': ['인기 순위 조건이 맞을 때만 발동', 2],
  '막힘': ['앞이 가로막혔을 때만 발동', 3],
  '흥분 없음': ['흥분하지 않았을 때만 발동 (대부분의 레이스에서 충족)', 1],
};
const hasEvent = s => s.tags.includes('dyn') && condInfo(s).extra.some(x => EVENT_WORDS[x]);

// ---------------------------------------------------------------- ③ 장바구니
function toggleCart(sid) {
  const i = state.cart.indexOf(sid);
  if (i >= 0) state.cart.splice(i, 1); else state.cart.push(sid);
  onCartChange();
}
function onCartChange() {
  save(); renderRanking(); renderDeckSkills(); renderCardDetail('A'); renderCardDetail('B'); renderCart(); renderActRows(); renderCompare(); renderBp();
}
$('cartList').addEventListener('click', e => {
  const b = e.target.closest('[data-own-more]'); if (!b) return;
  b.nextElementSibling.hidden = false; b.remove();
});
$('btnClearCart').addEventListener('click', () => { state.cart = []; onCartChange(); });

function serverOk(card) { return state.server === 'jp' || krOk(card.release); }
// 스킬의 서버 구분: 고유·계승은 그 우마무스메, 나머지는 그 스킬을 주는 카드·우마무스메(초기·각성 스킬)가 해당 서버에 있으면 표시.
// 육성 시나리오 보상 스킬(scen = 그 시나리오의 일본 출시일)은 시나리오가 한섭에 나왔거나 카드·우마무스메가 줄 때 표시.
// 그 밖에 어디에서도 얻을 수 없는 스킬은 그대로 둔다
// 카드·우마무스메 데이터에 획득처가 없지만 특정 우마무스메와 함께 들어오는 스킬 → 그 우마무스메(카드 번호)의 출시를 따른다
const SKILL_RELEASED_WITH = {
  204622: 114101,   // 연면 ← 에피파네이아
  204452: 113601,   // 성녀의 시련 ← 레드 디자이어
};
// 시나리오 일본 출시일 → 이름 (장바구니의 얻는 곳에 표시)
const SCEN_NAME = {
  '2021-02-24': 'URA', '2021-08-30': '아오하루배', '2022-02-24': '클라이맥스', '2022-08-24': '그랜드 라이브', '2023-02-24': '그랜드 마스터즈',
  '2023-08-24': "L'Arc", '2024-02-24': 'U.A.F.', '2024-06-26': '풍식제', '2024-10-29': '메카 우마무스메', '2025-02-24': 'Legends',
  '2025-06-27': '무인도', '2025-10-29': '온천향', '2026-02-24': 'Dreams', '2026-06-29': '트레센켄', '2026-10-26': '준대제',
};
// 카드·우마무스메로는 언제 들어왔는지 알 수 없는 스킬(이미 나온 우마무스메에 나중에 추가된 것 등) → 처음 추가된 일본 날짜. 한섭에서는 그 업데이트가 들어올 때까지 숨긴다
const SKILL_ADDED = {
  204262: '2026-03-30',   // 별의 반짝임 (각성 Lv6 추가: 스페셜 위크부터)
  204942: '2026-11-30',   // 섬각기예・파 (주는 곳 기록 없음)
};
const SKILL_OK = new Map();
let SKILL_UMAS = null;
function skillOk(sid) {
  if (state.server === 'jp') return true;
  if (SKILLS[sid] && SKILLS[sid].evo) return skillOk(SKILLS[sid].evo);
  if (SKILLS[sid] && SKILLS[sid].kind === 'evo') {
    // 진화 스킬: 그 의상(시나리오)이 한섭에 있고, 이미 나온 의상이면 한국어판이 있는 스킬만(나중에 일섭에 추가된 것 제외)
    const s = SKILLS[sid], us = (s.cards || []).map(c => UMA_BY_ID.get(c)).filter(Boolean);
    return s.scen ? krOk(s.scen) && !s.jpOnly : us.some(u => krOk(u.release) && (!isKr(u.release) || !s.jpOnly));
  }
  if (SKILL_OK.has(sid)) return SKILL_OK.get(sid);
  if (!SKILL_UMAS) {
    SKILL_UMAS = new Map();
    for (const u of window.UMAS || []) for (const x of [u.uniq, u.uniqLow, u.inh, ...(u.own || []), ...(u.awk || [])]) if (x) pushMap(SKILL_UMAS, x, u);
  }
  const cards = SKILL_CARDS.get(sid) || [], umas = (SKILL_UMAS.get(srcId(sid)) || []).slice();
  if (SKILL_RELEASED_WITH[sid] && UMA_BY_ID.has(SKILL_RELEASED_WITH[sid])) umas.push(UMA_BY_ID.get(SKILL_RELEASED_WITH[sid]));
  const scen = SKILLS[sid] && SKILLS[sid].scen;
  const ok = (SKILL_ADDED[sid] ? krOk(SKILL_ADDED[sid]) : scen ? krOk(scen) : !cards.length && !umas.length) || cards.some(x => serverOk(x.card)) || umas.some(umaServerOk);
  SKILL_OK.set(sid, ok);
  return ok;
}
function inDeck(cardId, k = 'A') { return getDeck(k).some(d => d && d.id === cardId); }
function sortCards(a, b) { return (b.card.rarity === 'SSR') - (a.card.rarity === 'SSR') || (b.card.release || '').localeCompare(a.card.release || ''); }

/** 스킬을 초기·각성 스킬로 가진 육성 우마무스메(이 서버에 나온 것만, 최신순) → [{u, how}] */
function skillOwnerUmas(sid) {
  sid = srcId(sid);
  const out = [];
  for (const u of window.UMAS || []) {
    if (!umaServerOk(u)) continue;
    const how = (u.own || []).includes(sid) ? '초기' : (u.awk || []).includes(sid) ? '각성' : '';
    if (how) out.push({ u, how });
  }
  return out.sort((a, b) => (b.u.release || '').localeCompare(a.u.release || ''));
}
function renderCart() {
  const gains = currentGains();
  const owned = deckSkillMap();
  $('cartCount').textContent = state.cart.length ? `${state.cart.length}개` : '';
  const total = state.cart.reduce((a, s) => a + (gains.get(s) || 0), 0);
  const ownedCnt = state.cart.filter(s => owned.has(srcId(s))).length;
  $('cartSummary').innerHTML = state.cart.length ? `
    <div class="box"><b>${fmt(total)}</b><span>마신 합계 (이 코스·${STYLE_NAME[state.style]})</span></div>
    <div class="box"><b>${ownedCnt} / ${state.cart.length}</b><span>현재 편성으로 획득 가능</span></div>` : '';
  if (!state.cart.length) {
    $('cartList').innerHTML = '<div class="empty-msg">② 랭킹이나 ① 스킬 목록에서 스킬을 클릭해 담으세요.</div>';
    $('cartRecommend').innerHTML = '';
    return;
  }
  $('cartList').innerHTML = state.cart.map(sid => {
    const s = SKILLS[sid]; if (!s) return '';
    const g = gains.get(sid);
    const srcs = (SKILL_CARDS.get(sid) || []).filter(x => serverOk(x.card)).sort(sortCards);
    const srcHtml = srcs.length ? srcs.map(x => `<span class="src-card${inDeck(x.card.id) ? ' in-deck' : ''}${inDeck(x.card.id, 'B') ? ' in-deck-b' : ''}" data-card="${x.card.id}"
        title="${esc(x.card.name)} ${esc(x.card.title)} — 클릭하면 ③ 인자작 편성의 빈 슬롯에 추가">
        ${x.card.img ? `<img src="${IMG_CARD}${x.card.img}" alt="" loading="lazy">` : ''}
        <span class="r">${x.card.rarity}</span>${esc(x.card.name)}${x.event ? '<span class="ev">이벤트</span>' : ''}</span>`).join('')
      : s.kind === 'inherit' && INH_SOURCES.get(s.evo || sid) ? INH_SOURCES.get(s.evo || sid).map(u => {
          const at = BP_SLOTS.filter(k => state.bp[k].uma === u.id).map(k => BP_NAME[k]);
          return `<span class="src-uma place" data-place="${u.id}" data-skill="${sid}" title="클릭해서 ④ 청사진의 부모·조부모 자리에 배치">
            ${u.img ? `<img src="${IMG_ROOT}${u.img}" alt="" loading="lazy">` : ''}<span class="lbl">${s.evo ? '부모로 두면 진화' : '계승 원천'}</span>${esc(u.name)}
            <span class="muted">${esc(u.title)}</span><span class="go">${at.length ? `청사진 ${at.join('·')}` : '청사진에 배치 ›'}</span></span>`;
        }).join('')
      : s.kind === 'evo' ? ((s.cards || []).map(c => UMA_BY_ID.get(c)).filter(Boolean).map(u => `<span class="src-uma" title="이 우마무스메를 육성할 때 진화시켜 얻는 스킬">
          ${u.img ? `<img src="${IMG_ROOT}${u.img}" alt="" loading="lazy">` : ''}<span class="lbl evo">진화 스킬 보유</span>${esc(u.name)} <span class="muted">${esc(u.title)}</span></span>`).join('')
          || `<span class="src-uma"><span class="lbl evo">진화 스킬 보유</span>${esc(s.owner)}</span>`)
          + (SKILLS[s.from] ? `<span class="src-uma"><span class="lbl">진화 전</span>${esc(SKILLS[s.from].name)}</span>` : '')
      : s.owner ? `<span class="src-uma" title="${s.kind === 'inherit' ? '이 우마무스메를 계승하면 얻는 스킬' : '이 우마무스메의 고유 스킬'}">
          <span class="lbl">${s.kind === 'inherit' ? '계승 원천' : '고유 스킬 보유'}</span>${esc(s.owner)}</span>`
      : '';
    const scenHtml = s.kind !== 'evo' && s.scen && SCEN_NAME[s.scen] && (state.server === 'jp' || krOk(s.scen))
      ? `<span class="src-uma"><span class="lbl">육성 시나리오</span>${SCEN_NAME[s.scen]} 시나리오</span>` : '';
    // 서포트 카드 다음: 이 스킬을 초기·각성 스킬로 가진 육성 우마무스메
    const um = skillOwnerUmas(sid), UM_MAX = 8;
    const chip = ({ u }) => `<span class="own-uma" title="${esc(u.name)} ${esc(u.title)}">
        ${u.img ? `<img src="${IMG_ROOT}${u.img}" alt="" loading="lazy">` : ''}${esc(u.name)}</span>`;
    const umaHtml = um.length ? `<div class="own-umas"><span class="sub">보유 캐릭터 ${um.length}명</span>${um.slice(0, UM_MAX).map(chip).join('')}${um.length > UM_MAX
        ? `<button class="own-more" data-own-more title="${esc(um.slice(UM_MAX).map(x => x.u.name).join(', '))}">외 ${um.length - UM_MAX}명</button><span class="own-rest" hidden>${um.slice(UM_MAX).map(chip).join('')}</span>` : ''}</div>` : '';
    const srcAll = srcHtml + scenHtml || (umaHtml ? '' : '<span class="muted">이 서버 조건에서 이 스킬을 주는 서포트 카드가 없습니다.</span>');
    return `<div class="cart-item ${s.rarity}">
      <div class="ci-head">
        ${rarityPill(s)}<b>${esc(s.name)}</b>
        ${s.cat ? `<span class="tag cat-${s.cat}">${CAT_LABEL[s.cat]}</span>` : ''}
        ${owned.has(srcId(sid)) ? '<span class="tag owned">편성 보유</span>' : ''}
        <span class="sp"></span>
        <b class="gain">${g !== undefined ? fmt(g) + ' 마신' : '—'}</b>
        <button data-remove="${sid}" title="빼기">✕</button>
      </div>
      ${srcAll ? `<div class="src-cards">${srcAll}</div>` : ''}${umaHtml}
    </div>`;
  }).join('');

  // 추천: 담은 스킬을 많이 커버하는 카드
  const score = new Map();
  for (const sid of state.cart) {
    for (const x of SKILL_CARDS.get(sid) || []) {
      if (!serverOk(x.card)) continue;
      const e = score.get(x.card.id) || { card: x.card, skills: [], gain: 0 };
      if (!e.skills.includes(sid)) { e.skills.push(sid); e.gain += gains.get(sid) || 0; }
      score.set(x.card.id, e);
    }
  }
  const rec = [...score.values()].sort((a, b) => b.skills.length - a.skills.length || b.gain - a.gain ||
    (b.card.rarity === 'SSR') - (a.card.rarity === 'SSR')).slice(0, 12);
  // 추천 카드는 ③ 인자작 편성의 빈 자리로 들어감 (가득 차면 추가 불가)
  const full = state.deckB.every(Boolean);
  const filled = state.deckB.filter(Boolean).length;
  $('cartRecommend').innerHTML = `<div class="rec-note">버튼을 누르면 <b>③ 인자작 편성</b>의 빈 자리에 들어갑니다 · 비교 편성 ${filled}/6${full ? ' <span class="full">가득 참</span>' : ''}</div>` +
    (rec.length ? rec.map(e => {
      const inB = inDeck(e.card.id, 'B'), inA = inDeck(e.card.id, 'A');
      const why = addBlockReason(e.card, 'B');
      const names = e.skills.map(s => SKILLS[s].name).join(', ');
      return `<div class="rec-item${inB ? ' in-deck-b' : ''}">
      ${e.card.img ? `<img src="${IMG_CARD}${e.card.img}" alt="" loading="lazy">` : '<span></span>'}
      <div><div class="nm">${esc(e.card.name)} <span class="muted">${esc(e.card.title)} · ${TYPE_NAME[e.card.type]} ${e.card.rarity}</span>
          ${inA ? '<span class="tag owned">1번 편성에 있음</span>' : ''}</div>
        <div class="cov">${e.skills.length}개 · ${fmt(e.gain)} 마신 — ${esc(names)}</div></div>
      <button data-add="${e.card.id}" ${why ? `disabled title="${why}"` : 'title="③ 인자작 편성의 빈 자리에 추가"'}>${inB ? '비교 편성에 있음' : why || '비교 편성에 추가'}</button>
    </div>`;
    }).join('') : '<div class="empty-msg">해당하는 카드가 없습니다.</div>');
}
function conflict(card, k = 'A') {
  // 같은 캐릭터의 카드는 한 편성에 한 장만
  return getDeck(k).some(d => d && d.id !== card.id && CARD_BY_ID.get(d.id).name === card.name);
}
/** 추가할 수 없는 이유(없으면 '') */
function addBlockReason(card, k) {
  if (inDeck(card.id, k)) return '이미 있음';
  if (conflict(card, k)) return '같은 캐릭터 있음';
  if (getDeck(k).every(Boolean)) return '가득 참';
  return '';
}
function addToDeck(cardId, k = 'B') {
  const card = CARD_BY_ID.get(cardId);
  const why = addBlockReason(card, k);
  if (why) { toast(`${deckLabel(k)}에 추가할 수 없습니다: ${why}`); return false; }
  const deck = getDeck(k);
  const i = deck.findIndex(d => !d);
  deck[i] = { id: cardId, lb: 4 };
  onDeckChange();
  toast(`${card.name} → ${deckLabel(k)} ${i + 1}번 자리${deck.every(Boolean) ? ' (이제 가득 참)' : ''}`);
  return true;
}
// ---- 확인 창: 브라우저 confirm() 대신 쓰는 앱 안의 창. await askConfirm({...}) → true(확인) / false(취소)
let confirmDone = null;
function askConfirm({ title, message = '', ok = '확인', cancel = '취소', danger = false }) {
  if (confirmDone) confirmDone(false);
  $('confirmTitle').textContent = title;
  $('confirmMsg').innerHTML = message;
  $('confirmOk').textContent = ok;
  $('confirmCancel').textContent = cancel;
  $('confirmModal').classList.toggle('danger', danger);
  $('confirmIcon').textContent = danger ? '!' : '?';
  $('confirmModal').hidden = false;
  requestAnimationFrame(() => $('confirmOk').focus());
  return new Promise(res => {
    confirmDone = v => { confirmDone = null; $('confirmModal').hidden = true; res(v); };
  });
}
$('confirmOk').addEventListener('click', () => confirmDone && confirmDone(true));
$('confirmCancel').addEventListener('click', () => confirmDone && confirmDone(false));
$('confirmModal').addEventListener('click', e => { if (e.target.id === 'confirmModal' && confirmDone) confirmDone(false); });
// 다른 창의 Esc 처리보다 먼저(window 캡처): 확인 창만 닫는다
window.addEventListener('keydown', e => {
  if ($('confirmModal').hidden || !confirmDone) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); confirmDone(false); }
  else if (e.key === 'Enter' && document.activeElement !== $('confirmCancel')) { e.preventDefault(); e.stopImmediatePropagation(); confirmDone(true); }
}, true);

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}
$('cartList').addEventListener('click', e => {
  const r = e.target.closest('[data-remove]'); if (r) { toggleCart(Number(r.dataset.remove)); return; }
  const pl = e.target.closest('[data-place]'); if (pl) { openSlotPicker(pl.dataset.place, Number(pl.dataset.skill)); return; }
  const c = e.target.closest('[data-card]');
  if (c) addToDeck(Number(c.dataset.card), 'B');
});
$('cartRecommend').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (b && !b.disabled) addToDeck(Number(b.dataset.add), 'B'); });

// ---------------------------------------------------------------- 카드 선택 모달
let pickType = 'all';
function openPicker(k, slot) {
  state.pickDeck = k; state.pickSlot = slot; state.pickShown = PICK_PAGE;
  $('pickerTitle').textContent = `${deckLabel(k)} · 슬롯 ${slot + 1} 카드 선택`;
  $('pickerModal').hidden = false;
  renderPicker();
  $('pickSearch').focus();
}
function closePicker() { $('pickerModal').hidden = true; }
function pickerList() {
  const q = $('pickSearch').value.trim().toLowerCase();
  const rar = $('pickRarity').value;
  const sort = $('pickSort').value;
  let list = CARDS.filter(c => serverOk(c) && (pickType === 'all' || c.type === pickType) && (rar === 'all' || c.rarity === rar));
  if (q) {
    list = list.filter(c => (c.name + ' ' + c.title + ' ' + c.nameJp + ' ' + c.nameEn).toLowerCase().includes(q) ||
      [...c.hint, ...c.event].some(s => [s, UPPER_OF.get(s)].some(x => SKILLS[x] && SKILLS[x].name.toLowerCase().includes(q))));
  }
  const hits = c => state.cart.filter(s => c.hint.includes(srcId(s)) || c.event.includes(srcId(s))).length;
  if (sort === 'new') list.sort((a, b) => (b.release || '').localeCompare(a.release || '') || b.id - a.id);
  else if (sort === 'old') list.sort((a, b) => (a.release || '').localeCompare(b.release || '') || a.id - b.id);
  else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  else list.sort((a, b) => hits(b) - hits(a) || (b.release || '').localeCompare(a.release || ''));
  return { list, hits };
}
function renderPicker() {
  if (state.pickShown === PICK_PAGE) $('pickScroll').scrollTop = 0;
  const { list, hits } = pickerList();
  const view = list.slice(0, state.pickShown);
  $('pickGrid').innerHTML = view.length ? view.map(c => {
    const dis = inDeck(c.id, state.pickDeck) || conflict(c, state.pickDeck);
    const h = hits(c);
    return `<div class="pick${dis ? ' disabled' : ''}" data-card="${c.id}" title="${esc(c.nameJp)}">
      <span class="type-badge t-${c.type}">${TYPE_NAME[c.type]} ${c.rarity}</span>
      ${srvTag(c)}
      ${c.img ? `<img src="${IMG_CARD}${c.img}" alt="" loading="lazy">` : ''}
      <div class="nm">${esc(c.name)}</div>
      <div class="sub">${esc(c.title)}</div>
      <div class="foot"><span>${(c.release || '').slice(0, 7)}</span>${h ? `<span class="hit">장바구니 ${h}</span>` : ''}</div>
    </div>`;
  }).join('') : '<div class="empty-msg" style="grid-column:1/-1">조건에 맞는 카드가 없습니다.</div>';
  // 검색어에 맞는 스킬 중 어떤 서포트 카드도 주지 않는 것(시나리오·이벤트 등으로만 얻는 스킬, 계승·고유 스킬)을 알려 준다
  const q = $('pickSearch').value.trim();
  const noCard = normQ(q).length >= 2 ? Object.values(SKILLS).filter(sk => skillMatches(sk, q) && !(SKILL_CARDS.get(sk.id) || []).length) : [];
  if (noCard.length) {
    const why = sk => (sk.kind === 'inherit' ? `계승 스킬 — ${esc(sk.owner || '')} 인자로 얻음`
      : sk.kind === 'unique' ? `고유 스킬 — ${esc(sk.owner || '')}`
      : sk.kind === 'evo' ? `진화 스킬 — ${esc(sk.owner || '')}${SKILLS[sk.from] ? ` (진화 전: ${esc(SKILLS[sk.from].name)})` : ''}`
      : '서포트 카드로는 얻을 수 없는 스킬(시나리오·이벤트 등)');
    $('pickGrid').insertAdjacentHTML('afterbegin', `<div class="pick-nocard" style="grid-column:1/-1">
      ${noCard.slice(0, 6).map(sk => `<div><b>${esc(sk.name)}</b> <span class="muted">${why(sk)}</span></div>`).join('')}
      ${noCard.length > 6 ? `<div class="muted">외 ${noCard.length - 6}개</div>` : ''}</div>`);
  }
  const more = list.length - view.length;
  $('btnPickMore').hidden = more <= 0;
  $('btnPickMore').textContent = `더보기 (남은 ${more}장)`;
}
$('pickGrid').addEventListener('click', e => {
  const p = e.target.closest('.pick'); if (!p || p.classList.contains('disabled')) return;
  const deck = getDeck(state.pickDeck);
  const prev = deck[state.pickSlot];
  deck[state.pickSlot] = { id: Number(p.dataset.card), lb: prev ? prev.lb : 4 };
  state.selected[state.pickDeck] = state.pickSlot;
  closePicker(); onDeckChange();
});
$('pickType').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  pickType = b.dataset.v;
  document.querySelectorAll('#pickType button').forEach(x => x.classList.toggle('on', x === b));
  state.pickShown = PICK_PAGE; renderPicker();
});
['pickSearch', 'pickRarity', 'pickSort'].forEach(id => $(id).addEventListener(id === 'pickSearch' ? 'input' : 'change', () => { state.pickShown = PICK_PAGE; renderPicker(); }));
$('btnPickMore').addEventListener('click', () => { state.pickShown += PICK_PAGE; renderPicker(); });
$('btnPickerClose').addEventListener('click', closePicker);
$('pickerModal').addEventListener('click', e => { if (e.target.id === 'pickerModal') closePicker(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('pickerModal').hidden) closePicker(); });

// ---------------------------------------------------------------- ③ 편성 비교
const cmp = { filter: 'all', open: { onlyB: true, onlyA: true, both: false } };

function renderCompare() {
  if ($('tabCompare').hidden) return;
  renderSlots('B');
  const mA = deckSkillMap('A'), mB = deckSkillMap('B');
  const gains = currentGains();
  const hasA = deckCards('A').length > 0, hasB = deckCards('B').length > 0;

  // --- 요약: 두 편성의 숫자 비교
  const stat = m => {
    const ids = [...m.keys()].filter(s => SKILLS[s]);
    const ranked = ids.filter(s => gains.has(s));
    return {
      total: ids.length,
      rare: ids.filter(s => SKILLS[s].rarity === 'rare').length,
      event: ids.filter(s => m.get(s).some(x => x.event)).length,
      ranked: ranked.length,
      acc: ranked.filter(s => SKILLS[s].cat === 'acc').length,
      gainSum: ranked.reduce((a, s) => a + gains.get(s), 0),
      cart: state.cart.filter(s => m.has(srcId(s))).length,
      cartGain: state.cart.filter(s => m.has(srcId(s))).reduce((a, s) => a + (gains.get(s) || 0), 0),
    };
  };
  const a = stat(mA), b = stat(mB);
  const c = courseById.get(state.courseId);
  const row = (label, va, vb, f = v => v, hint = '') => {
    const d = vb - va;
    const cls = Math.abs(d) < 1e-9 ? 'zero' : d > 0 ? 'up' : 'down';
    return `<tr><th>${label}${hint ? `<small>${hint}</small>` : ''}</th><td>${f(va)}</td><td>${f(vb)}</td>
      <td class="diff ${cls}">${Math.abs(d) < 1e-9 ? '–' : (d > 0 ? '+' : '−') + f(Math.abs(d))}</td></tr>`;
  };
  $('cmpSummary').innerHTML = `
    <table class="cmp-table">
      <thead><tr><th></th><th>1번 편성</th><th>비교 편성</th><th>차이</th></tr></thead>
      <tbody>
        ${row('획득 가능 스킬', a.total, b.total)}
        ${row('금색 스킬', a.rare, b.rare)}
        ${row('이벤트 획득 스킬', a.event, b.event)}
        ${row('마신 이득 있는 스킬', a.ranked, b.ranked, v => v, `${c.track} ${c.surface} ${c.dist}m${laneTxt(c)} · ${STYLE_NAME[state.style]}`)}
        ${row('　그중 가속 스킬', a.acc, b.acc)}
        ${row('마신 이득 합계', a.gainSum, b.gainSum, fmt, '모든 획득 가능 스킬을 전부 배운다고 가정')}
        ${row('장바구니 스킬 커버', a.cart, b.cart, v => `${v}/${state.cart.length}`)}
        ${row('장바구니 마신 합계', a.cartGain, b.cartGain, fmt)}
      </tbody>
    </table>`;

  // --- 스킬 차이 목록
  const filt = sid => SKILLS[sid] && (cmp.filter === 'all' || (cmp.filter === 'ranked' && gains.has(sid)) ||
    (cmp.filter === 'cart' && state.cart.some(x => srcId(x) === sid)));
  const sortFn = (x, y) => (gains.get(y) ?? -1) - (gains.get(x) ?? -1) ||
    (SKILLS[y].rarity === 'rare') - (SKILLS[x].rarity === 'rare') || SKILLS[x].name.localeCompare(SKILLS[y].name, 'ko');
  const onlyB = [...mB.keys()].filter(s => !mA.has(s) && filt(s)).sort(sortFn);
  const onlyA = [...mA.keys()].filter(s => !mB.has(s) && filt(s)).sort(sortFn);
  const both = [...mB.keys()].filter(s => mA.has(s) && filt(s)).sort(sortFn);
  const gsum = l => l.reduce((t, s) => t + (gains.get(s) || 0), 0);
  const srcText = (m, sid) => m.get(sid).map(x => esc(x.card.name) + (x.event ? '<span class="ev-tag">이벤트</span>' : '')).join(', ');
  const skRow = (sid, kind) => {
    const s = SKILLS[sid];
    const g = gains.get(sid);
    const inCart = state.cart.includes(sid);
    const isEv = (kind !== 'onlyA' ? mB : mA).get(sid).some(x => x.event);
    const src = kind === 'both'
      ? `<span class="src-a">1번</span> ${srcText(mA, sid)} · <span class="src-b">비교</span> ${srcText(mB, sid)}`
      : srcText(kind === 'onlyB' ? mB : mA, sid);
    const cat = s.cat ? `<span class="tag cat-${s.cat}">${CAT_LABEL[s.cat]}</span>` : '';
    return `<div class="sk-row bg-${s.rarity}${inCart ? ' in-cart' : ''}" data-skill="${sid}" title="${esc(s.desc)}">
      ${s.icon ? `<img class="sk-icon" src="${IMG_ROOT}${s.icon}" alt="" loading="lazy">` : '<span></span>'}
      <div>${rarityPill(s)} <b>${esc(s.name)}</b> ${cat}
        ${isEv ? '<span class="tag ev">이벤트</span>' : ''}<div class="src">${src}</div></div>
      <div class="gain">${g !== undefined ? fmt(g) + ' 마신' : ''}</div>
      <span class="chk-mark">${inCart ? '✓' : '＋'}</span>
    </div>`;
  };
  const group = (key, title, cls, list, note) => `
    <div class="cmp-group ${cls}">
      <button class="cmp-group-head" data-group="${key}">
        <span class="caret">${cmp.open[key] ? '▾' : '▸'}</span>
        <b>${title}</b><span class="cnt">${list.length}개</span>
        <span class="muted">${note}</span>
        <span class="sp"></span><span class="gsum">${fmt(gsum(list))} 마신</span>
      </button>
      ${cmp.open[key] ? `<div class="cmp-list">${list.length ? list.map(s => skRow(s, key)).join('') : '<div class="empty-msg">없음</div>'}</div>` : ''}
    </div>`;
  let body;
  if (!hasB) {
    body = `<div class="empty-msg big">비교 편성이 비어 있습니다.<br>
      왼쪽의 <b>1번 편성 복사</b>로 시작해 카드를 바꿔 보거나, ② 마신표의 장바구니에서 <b>추천 획득처</b> 카드를 눌러 채우세요.</div>`;
  } else {
    body = group('onlyB', '비교 편성에서 새로 얻는 스킬', 'g-plus', onlyB, '1번 편성에는 없음') +
      group('onlyA', '비교 편성에서 잃는 스킬', 'g-minus', onlyA, hasA ? '1번 편성에만 있음' : '1번 편성이 비어 있음') +
      group('both', '두 편성 공통 스킬', 'g-both', both, '');
  }
  $('cmpSkills').innerHTML = body;
  document.querySelectorAll('#cmpFilter button').forEach(x => x.classList.toggle('on', x.dataset.v === cmp.filter));

  // --- 스탯 비교
  const tA = deckTotals('A'), tB = deckTotals('B');
  const keys = EFFECT.filter(([k]) => k in tA.sum || k in tB.sum);
  const typeLine = t => Object.entries(t.types).map(([ty, n]) => `<span class="t-${ty}">${TYPE_NAME[ty]} ${n}</span>`).join('') || '<span class="muted">-</span>';
  $('cmpStats').innerHTML = (hasA || hasB) ? `
    <div class="cmp-types"><span class="lbl">1번</span>${typeLine(tA)}</div>
    <div class="cmp-types"><span class="lbl">비교</span>${typeLine(tB)}</div>
    <table class="cmp-table small">
      <thead><tr><th></th><th>1번</th><th>비교</th><th>차이</th></tr></thead>
      <tbody>${keys.map(([k, n, u]) => row(n, tA.sum[k] || 0, tB.sum[k] || 0, v => v + u)).join('')}</tbody>
    </table>` : '<div class="empty-msg">편성하면 스탯을 비교합니다.</div>';

  // --- 1번 편성 미리보기 띠
  $('cmpDeckA').innerHTML = state.deck.map(d => {
    if (!d) return '<span class="mini empty"></span>';
    const cd = CARD_BY_ID.get(d.id);
    const kept = inDeck(d.id, 'B');
    return `<span class="mini${kept ? '' : ' gone'}" title="${esc(cd.name)} ${esc(cd.title)}${kept ? '' : ' — 비교 편성에 없음'}">
      ${cd.img ? `<img src="${IMG_CARD}${cd.img}" alt="">` : ''}</span>`;
  }).join('');
}
$('cmpSkills').addEventListener('click', e => {
  const h = e.target.closest('[data-group]');
  if (h) { cmp.open[h.dataset.group] = !cmp.open[h.dataset.group]; renderCompare(); return; }
  const t = e.target.closest('[data-skill]'); if (t) toggleCart(Number(t.dataset.skill));
});
$('cmpFilter').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { cmp.filter = b.dataset.v; renderCompare(); } });

// ---------------------------------------------------------------- ② 코스 평면도 · 직선 코스도 · 발동 위치
const IMG_COURSE = 'img/courses/';
const MAP_W = 1000, MX0 = 14, MX1 = 986;
const PHASES = [['초반', '#3b9cf5'], ['중반', '#35cf68'], ['종반', '#ff8a2a'], ['최종반', '#f2557a']];
const pct = (d, D) => ((MX0 + (MX1 - MX0) * d / D) / MAP_W) * 100;
const baseSpeed = D => 20 - (D - 2000) / 1000;

function courseSections(c) {
  // 코너·직선을 순서대로 이어 붙이고, 빈 구간은 '-'로 채움
  const D = c.dist;
  const segs = [
    ...c.cornerList.map(([a, b, n], i) => ({ a, b, kind: 'corner', label: i === c.cornerList.length - 1 ? '최종코너' : `${n}코너` })),
    ...c.straightList.map(([a, b], i) => ({ a, b, kind: 'straight', label: i === c.straightList.length - 1 ? '최종직선' : '직선' })),
  ].sort((x, y) => x.a - y.a);
  const out = [];
  let cur = 0;
  for (const s of segs) {
    if (s.a > cur + 1) out.push({ a: cur, b: s.a, kind: 'gap', label: '-' });
    out.push({ ...s, a: Math.max(s.a, cur) });
    cur = Math.max(cur, s.b);
  }
  if (cur < D - 1) out.push({ a: cur, b: D, kind: 'gap', label: '-' });
  return out.filter(s => s.b > s.a);
}

function courseSvg(c) {
  const D = c.dist;
  const X = d => MX0 + (MX1 - MX0) * d / D;
  const bounds = [0, D / 6, D * 2 / 3, D * 5 / 6, D];
  // 고저: 오르막 +, 내리막 − 누적 → 상단 윤곽선
  const pts = [[0, 0]];
  let h = 0, last = 0;
  for (const [a, b, t, v] of c.slopes) {
    if (a > last) pts.push([a, h]);
    h += (t === 'up' ? 1 : -1) * (v / 10000) * (b - a);
    pts.push([b, h]); last = b;
  }
  pts.push([D, h]);
  const maxAbs = Math.max(1e-9, ...pts.map(p => Math.abs(p[1])));
  const yTop = hh => 50 - (hh / maxAbs) * 12;
  const prof = `M${X(0)},88 ` + pts.map(([d, hh]) => `L${X(d).toFixed(1)},${yTop(hh).toFixed(1)}`).join(' ') + ` L${X(D)},88 Z`;
  let s = `<svg viewBox="0 0 ${MAP_W} 150" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="코스 구조">
    <defs><clipPath id="profClip"><path d="${prof}"/></clipPath></defs>
    <rect x="${X(0)}" y="30" width="${X(D) - X(0)}" height="58" rx="6" fill="#d9dde3"/>`;
  for (let i = 0; i < 4; i++) {
    s += `<rect x="${X(bounds[i])}" y="20" width="${X(bounds[i + 1]) - X(bounds[i])}" height="70" fill="${PHASES[i][1]}" clip-path="url(#profClip)"/>`;
  }
  for (const [a, b, t] of c.slopes) {
    if (X(b) - X(a) < 60 || (X(a) + X(b)) / 2 < MX0 + 40 || (X(a) + X(b)) / 2 > MX1 - 40) continue; // 좁거나 S/G와 겹치면 생략
    s += `<text x="${(X(a) + X(b)) / 2}" y="80" font-size="11" text-anchor="middle" fill="rgba(255,255,255,.95)" font-weight="700">${t === 'up' ? '▲오르막' : '▼내리막'}</text>`;
  }
  // 페이즈 경계선과 라벨
  for (let i = 1; i < 4; i++) s += `<line x1="${X(bounds[i])}" y1="22" x2="${X(bounds[i])}" y2="88" stroke="#fff" stroke-width="2"/>`;
  for (let i = 0; i < 4; i++) {
    const cx = (X(bounds[i]) + X(bounds[i + 1])) / 2;
    s += pill(cx, 14, PHASES[i][0], PHASES[i][1], '#fff');
  }
  for (let i = 1; i < 4; i++) s += pill(X(bounds[i]), 14, String(Math.round(bounds[i])), '#fff', '#6b4a2b', true);
  // 코너·직선 구간
  const secs = courseSections(c);
  const fill = { straight: '#9be22d', corner: '#34c25a', gap: '#cfeeaa' };
  for (const sc of secs) {
    const w = X(sc.b) - X(sc.a);
    s += `<rect x="${X(sc.a)}" y="92" width="${w}" height="34" fill="${fill[sc.kind]}" stroke="#fff" stroke-width="2"/>`;
    if (w > 34) s += `<text x="${X(sc.a) + w / 2}" y="114" font-size="${w > 70 ? 15 : 12}" font-weight="700" text-anchor="middle" fill="#fff" stroke="rgba(0,80,20,.35)" stroke-width="2" paint-order="stroke">${sc.label}</text>`;
  }
  // 구간 경계 거리: 겹치면 아래쪽으로
  let prevTop = -999;
  for (const sc of secs.slice(1)) {
    const x = X(sc.a);
    if (x - prevTop > 52) { s += pill(x, 92, String(sc.a), '#fff', '#6b4a2b', true); prevTop = x; }
    else s += pill(x, 138, String(sc.a), '#fff', '#6b4a2b', true);
  }
  s += circle(X(0), 92, 'S', '#2b9af3') + circle(X(D), 92, 'G', '#e94a8f');
  return s + '</svg>';
}
function pill(x, y, text, bg, fg, border) {
  const w = text.length * 8.5 + 16;
  return `<g><rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10" fill="${bg}" ${border ? 'stroke="#d8cfc4"' : ''}/>
    <text x="${x}" y="${y + 4.5}" font-size="13" font-weight="700" text-anchor="middle" fill="${fg}">${text}</text></g>`;
}
function circle(x, y, t, color) {
  return `<g><circle cx="${x}" cy="${y}" r="12" fill="${color}" stroke="#fff" stroke-width="3"/>
    <text x="${x}" y="${y + 5}" font-size="14" font-weight="800" text-anchor="middle" fill="#fff">${t}</text></g>`;
}

function renderCourse() {
  const c = courseById.get(state.courseId);
  const rot = c.rotation === 1 ? '우(시계)' : c.rotation === 2 ? '좌(반시계)' : '';
  $('courseTitle').textContent = `${c.track} ${c.surface} ${c.dist}m${laneTxt(c)} (${c.dtypeName}) ${rot}`;
  $('courseMeta').textContent = `코너 ${c.corners} · 직선 ${c.straights}` + (c.lastStraight ? ` · 최종 직선 ${c.lastStraight}m` : '');
  const img = c.img || c.trackImg;
  $('courseImg').innerHTML = img
    ? `<a href="${IMG_COURSE}${encodeURIComponent(img)}" target="_blank" rel="noopener"><img src="${IMG_COURSE}${encodeURIComponent(img)}" alt="${esc(c.track)} 코스 평면도"></a>
       <figcaption>${c.img ? '코스 평면도' : '경기장 전체도 (이 거리 전용 평면도는 자료에 없음)'} · 클릭하면 크게 보기</figcaption>`
    : '<div class="noimg">이 경기장의 평면도가 자료에 없습니다.</div>';
  $('courseMap').innerHTML = `<div class="map-row"><div class="map-side"><b>${c.dist}m${laneTxt(c)}</b><span>${c.surface} · ${rot || '-'}</span></div><div>${courseSvg(c)}</div></div>`;
  loadPos(c.id);
  renderActRows();
}

function loadPos(cid) {
  if ((window.POS || {})[cid] || document.getElementById('pos-' + cid)) return;
  const sc = document.createElement('script');
  sc.id = 'pos-' + cid;
  sc.src = `data/pos/${cid}.js`;
  if (window.EVO) {
    const se = document.createElement('script');
    se.src = `data/evo/${cid}.js`;
    se.onload = () => { if (state.courseId === cid) { renderActRows(); if (!$('tabRace').hidden) renderRanking(); } };
    document.head.appendChild(se);
  }
  sc.onload = () => { if (state.courseId === cid) { renderActRows(); if (!$('tabRace').hidden) renderRanking(); } };   // 지연발동 표시도 발동 위치를 쓴다
  document.head.appendChild(sc);
}
/** 이 코스의 발동 위치 표. 진화 스킬은 따로 받은 파일을 쓴다 */
const posOf = s => ((s && s.kind === 'evo' ? window.EVOPOS : window.POS) || {})[state.courseId];
// 초록 패시브 능력치 [스피드, 스태미나, 파워, 근성, 지능]
const STAT_NAME = ['스피드', '스태미나', '파워', '근성', '지능'];
// 효과 한 덩어리 [목표속도, 현재속도, 가속, 지속, 스퍼트 가속] → 글
function effOne(e) {
  const [tv, cv, ac, dur, sa] = e;
  const n = x => (x < 0 ? '−' : '+') + Math.abs(+x.toFixed(3));   // 음수 = 속도를 떨어트리는 단계(일장일이 등)
  return [tv ? `목표속도 ${n(tv)}` : '', cv ? `현재속도 ${n(cv)}` : '', ac ? `가속 ${n(ac)}` : '',
    sa ? `스퍼트 가속 ${n(sa)}` : '', dur ? (dur >= 100 ? '골인까지' : `${dur}s`) : ''].filter(Boolean).join(' · ');
}

// 이 코스·각질에서 실제로 쓰이는 효과 블록들(발동 순서대로).
// 고유·계승 스킬은 블록마다 조건·효과가 달라(예: 단거리·마일이면 강화) 계산 때 고른 블록(POS.v)을 따른다.
// '+'가 붙은 블록은 추가 효과(예: 마일/중거리라면 +0.05)까지 적용. 이 코스에서 발동하지 않으면 기본 사슬.
function skillBlocks(s) {
  if (!s.fx) return [[s.tv, s.cv, s.ac, s.dur, s.sa || 0]];
  const has = f => f[0] || f[1] || f[2] || f[4];
  if (s.mix) return [s.fx[skillPos(s.id, 'e') ? 0 : 1].slice(0, 5)];
  const all = posOf(s);
  const v = all && all.v && all.v[s.id];
  const sel = Array.isArray(v) ? v[state.style - 1] : v;
  let picks;
  if (sel) picks = sel.split(',').map(t => [parseInt(t, 10), t.endsWith('+')]);
  else {
    picks = [];
    let i = s.fx.findIndex(f => !f[5] && has(f));
    while (i >= 0) {
      picks.push([i, false]);
      const cur = i;
      i = s.fx.findIndex(f => f[5] === cur + 1 && has(f));
    }
  }
  return picks.map(([i, plus]) => {
    const f = s.fx[i];
    return f.slice(0, 5).map((x, k) => (plus && f[6] && k < 3) ? x + f[6][k] : x);
  }).filter(has);
}

function effText(s) {
  const stat = p => p.map((v, i) => v ? `${STAT_NAME[i]} ${v > 0 ? '+' : ''}${v}` : '').filter(Boolean).join(' · ');
  const dl = s.delay ? ` · 출발 지연 ${s.delay > 0 ? '감소' : '증가'}` : '';
  if (s.cat === 'pas') return stat(s.pas) + (s.pas2 ? ` (코스에 따라 ${stat(s.pas2)})` : '') + dl + ' (상시)';
  if (s.mix) return `강화 ${effOne(s.fx[0])} / 기본 ${effOne(s.fx[1])}`;
  // 여러 번 발동하는 스킬은 효과도 발동 순서대로 ' / '로 이어서
  return (s.stat ? stat(s.stat) + ' (상시) / ' : '') + (skillBlocks(s).map(effOne).join(' / ') || effOne([s.tv, s.cv, s.ac, s.dur, s.sa || 0])) + dl;
}

// 가속 스킬이 늘 같은 지점에서 발동(위치가 한 점)하는데 그 지점이 종반 시작(코스 2/3)보다 뒤면 'n m 지연발동'.
// 가속은 종반 진입 직후(전력 스퍼트 시작)에 써야 가장 이득이 크므로 얼마나 늦게 터지는지를 보여 준다. 무작위 발동은 표시하지 않는다.
function lateDelayTag(s) {
  // 이 코스에서 실제로 쓰이는 첫 발동 블록이 가속이어야 한다(스칼렛 릴리의 고양처럼 가속 블록은 '충동' 발동이 필요해 못 쓰고
  // 남은 300m 속도 블록만 발동하는 스킬은 제외)
  if (s.cat !== 'acc') return '';
  const b0 = skillBlocks(s)[0];
  if (!b0 || !(b0[2] > 0 || b0[4] > 0)) return '';
  const p = skillPos(s.id);
  if (!p || p.length !== 1 || p[0][0] !== p[0][1]) return '';
  const D = courseById.get(state.courseId).dist, late = D * 2 / 3;
  const m = Math.round(p[0][0] - late);
  if (m < 10) return '';
  return `<span class="tag delay" title="종반 시작(${Math.round(late)}m)보다 ${m}m 뒤인 ${p[0][0]}m 지점에서 발동">${m}m 지연발동</span>`;
}

function skillPos(sid, nth = 1) {   // nth: 1·2·3회째, 'e' = 강화된 채 발동한 위치(구간 강화 스킬)
  const all = posOf(SKILLS[sid]);
  if (!all) return undefined;           // 아직 불러오는 중
  // {d: 분포 표, s: {스킬ID: 번호 | [도주,선행,선입,추입 번호]}, s2: 2회째 발동, s3: 3회째 발동(같은 모양)}
  const r = (nth === 1 ? all.s : all[nth === 'e' ? 'e' : 's' + nth] || {})[sid];
  if (r === undefined) return null;     // 이 코스에서 발동하지 않음
  const i = Array.isArray(r) ? r[state.style - 1] : r;
  return i === null || i === undefined ? null : all.d[i];
}

function renderActRows() {
  if ($('tabRace').hidden) return;
  const c = courseById.get(state.courseId);
  const D = c.dist;
  const gains = currentGains();
  const ids = [...state.cart];
  const showPreview = state.preview !== null && !ids.includes(state.preview);
  if (showPreview) ids.unshift(state.preview);
  if (!ids.length) { $('actRows').innerHTML = '<div class="empty-msg">아래 랭킹에서 스킬을 담거나 마우스를 올리면 발동 위치가 여기 표시됩니다.</div>'; return; }
  // 미리보기 줄 자리는 항상 남겨 둔다: 마우스를 올릴 때마다 줄이 생겼다 없어지면 랭킹이 위아래로 밀려
  // 마우스 아래 스킬이 바뀌고 → 다시 그려지는 일이 반복되어 화면이 깜박인다.
  const placeholder = showPreview ? '' : `<div class="act-row preview placeholder">
      <div class="an">미리보기<small>랭킹에 마우스를 올리면 표시</small></div><div class="at"></div></div>`;
  const grid = [D / 6, D * 2 / 3, D * 5 / 6].map(d => `<span class="grid-line" style="left:${pct(d, D)}%"></span>`).join('');
  $('actRows').innerHTML = ids.map(sid => {
    const s = SKILLS[sid]; if (!s) return '';
    const g = gains.get(sid);
    const segs = skillPos(sid);
    let body;
    if (segs === undefined) body = '<span class="none">불러오는 중…</span>';
    else if (s.cat === 'pas' && segs && segs.length) body = `<span class="info">상시 · 레이스 내내 ${esc(effText(s).replace(' (상시)', ''))}</span><span class="bar" style="left:0;width:100%;opacity:.35"></span>`;
    else if (!segs || !segs.length) body = `<span class="none">이 코스·${STYLE_NAME[state.style]}에서는 발동 조건을 만족하지 않음</span>`;
    else {
      const lo = Math.min(...segs.map(x => x[0]));
      const point = segs.length === 1 && segs[0][0] === segs[0][1];
      const where = point ? `발동 ${Math.round(segs[0][0] / D * 100)}%지점 (${segs[0][0]}m)`
        : `발동 ${Math.round(lo / D * 100)}%지점 – ${Math.round(Math.max(...segs.map(x => x[1])) / D * 100)}%지점`;
      const mkBars = (list, dur, cls, label) => {
        if (!list || !list.length) return '';
        const mp = Math.max(...list.map(x => x[2]));
        return list.map(([a, b, p]) => {
          const e = a === b ? Math.min(D, a + dur * D / 1000 * baseSpeed(D)) : b;
          const op = a === b ? 1 : 0.35 + 0.65 * (p / mp);
          return `<span class="bar${a === b ? ' point' : ''}${cls}" style="left:${pct(a, D)}%;width:${Math.max(0.4, pct(e, D) - pct(a, D))}%;opacity:${op.toFixed(2)}"
            title="${label}${a}m${a === b ? '' : '–' + b + 'm'} · ${Math.round(p * 100)}%"></span>`;
        }).join('');
      };
      // 레이스 중 여러 번 발동하는 스킬: 2회째(파랑)·3회째(초록) 발동 위치를 다른 색으로
      const blocks = skillBlocks(s);
      const more = [2, 3].map(n => [n, skillPos(sid, n)]).filter(([, l]) => l && l.length);
      const whereN = more.map(([n, l]) => {
        const pt = l.length === 1 && l[0][0] === l[0][1];
        const d = (blocks[n - 1] || [])[3];
        return `<i class="w${n}">${n}회째 ${pt ? Math.round(l[0][0] / D * 100) + '%지점' : Math.round(Math.min(...l.map(x => x[0])) / D * 100) + '%지점–'}${d ? ' · ' + (d * D / 1000).toFixed(1) + '초' : ''}</i>`;
      }).join('');
      const T1 = ((blocks[0] || [])[3] || s.dur) * D / 1000;
      const bars = mkBars(segs, (blocks[0] || [])[3] || s.dur, '', more.length ? '1회째 ' : '') +
        more.map(([n, l]) => mkBars(l, (blocks[n - 1] || [])[3] || s.dur, n === 2 ? ' second' : ' third', n + '회째 ')).join('');
      // 구간 강화 스킬: 강화된 채 발동한 몫을 같은 막대 위에 분홍색으로 겹친다(높이 = 그 구간에서 강화된 비율)
      const enh = s.mix && skillPos(sid, 'e');
      let enhBars = '', enhTxt = '';
      if (enh && enh.length) {
        enhBars = enh.map(([a, b, p]) => {
          const all = segs.find(x => x[0] === a && x[1] === b), r = all ? Math.min(1, p / all[2]) : 1;
          return `<span class="bar enh" style="left:${pct(a, D)}%;width:${Math.max(0.4, pct(b, D) - pct(a, D))}%;height:${(9 * r).toFixed(1)}px"
            title="강화 발동 ${a}m–${b}m · ${Math.round(p * 100)}%"></span>`;
        }).join('');
        enhTxt = `<i class="we">강화 발동 ${Math.min(100, Math.round(enh.reduce((x, y) => x + y[2], 0) * 100))}%</i>`;
      } else if (s.mix) enhTxt = '<i class="we off">이 코스·' + STYLE_NAME[state.style] + '에서는 강화 없음</i>';
      body = `<span class="info">${more.length ? '1회째 ' : ''}${where}<b>${T1.toFixed(1)}초 지속</b>${whereN}${enhTxt}</span>${bars}${enhBars}`;
    }
    return `<div class="act-row${showPreview && sid === state.preview ? ' preview' : ''}">
      <div class="an bg-${s.rarity}">${esc(s.name)}<small>${g !== undefined ? fmt(g) + ' 마신' : '—'}${showPreview && sid === state.preview ? ' · 미리보기' : ''}</small></div>
      <div class="at">${grid}${body}</div>
    </div>`;
  }).join('') + placeholder;
}

// ---------------------------------------------------------------- ④ 청사진
// 배치(1920×1100 기준 좌표, 구상1): 가운데 육성마, 왼쪽 위 부모 1 가지와 오른쪽 아래 부모 2 가지는 가운데 원 중심에 대해 점대칭.
const BP_W = 1920, BP_H = 1100;
const BP_GEO = (() => {
  const g = {
    c: { x: 960, y: 550, r: 150 },
    p1: { x: 750, y: 200, r: 100, box: { x: 200, y: 430, w: 580, h: 350 } },   // 부모 박스는 조부모보다 크게
    g11: { x: 540, y: 105, r: 70, box: { x: 24, y: 16, w: 416, h: 190 } },
    g12: { x: 540, y: 285, r: 70, box: { x: 24, y: 216, w: 416, h: 190 } },
  };
  const mirror = o => ({ x: BP_W - o.x, y: BP_H - o.y, r: o.r, box: o.box && { x: BP_W - o.box.x - o.box.w, y: BP_H - o.box.y - o.box.h, w: o.box.w, h: o.box.h } });
  g.p2 = mirror(g.p1); g.g21 = mirror(g.g11); g.g22 = mirror(g.g12);
  return g;
})();
const BP_EDGES = [['c', 'p1'], ['c', 'p2'], ['p1', 'g11'], ['p1', 'g12'], ['p2', 'g21'], ['p2', 'g22']];
const BP_PARENTS = { c: ['p1', 'p2'], p1: ['g11', 'g12'], p2: ['g21', 'g22'] };
// 같은 트리 안(부모-자식, 같은 부모를 둔 두 자리)에는 같은 캐릭터(의상 무관)를 둘 수 없다. 다른 가지끼리는 가능
//   예) 부모1·부모2 ✕, 조부모2-1·2-2 ✕, 부모1·조부모1-1 ✕, 조부모1-1·조부모2-1 ○
const BP_CONFLICT = { c: ['p1', 'p2'], p1: ['c', 'p2', 'g11', 'g12'], p2: ['c', 'p1', 'g21', 'g22'],
  g11: ['p1', 'g12'], g12: ['p1', 'g11'], g21: ['p2', 'g22'], g22: ['p2', 'g21'] };
/** k 자리에 umaId를 두면 겹치는 자리 키(없으면 null) */
function bpConflict(k, umaId) {
  const u = UMA_BY_ID.get(umaId) || UMA_BY_ID.get(Number(umaId)); if (!u) return null;
  return BP_CONFLICT[k].find(o => { const ou = UMA_BY_ID.get(state.bp[o].uma); return ou && ou.chara === u.chara; }) || null;
}
const umaImg = u => (u && u.img ? `<img src="${IMG_ROOT}${u.img}" alt="" loading="lazy">` : '');
const bpDeckCards = key => state.bp[key].deck.filter(Boolean).map(d => ({ ...d, card: CARD_BY_ID.get(d.id) }));
function bpDeckSkillMap(key) {
  const m = new Map();
  for (const d of bpDeckCards(key)) {
    for (const s of d.card.hint) pushMap(m, s, { card: d.card, event: false });
    for (const s of d.card.event) pushMap(m, s, { card: d.card, event: true });
  }
  return m;
}
const pctX = v => (v / BP_W * 100).toFixed(3) + '%';
const pctY = v => (v / BP_H * 100).toFixed(3) + '%';

/* ---- 캐릭터 대표색: 이미지에서 채도 높은 색(머리·옷)을 골라 테두리·연결선·박스 강조에 쓴다 */
const UMA_COLOR = new Map();   // id → [주색, 보조색] | null(계산 중)
const UMA_DEFAULT_COLOR = ['hsl(220 70% 55%)', 'hsl(250 70% 62%)'];
const umaPair = h => (h === null || h === undefined ? UMA_DEFAULT_COLOR : [`hsl(${h} 72% 52%)`, `hsl(${(h + 35) % 360} 80% 64%)`]);
/** 이미지 → 대표 색상(hue) 또는 null. 캔버스 읽기가 막히면(file:// 로 연 경우 등) 예외 */
function hueOfImage(img) {
  const N = 40, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, N, N);
  const px = ctx.getImageData(0, 0, N, N).data;
  const bins = Array.from({ length: 24 }, () => ({ w: 0, x: 0, y: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 0.08 || l < 0.12 || l > 0.82) continue;            // 무채색·검정·피부/흰 배경 제외
    const sat = d / (1 - Math.abs(2 * l - 1));
    if (sat < 0.3) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    // 피부·갈색 머리(주황 계열 중·저채도)는 대부분의 캐릭터에 공통이라 가중치를 낮춰 옷·머리색이 이기게 한다
    const skin = h >= 12 && h <= 45 && sat < 0.75;
    const bin = bins[Math.floor(h / 15)], w = sat * sat * (skin ? 0.25 : 1);
    bin.w += w; bin.x += Math.cos(h * Math.PI / 180) * w; bin.y += Math.sin(h * Math.PI / 180) * w;
  }
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
  return best.w > 0 ? Math.round((Math.atan2(best.y, best.x) * 180 / Math.PI + 360) % 360) : null;
}
/** 대표색: 미리 계산해 둔 data/uma_colors.js(UMA_HUE)를 먼저 쓰고, 없으면 그 자리에서 이미지를 분석 */
function umaColor(u, done) {
  if (UMA_COLOR.has(u.id)) return UMA_COLOR.get(u.id);
  const pre = window.UMA_HUE || {};
  if (u.id in pre) { const c = umaPair(pre[u.id]); UMA_COLOR.set(u.id, c); return c; }
  UMA_COLOR.set(u.id, null);
  const img = new Image();
  img.onload = () => {
    let c = UMA_DEFAULT_COLOR;
    try { c = umaPair(hueOfImage(img)); } catch (e) { /* 캔버스 읽기 차단 → 기본색 */ }
    UMA_COLOR.set(u.id, c); done();
  };
  img.onerror = () => UMA_COLOR.set(u.id, UMA_DEFAULT_COLOR);
  img.src = IMG_ROOT + u.img;
  return null;
}
/** data-uc="우마 id" 요소에 --uc, --uc2 를 칠한다(이미지 분석이 끝나면 다시 칠함) */
function paintUmaColors() {
  document.querySelectorAll('[data-uc]').forEach(el => {
    const u = UMA_BY_ID.get(el.dataset.uc) || UMA_BY_ID.get(Number(el.dataset.uc));
    const c = u && u.img ? umaColor(u, paintUmaColors) : null;
    if (c) { el.style.setProperty('--uc', c[0]); el.style.setProperty('--uc2', c[1]); }
    else if (!u) { el.style.removeProperty('--uc'); el.style.removeProperty('--uc2'); }
  });
}

function renderBp() {
  if (!$('tabBp') || $('tabBp').hidden) { if (state.bpOpen) renderBpModal(); return; }
  // 연결선은 아랫세대(부모·조부모) 쪽 캐릭터 색으로
  $('bpLines').innerHTML = BP_EDGES.map(([a, b]) => {
    const on = state.bp[a].uma && state.bp[b].uma;
    return `<line class="${on ? 'on' : ''}"${state.bp[b].uma ? ` data-uc="${state.bp[b].uma}"` : ''} x1="${BP_GEO[a].x}" y1="${BP_GEO[a].y}" x2="${BP_GEO[b].x}" y2="${BP_GEO[b].y}"/>`;
  }).join('');
  $('bpNodes').innerHTML = BP_KEYS.map(k => {
    const g = BP_GEO[k], n = state.bp[k], u = UMA_BY_ID.get(n.uma);
    const dup = u && bpConflict(k, u.id);
    const node = `<div class="bp-node ${k}${u ? ' filled' : ''}${dup ? ' dup' : ''}"${dup ? ` title="${BP_NAME[dup]}과 같은 캐릭터 — 같은 트리 안에는 둘 수 없습니다"` : ''} data-node="${k}"${u ? ` data-uc="${u.id}"` : ''} style="left:${pctX(g.x - g.r)};top:${pctY(g.y - g.r)};width:${pctX(2 * g.r)}">
      <div class="ring"><div class="circ">${u ? umaImg(u) : '<span class="plus">＋</span>'}</div></div>
      <div class="lbl"><span class="role">${BP_NAME[k]}</span><b>${u ? esc(u.name) : '선택하기'}</b>${u ? `<span class="ttl">${esc(u.title)}</span>` : ''}</div>
    </div>`;
    return node + (g.box ? bpBox(k, g.box) : '');
  }).join('');
  $('bpCartCount').textContent = state.cart.length || '';
  $('bpCartBtn').classList.toggle('on', state.bpCart);
  $('bpDrawer').hidden = !state.bpCart;
  if (state.bpOpen) renderBpModal();
  renderBpAff();
  if (typeof bpOv !== 'undefined' && bpOv && !bpOvBusy) renderOverview();   // 펼친 상태에서 내용이 바뀌면 그대로 다시 그림
  paintUmaColors();
  fitBpBoxes();
}

// 청사진 인자 칩의 마신 숫자 켜기/끄기 (끄면 칩이 짧아져 박스에 더 많이 들어간다)
function bpGainApply() {
  const off = localStorage.getItem('spk-bpgain') === '0';
  document.body.classList.toggle('bp-nogain', off);
  $('bpGainBtn').classList.toggle('off', off);
  $('bpGainBtn').setAttribute('aria-pressed', String(!off));
  $('bpGainBtn').title = `인자 칩 옆의 마신 숫자 표시 — 지금 ${off ? '꺼짐' : '켜짐'} (눌러서 ${off ? '켜기' : '끄기'})`;
}
$('bpGainBtn').addEventListener('click', e => {
  e.stopPropagation();   // 펼친 화면이 닫히지 않게
  localStorage.setItem('spk-bpgain', localStorage.getItem('spk-bpgain') === '0' ? '1' : '0');
  bpGainApply(); fitBpBoxes();
});
bpGainApply();

/** 박스에 다 안 들어가는 스킬 칩은 뒤에서부터 숨기고 '외 총 N개'로 줄인다(인자 줄 먼저, 다음 조부모 계승 줄) */
function fitBpBoxes() {
  for (const box of document.querySelectorAll('#bpNodes .bp-box:not(.expanded)')) {
    const rows = [...box.querySelectorAll('.bx-row[data-fit]')].sort((a, b) => a.dataset.fit - b.dataset.fit);
    for (const r of rows) {
      r.querySelectorAll('.fchip').forEach(c => { c.style.display = ''; });
      r.querySelector('.bx-more')?.remove();
    }
    const over = () => box.scrollHeight > box.clientHeight + 1;
    for (const r of rows) {
      if (!over()) break;
      const chips = [...r.querySelectorAll('.fchip:not(.red):not(.wht):not(.grn)')];
      if (!chips.length) continue;
      const more = document.createElement('span');
      more.className = 'bx-more';
      r.appendChild(more);
      let shown = chips.length;
      while (over() && shown > 0) {
        chips[--shown].style.display = 'none';
        more.textContent = shown ? `외 총 ${chips.length}개` : `총 ${chips.length}개`;
        more.title = chips.slice(shown).map(c => c.textContent.trim()).join(', ');
      }
      if (shown === chips.length) more.remove();
    }
  }
}
if (window.ResizeObserver) new ResizeObserver(() => { if (!$('tabBp').hidden) fitBpBoxes(); }).observe($('bpStage'));

// 박스에 마우스를 잠시(0.45초) 올려 두면 아래로 펼쳐 '외 총 N개'로 줄였던 칩을 모두 보여 준다. 벗어나면 다시 접는다
const BP_EXPAND_DELAY = 450;
let bpExpandTimer = null;
// 높이를 지금 높이 → 다 펼친 높이로 서서히 늘린다(height: auto는 전환 효과가 안 되므로 px로 재서 넣는다)
function expandBpBox(box) {
  if (!box.isConnected) return;
  const collapsing = box.classList.contains('collapsing');
  if (!collapsing && !box.querySelector('.bx-more')) return;   // 줄인 칩이 없으면 펼칠 필요 없음
  if (!box.dataset.hcss) box.dataset.hcss = box.style.height;   // 원래 높이(무대 비율 %)
  const from = box.offsetHeight;
  box.classList.remove('collapsing');
  box.classList.add('expanded');
  box.querySelectorAll('.fchip').forEach(c => { c.style.display = ''; });
  box.querySelectorAll('.bx-more').forEach(m => m.remove());
  box.style.transition = 'none';
  box.style.height = 'auto';
  const to = box.offsetHeight;
  box.style.height = from + 'px';
  void box.offsetHeight;          // 시작 높이를 확정시킨 뒤 전환 효과를 켠다
  box.style.transition = '';
  box.style.height = to + 'px';
  // 무대 아래로 넘치면 넘친 만큼 위로 올린다(오른쪽 아래 조부모 박스 등). offsetTop은 transform을 뺀 원래 위치
  const H = $('bpStage').clientHeight;
  const over = box.offsetTop + to - (H - 8);
  box.style.transform = over > 0 ? `translateY(${-Math.min(over, box.offsetTop - 8)}px)` : '';
}
// 원래 높이로 서서히 줄인 뒤, 다 줄어들면 칩을 다시 '외 총 N개'로 정리한다
function collapseBpBox(box) {
  if (!box.classList.contains('expanded') || box.classList.contains('collapsing')) return;
  box.classList.add('collapsing');
  box.style.height = box.offsetHeight + 'px';
  void box.offsetHeight;
  box.style.height = box.dataset.hcss;
  box.style.transform = '';
  const done = e => {
    if (e && (e.target !== box || e.propertyName !== 'height')) return;
    box.removeEventListener('transitionend', done);
    clearTimeout(box._collapseT);
    if (!box.classList.contains('collapsing')) return;          // 그 사이 다시 펼쳐짐
    box.classList.remove('collapsing', 'expanded');
    fitBpBoxes();
  };
  box.addEventListener('transitionend', done);
  box._collapseT = setTimeout(done, 450);                        // 전환 이벤트가 안 오는 경우 대비
}
$('bpNodes').addEventListener('mouseover', e => {
  const box = e.target.closest('.bp-box'); if (!box || box.contains(e.relatedTarget)) return;
  clearTimeout(bpExpandTimer);
  bpExpandTimer = setTimeout(() => expandBpBox(box), BP_EXPAND_DELAY);
});
$('bpNodes').addEventListener('mouseout', e => {
  const box = e.target.closest('.bp-box'); if (!box || box.contains(e.relatedTarget)) return;
  clearTimeout(bpExpandTimer);
  collapseBpBox(box);
});

// ---- 상성: 같은 상성 그룹(succession_relation)에 함께 든 캐릭터끼리 그 그룹의 점수를 더한다.
// 총점 = 육성마·부모1 + 육성마·부모2 + 부모1·부모2 + Σ(육성마·부모·그 부모의 조부모 셋이 함께 든 그룹). ◎ 151 이상 · ○ 51 이상
const REL = window.RELATIONS || { pt: {}, mem: {} };
const REL_SETS = new Map(Object.entries(REL.mem).map(([c, ts]) => [Number(c), new Set(ts)]));
function relPts(...charas) {
  if (charas.some(c => !c)) return 0;
  const [first, ...rest] = charas.map(c => REL_SETS.get(c) || new Set());
  let sum = 0;
  for (const t of first) if (rest.every(s => s.has(t))) sum += REL.pt[t] || 0;
  return sum;
}
const bpChara = k => (UMA_BY_ID.get(state.bp[k].uma) || {}).chara || null;
function bpAffinity() {
  const c = bpChara('c');
  const branch = (p, gs) => (c && bpChara(p) ? relPts(c, bpChara(p)) + gs.reduce((t, g) => t + relPts(c, bpChara(p), bpChara(g)), 0) : 0);
  const b1 = branch('p1', ['g11', 'g12']), b2 = branch('p2', ['g21', 'g22']);
  const pp = relPts(bpChara('p1'), bpChara('p2'));
  return { b1, b2, pp, total: b1 + b2 + pp, ready: !!(c && (bpChara('p1') || bpChara('p2'))) };
}
const affMark = n => (n >= 151 ? '◎' : n >= 51 ? '○' : '△');
function renderBpAff() {
  const a = bpAffinity(), el = $('bpAff');
  if (!a.ready) { el.innerHTML = '<span class="lbl">상성</span><span class="muted">육성마와 부모를 고르면 계산합니다</span>'; el.className = 'bp-aff'; return; }
  el.className = 'bp-aff on m' + (a.total >= 151 ? 3 : a.total >= 51 ? 2 : 1);
  el.innerHTML = `<span class="lbl">상성</span><b class="mk">${affMark(a.total)}</b><b class="pt">${a.total}</b>
    <span class="br" title="육성마·부모 1 + 육성마·부모 1·조부모 1-1/1-2">부모 1 가지 <b>${a.b1}</b></span>
    <span class="br" title="육성마·부모 2 + 육성마·부모 2·조부모 2-1/2-2">부모 2 가지 <b>${a.b2}</b></span>
    <span class="br" title="부모 1·부모 2">부모끼리 <b>${a.pp}</b></span>`;
}

/** 부모·조부모 박스: 이름, 스킬 인자, 편성 카드(계략) */
function bpBox(k, b) {
  const n = state.bp[k], u = UMA_BY_ID.get(n.uma);
  const gains = currentGains();
  const chips = n.fac.map(sid => {
    const s = SKILLS[sid]; const g = gains.get(sid);
    return `<span class="fchip ${s.kind === 'inherit' ? 'inherit' : s.rarity}" title="${esc(s.desc)}">${esc(s.name)}${g !== undefined ? ` <b>${fmt(g)}</b>` : ''}</span>`;
  }).join('');
  const redChip = (n.wht && k !== 'c' ? `<span class="fchip wht" title="청인자">${whtText(n.wht)}</span>` : '')
    + (n.red && k !== 'c' ? `<span class="fchip red" title="적인자">${redText(n.red)}</span>` : '')
    + (n.grn && k !== 'c' && grnSkill(k) ? `<span class="fchip grn" title="녹인자 — ${esc(grnSkill(k).desc)}">${esc(grnSkill(k).name)} ${'★'.repeat(n.grn.star)}</span>` : '')
    + (k !== 'c' ? n.ext.map(x => { const f = EXT_BY_KEY.get(x); return `<span class="fchip ext ${f.kind}" title="${f.grp} — ${esc(f.desc)}">${esc(f.name)}</span>`; }).join('') : '');
  const cards = n.deck.map(d => {
    const c = d && CARD_BY_ID.get(d.id);
    return c && c.img ? `<img src="${IMG_CARD}${c.img}" title="${esc(c.name)} ${esc(c.title)} · ${d.lb}돌" alt="">` : '<span class="e"></span>';
  }).join('');
  const dsk = bpDeckSkillMap(k);
  // 계승 스킬: 이 우마무스메의 것 + (부모라면) 같은 가지 조부모의 것
  const inhChip = (key, own) => {
    const uu = UMA_BY_ID.get(state.bp[key].uma);
    const sid = uu && uu.inh && bpInhSid(uu.inh, key === 'p1' || key === 'p2');
    const s = sid && SKILLS[sid]; if (!s) return '';
    const g = gains.get(sid);
    return `<span class="fchip inherit${s.evo ? ' evo' : ''}" title="${esc(BP_NAME[key])} ${esc(uu.name)}의 계승 스킬${s.evo ? ' (부모라서 진화)' : ''} — ${esc(s.desc)}">${own ? '' : `<i>${esc(uu.name)}</i> `}${esc(s.name)}${g !== undefined ? ` <b>${fmt(g)}</b>` : ''}</span>`;
  };
  const inhOwn = inhChip(k, true);
  const inhGp = (BP_PARENTS[k] || []).map(x => inhChip(x, false)).join('');
  return `<div class="bp-box${u ? ' filled' : ''}" data-node="${k}"${u ? ` data-uc="${u.id}"` : ''} style="left:${pctX(b.x)};top:${pctY(b.y)};width:${pctX(b.w)};height:${pctY(b.h)}">
    <div class="bx-head"><span class="role">${BP_NAME[k]}</span><b>${u ? esc(u.name) : '미선택'}</b>${u ? `<span class="muted">${esc(u.title)}</span>` : ''}${(k === 'p1' || k === 'p2') && u && bpChara('c') ? (a => `<span class="aff" title="이 가지의 상성 (육성마·${BP_NAME[k]} + 조부모 포함)">상성 ${a[k === 'p1' ? 'b1' : 'b2']}</span>`)(bpAffinity()) : ''}<span class="go">상세 ›</span></div>
    <div class="bx-row"><span class="k">계승</span>${inhOwn || '<span class="empty-note">—</span>'}</div>
    ${BP_PARENTS[k] ? `<div class="bx-row" data-fit="2"><span class="k">조부모 계승</span>${inhGp || '<span class="empty-note">조부모 미선택</span>'}</div>` : ''}
    <div class="bx-row" data-fit="1"><span class="k">인자</span>${redChip}${chips || (redChip ? '' : '<span class="empty-note">없음</span>')}</div>
    <div class="bx-row"><span class="k">편성</span><span class="mini-cards">${cards}</span>${dsk.size ? `<span class="k">스킬 ${dsk.size}</span>` : ''}</div>
  </div>`;
}

// ---- 드래그 앤 드롭: 부모·조부모 원(캐릭터 그림)을 끌어 다른 자리(원 또는 박스)에 놓으면 두 자리를 통째로 맞바꾼다
// (우마무스메·편성·인자·녹인자 모두 함께). 빈 자리에 놓으면 그 자리로 옮긴다. 육성마 자리는 대상이 아니다.
let bpDrag = null, bpDragJustEnded = false;
function bpDropTarget(x, y, from) {
  const el = document.elementFromPoint(x, y);
  const t = el && el.closest('#bpNodes [data-node]');
  const k = t && t.dataset.node;
  return k && BP_SLOTS.includes(k) && k !== from ? k : null;
}
function bpDragMark(k) {
  document.querySelectorAll('#bpNodes .drop-on').forEach(n => n.classList.remove('drop-on'));
  if (k) document.querySelectorAll(`#bpNodes [data-node="${k}"]`).forEach(n => n.classList.add('drop-on'));
}
$('bpNodes').addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const node = e.target.closest('.bp-node.filled'); if (!node) return;
  const k = node.dataset.node; if (!BP_SLOTS.includes(k)) return;
  bpDrag = { from: k, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, ghost: null, node };
});
window.addEventListener('pointermove', e => {
  if (!bpDrag || e.pointerId !== bpDrag.id) return;
  if (!bpDrag.on) {
    if (Math.hypot(e.clientX - bpDrag.x, e.clientY - bpDrag.y) < 6) return;   // 살짝 움직인 클릭은 그대로 클릭
    bpDrag.on = true;
    const circ = bpDrag.node.querySelector('.circ'), r = circ.getBoundingClientRect();
    const g = bpDrag.ghost = circ.cloneNode(true);
    g.className = 'bp-drag-ghost';
    Object.assign(g.style, { width: r.width + 'px', height: r.height + 'px' });
    bpDrag.dx = r.width / 2; bpDrag.dy = r.height / 2;
    document.body.appendChild(g);
    bpDrag.node.classList.add('dragging');
    document.body.classList.add('bp-dragging');
  }
  bpDrag.ghost.style.transform = `translate(${e.clientX - bpDrag.dx}px, ${e.clientY - bpDrag.dy}px) scale(1.06)`;
  bpDragMark(bpDropTarget(e.clientX, e.clientY, bpDrag.from));
  e.preventDefault();
});
function bpDragEnd(e, cancel) {
  if (!bpDrag || (e && e.pointerId !== bpDrag.id)) return;
  const d = bpDrag; bpDrag = null;
  if (!d.on) return;
  bpDragJustEnded = true; setTimeout(() => { bpDragJustEnded = false; }, 0);   // 놓는 순간의 click으로 상세가 열리지 않게
  d.ghost.remove(); d.node.classList.remove('dragging'); document.body.classList.remove('bp-dragging');
  const to = !cancel && e ? bpDropTarget(e.clientX, e.clientY, d.from) : null;
  bpDragMark(null);
  if (!to) return;
  const a = state.bp[d.from], b = state.bp[to];
  state.bp[d.from] = b; state.bp[to] = a;
  save(); renderBp(); renderCart();
  const ua = UMA_BY_ID.get(a.uma), ub = UMA_BY_ID.get(b.uma);
  toast(ub ? `${BP_NAME[d.from]} ↔ ${BP_NAME[to]} 자리를 맞바꿨습니다 (${ua.name} ↔ ${ub.name})` : `${ua.name}을(를) ${BP_NAME[to]} 자리로 옮겼습니다`);
}
window.addEventListener('pointerup', e => bpDragEnd(e, false));
window.addEventListener('pointercancel', e => bpDragEnd(e, true));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && bpDrag && bpDrag.on) bpDragEnd(null, true); });
$('bpNodes').addEventListener('dragstart', e => { if (e.target.closest('.bp-node')) e.preventDefault(); });   // 그림 기본 끌기 막기

// 빈 원(+)을 누르면 바로 우마무스메 선택, 고른 원·박스를 누르면 상세(구상2)
$('bpNodes').addEventListener('click', e => {
  if (bpDragJustEnded) return;
  const t = e.target.closest('[data-node]'); if (!t) return;
  const k = t.dataset.node;
  if (!state.bp[k].uma && t.classList.contains('bp-node')) openUmaPicker(k); else openBpNode(k);
});
$('bpCartBtn').addEventListener('click', e => { e.stopPropagation(); state.bpCart = !state.bpCart; renderBp(); });

// ---- 펼치기: 부모·조부모 박스를 모두 펼쳐 겹치지 않게 정렬(배경은 흐리게). 박스 → 상세, 바깥 → 닫기
const BP_OV_TREES = [['부모 1 가지', ['p1', 'g11', 'g12']], ['부모 2 가지', ['p2', 'g21', 'g22']]];
const BP_OV_MS = 440, BP_OV_EASE = 'cubic-bezier(.2,.7,.2,1)';
var bpOv = false, bpOvBusy = false;
function renderOverview() {
  $('bpOvGrid').innerHTML = BP_OV_TREES.map(([title, keys]) =>
    `<div class="ov-tree">${title}</div>` + keys.map(k => bpBox(k, BP_GEO[k].box)).join('')).join('');
  $('bpOvGrid').querySelectorAll('.bp-box').forEach(b => { b.removeAttribute('style'); b.classList.add('ov'); });
  paintUmaColors();
}
// 정렬 화면의 박스 ↔ 청사진 위 원래 박스 사이를 위치·크기 변환으로 잇는다(FLIP)
function bpOvFlip(reverse) {
  const anims = [];
  $('bpOvGrid').querySelectorAll('.bp-box').forEach((card, i) => {
    const src = document.querySelector(`#bpNodes .bp-box[data-node="${card.dataset.node}"]`); if (!src) return;
    const a = src.getBoundingClientRect(), b = card.getBoundingClientRect();
    const from = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`;
    const kf = [{ transform: from, opacity: .9 }, { transform: 'none', opacity: 1 }];
    anims.push(card.animate(reverse ? kf.reverse() : kf, {
      duration: BP_OV_MS, easing: BP_OV_EASE, fill: 'both', delay: reverse ? 0 : i * 28 }).finished.catch(() => {}));
  });
  // 창이 가려져 애니메이션이 멈춰 있어도 펼치기/닫기가 끝나도록 시간 제한을 둔다
  return Promise.race([Promise.all(anims), new Promise(ok => setTimeout(ok, BP_OV_MS + 28 * 6 + 250))]);
}
async function openOverview() {
  if (bpOv || bpOvBusy) return;
  bpOv = bpOvBusy = true;
  clearTimeout(bpExpandTimer);
  if (state.bpCart) { state.bpCart = false; renderBp(); }
  const ov = $('bpOverview');
  ov.scrollTop = 0;
  renderOverview();
  ov.hidden = false;
  $('bpOvBtn').classList.add('on'); $('bpOvBtn').querySelector('.tx').textContent = '접기';
  $('bpShotOv').hidden = false;
  const p = bpOvFlip(false);                   // 시작 위치(원래 박스 자리)를 먼저 잡은 뒤 원래 박스를 숨긴다
  $('bpStage').classList.add('ov-open');
  void ov.offsetHeight; ov.classList.add('show');
  await p;
  $('bpOvGrid').querySelectorAll('.bp-box').forEach(c => c.getAnimations().forEach(a => a.cancel()));
  bpOvBusy = false;
}
async function closeOverview() {
  if (!bpOv || bpOvBusy) return;
  bpOvBusy = true;
  const ov = $('bpOverview');
  ov.classList.remove('show');
  $('bpOvBtn').classList.remove('on'); $('bpOvBtn').querySelector('.tx').textContent = '펼치기';
  $('bpShotOv').hidden = true;
  await bpOvFlip(true);
  $('bpStage').classList.remove('ov-open');
  ov.hidden = true;
  $('bpOvGrid').innerHTML = '';
  bpOv = bpOvBusy = false;
}
$('bpOvBtn').addEventListener('click', e => { e.stopPropagation(); bpOv ? closeOverview() : openOverview(); });
$('bpOverview').addEventListener('click', e => {
  const box = e.target.closest('.bp-box');
  if (box) { if (!bpOvBusy) openBpNode(box.dataset.node); }
  else closeOverview();
});
// 장바구니가 펼쳐져 있을 때 장바구니 바깥(창·버튼 제외)을 누르면 접는다.
// 장바구니 안을 누르면 내용이 다시 그려져 대상이 문서에서 떨어질 수 있으므로 이벤트 경로(composedPath)로 판정
document.addEventListener('click', e => {
  if (!state.bpCart || state.tab !== 'bp') return;
  const path = e.composedPath();
  if (path.includes($('bpDrawer')) || path.includes($('bpCartBtn'))) return;
  if (path.some(el => el.classList && el.classList.contains('modal'))) return;
  state.bpCart = false; renderBp();
});

// ---- 원을 눌렀을 때 (구상2)
function openBpNode(k) {
  state.bpOpen = k; bpWhtPick = false; bpGrnPick = false;
  $('bpModal').hidden = false;
  for (const id of ['bpInhSearch', 'bpFacSearch']) $(id).value = '';
  $('bpInhRes').hidden = true; $('bpFacRes').hidden = true;
  renderBpModal();
}
function closeBpNode() { state.bpOpen = null; $('bpModal').hidden = true; }

/** 이 우마무스메가 부모·조부모로부터 인자로 받아올 스킬(위 세대의 인자를 모음) */
function bpInheritedFrom(k) {
  const out = [];
  const walk = (key, depth) => {
    for (const p of BP_PARENTS[key] || []) {
      for (const sid of state.bp[p].fac) out.push({ sid, from: p, depth });
      walk(p, depth + 1);
    }
  };
  walk(k, 1);
  return out;
}

/** 이 우마무스메 계보(부모·조부모 전부)의 계승 스킬 — 육성마 인자로 자동 포함.
 *  진화 계승 스킬은 계승 원천 우마무스메가 직계 부모일 때 진화형으로 바뀐다 */
const bpInhSid = (sid, direct) => (direct && SKILLS[sid] && SKILLS[SKILLS[sid].evoTo] ? SKILLS[sid].evoTo : sid);
function bpLineageInherit(k) {
  const out = [];
  const walk = (key, depth) => { for (const p of BP_PARENTS[key] || []) {
    const u = UMA_BY_ID.get(state.bp[p].uma);
    if (u && u.inh && SKILLS[u.inh]) out.push({ sid: bpInhSid(u.inh, depth === 1), from: p });
    walk(p, depth + 1);
  } };
  walk(k, 1);
  return out;
}
// 같은 스킬을 여러 부모·조부모가 가지고 있으면 한 줄로 합치고 가진 사람을 모두 적는다
function bpMerge(list) {
  const m = new Map();
  for (const x of list) {
    if (!m.has(x.sid)) m.set(x.sid, { sid: x.sid, from: [] });
    if (!m.get(x.sid).from.includes(x.from)) m.get(x.sid).from.push(x.from);
  }
  return [...m.values()];
}
// 보유자 표시: 평소엔 짧게(부모1 · 1-1), 마우스를 잠시 올려 두면 아래로 펼쳐져 자리·우마무스메 이름이 보인다
const BP_SHORT = { p1: '부모1', p2: '부모2', g11: '1-1', g12: '1-2', g21: '2-1', g22: '2-2' };
const bpWhoAll = keys => (keys.length > 1 ? `<span class="dup">${keys.length}명</span> ` : '')
  + `<span class="who-short">${keys.map(k => BP_SHORT[k] || BP_NAME[k]).join(' · ')}</span>`
  + `<span class="who-full">${keys.map(k => `<span>${bpWho(k)}</span>`).join('')}</span>`;
// 받아올 인자 목록 정렬: 켜면 이 코스·각질의 마신이 높은 순(마신이 없는 스킬은 뒤로)
let bpInhSort = localStorage.getItem('spk-bpsort') === '1';
const bpSortG = arr => bpInhSort
  ? [...arr].sort((a, b) => (currentGains().get(b.sid) ?? -Infinity) - (currentGains().get(a.sid) ?? -Infinity))
  : arr;
const bpWho = key => `${BP_NAME[key]}${UMA_BY_ID.get(state.bp[key].uma) ? ' · ' + esc(UMA_BY_ID.get(state.bp[key].uma).name) : ''}`;

function bpSkillRow(sid, { src = '', removable = false, from = false, pick = false, got = false, auto = false } = {}) {
  const s = SKILLS[sid]; if (!s) return '';
  const g = currentGains().get(sid);
  const inCart = state.cart.includes(sid);
  const cls = (inCart && !pick ? ' in-cart' : '') + (from && !pick ? ' from' : '') + (pick ? ' pick' : '') + (got ? ' got' : '') + (auto ? ' auto' : '');
  return `<div class="bp-sk bg-${s.rarity}${cls}" data-skill="${sid}" title="${pick ? (got ? '이미 완성 된 인자에 있음 — ' : '눌러서 완성 된 인자에 추가 — ') : ''}${esc(s.desc)}">
    ${s.icon ? `<img src="${IMG_ROOT}${s.icon}" alt="" loading="lazy">` : '<span></span>'}
    <div>${rarityPill(s)} <b>${esc(s.name)}</b>${src ? `<div class="src">${src}</div>` : ''}</div>
    <span class="g">${g !== undefined ? fmt(g) + ' 마신' : ''}</span>
    ${removable ? `<button class="act" data-rm="${sid}" title="인자에서 빼기">✕</button>` : '<span></span>'}
  </div>`;
}

/** 완성 된 인자 칸의 히든·시나리오 인자 한 줄 (마신 계산 대상 아님) */
function bpExtRow(key) {
  const f = EXT_BY_KEY.get(key); if (!f) return '';
  return `<div class="bp-sk bp-ext ${f.kind}" title="${f.grp} — ${esc(f.desc)}"><span class="ext-ic">${{ scen: '시', race: 'G1', hid: '히' }[f.kind]}</span>
    <div><span class="ext-tag ${f.kind}">${f.grp}</span> <b>${esc(f.name)}</b></div><span class="g"></span>
    <button class="act" data-rm-ext="${esc(key)}" title="인자에서 빼기">✕</button></div>`;
}
function renderBpModal() {
  const k = state.bpOpen; if (!k) return;
  const n = state.bp[k], u = UMA_BY_ID.get(n.uma);
  $('bpPortrait').innerHTML = `<div class="circ">${u ? umaImg(u) : '<span class="plus">＋</span>'}</div>`;
  $('bpPortrait').classList.toggle('filled', !!u);
  if (u) $('bpCard').dataset.uc = u.id; else { delete $('bpCard').dataset.uc; $('bpCard').style.removeProperty('--uc'); $('bpCard').style.removeProperty('--uc2'); }
  const APT = [['turf', '잔디'], ['dirt', '더트'], ['sprint', '단'], ['mile', '마일'], ['medium', '중'], ['long', '장'],
    ['escape', '도주'], ['lead', '선행'], ['between', '선입'], ['chase', '추입']];
  const uq = u && u.uniq && SKILLS[u.uniq];
  $('bpWho').innerHTML = `<div class="muted">${BP_NAME[k]}</div>` + (u
    ? `<b>${esc(u.name)}</b><div class="muted">${esc(u.title)} · ${'★'.repeat(u.rarity)} · ${srvText(u)}</div>
       ${uq ? `<div style="margin-top:3px">고유: <b>${esc(uq.name)}</b></div>` : ''}
       <div class="apt${k !== 'c' ? ' pickable' : ''}">${APT.map(([a, t]) => k !== 'c'
         ? `<button class="${['S', 'A'].includes((u.apt || {})[a]) ? 'good' : ''}${n.red && n.red.apt === a ? ' red-on' : ''}" data-red="${a}" title="눌러서 ${RED_NAME[a]} 적인자로 지정 (다시 누르면 해제)">${t} ${(u.apt || {})[a] || '-'}</button>`
         : `<span class="${['S', 'A'].includes((u.apt || {})[a]) ? 'good' : ''}">${t} ${(u.apt || {})[a] || '-'}</span>`).join('')}</div>
       ${k !== 'c' ? (n.red
         ? `<div class="red-pick"><span class="lbl">적인자</span><b>${RED_NAME[n.red.apt]}</b>
             ${[1, 2, 3].map(x => `<button class="star${x <= n.red.star ? ' on' : ''}" data-star="${x}" title="${x}성">★</button>`).join('')}
             <button class="clr" data-red-clear="1" title="적인자 해제">✕</button></div>`
         : '<div class="red-hint">적성을 누르면 적인자로 지정합니다</div>') : ''}
       ${k !== 'c' ? bpWhtHtml(n) : ''}`
    : '<div class="muted">원을 눌러 우마무스메를 고르세요</div>');
  // 편성
  $('bpDeck').innerHTML = n.deck.map((d, i) => {
    if (!d) return `<div class="bp-slot" data-i="${i}">＋<span>슬롯 ${i + 1}</span></div>`;
    const c = CARD_BY_ID.get(d.id);
    const lbOpts = [0, 1, 2, 3, 4].map(lb => `<option value="${lb}"${lb === d.lb ? ' selected' : ''}>${lb}돌</option>`).join('');
    return `<div class="bp-slot filled" data-i="${i}" title="${esc(c.name)} ${esc(c.title)}">
      ${c.img ? `<img src="${IMG_CARD}${c.img}" alt="">` : ''}<span class="nm">${esc(c.name)}</span>
      <select data-act="lb">${lbOpts}</select><button class="x" data-act="remove" title="빼기">✕</button></div>`;
  }).join('');
  // 편성으로 얻는 스킬
  const m = bpDeckSkillMap(k), gains = currentGains();
  const list = [...m.keys()].filter(x => SKILLS[x]).sort((a, b) => (gains.get(b) ?? -1) - (gains.get(a) ?? -1) ||
    (SKILLS[b].rarity === 'rare') - (SKILLS[a].rarity === 'rare') || SKILLS[a].name.localeCompare(SKILLS[b].name, 'ko'));
  const wide = k !== 'c';           // 부모·조부모는 세 칸(편성 스킬 | 계승 | 완성 된 인자)
  const facSet = new Set(n.fac);
  $('bpCard').classList.toggle('wide', true);   // 육성마는 오른쪽 칸에 보유 스킬을 보여 주므로 함께 네 칸
  $('bpFacCol').hidden = !wide;
  $('bpOwnCol').hidden = wide;
  if (!wide) {
    const grp = (title, ids) => (ids = ids.filter(sid => SKILLS[sid])).length
      ? `<div class="bp-group">${title} ${ids.length}개</div>` + ids.map(sid => bpSkillRow(sid, {})).join('') : '';
    const evoIds = u ? EVO_OF.get(u.id) || [] : [];
    const evo = evoIds.length ? `<div class="bp-group">진화 스킬 ${evoIds.length}개</div>` + evoIds.map(sid => bpSkillRow(sid, {
      src: [SKILLS[SKILLS[sid].from] ? `진화 전 · ${esc(SKILLS[SKILLS[sid].from].name)}` : '', SKILLS[sid].cat ? '' : '마신 계산 대상 아님'].filter(Boolean).join(' · ') })).join('') : '';
    const html = u ? grp('고유 스킬', u.uniq ? [u.uniq] : []) + grp('초기 스킬', u.own || []) + grp('각성 스킬', u.awk || []) + evo : '';
    const cnt = u ? [u.uniq, ...(u.own || []), ...(u.awk || [])].filter(sid => sid && SKILLS[sid]).length + evoIds.length : 0;
    $('bpOwnCount').textContent = cnt ? `${cnt}개` : '';
    $('bpOwnList').innerHTML = html || '<div class="empty-msg">육성마를 고르면 보유 스킬과 진화 스킬이 여기에 나옵니다.</div>';
  }
  const pk = sid => (wide ? { pick: true, got: facSet.has(sid === (u && u.uniq) && u.inh ? u.inh : sid) } : {});
  $('bpDeckSkillCount').textContent = list.length ? `${list.length}개` : '';
  $('bpDeckHint').textContent = wide ? '눌러서 완성 된 인자에 추가' : '눌러서 장바구니에 담기/빼기';
  const grnPop = wide && uq && bpGrnPick ? `<div class="grn-pop"><span class="lbl">녹인자로 추가</span>${[1, 2, 3].map(x =>
      `<button data-grn-set="${x}" class="${n.grn && n.grn.star === x ? 'on' : ''}" title="녹인자 ${x}성">${'★'.repeat(x)}</button>`).join('')}</div>` : '';
  $('bpDeckSkills').innerHTML = (uq ? `<div class="bp-group">고유 스킬${wide ? ' <span class="muted">눌러서 녹인자 1~3성</span>' : ''}</div>${bpSkillRow(u.uniq, wide ? { pick: true, got: !!n.grn } : {})}${grnPop}` : '') +
    (list.length ? `<div class="bp-group">서포트 카드 (이벤트·힌트)</div>` + list.map(sid => bpSkillRow(sid, {
      src: m.get(sid).map(x => esc(x.card.name) + (x.event ? ' (이벤트)' : ' (힌트)')).join(', '), ...pk(sid) })).join('')
      : '<div class="empty-msg">서포트 카드를 편성하면 획득 가능한 스킬이 모입니다.</div>');

  // 가운데 칸
  const isParent = k === 'p1' || k === 'p2';
  $('bpInhTools').hidden = isParent;                 // 부모는 조부모의 완성 인자를 그대로 받아온다
  const quick = [];
  const cartAdd = state.cart.filter(sid => SKILLS[sid] && SKILLS[sid].kind !== 'evo' && !n.inh.includes(sid));
  if (!isParent) quick.push(...cartAdd.map(sid => `<button data-add="${sid}">＋ ${esc(SKILLS[sid].name)}</button>`));
  $('bpQuick').hidden = isParent;
  $('bpQuick').innerHTML = quick.length ? `<span class="k">장바구니에서 빠른 추가</span>${quick.join('')}${cartAdd.length > 1 ? '<button data-addall="1">장바구니 전부</button>' : ''}`
    : '<span class="k">장바구니에 스킬을 담아두면 여기서 바로 추가할 수 있습니다.</span>';
  const inhSorted = sids => bpSortG(sids.map(sid => ({ sid }))).map(x => x.sid);
  const manual = n.inh.length ? `<div class="bp-group">직접 추가 ${n.inh.length}개</div>` + inhSorted(n.inh).map(sid => bpSkillRow(sid, { removable: true, ...pk(sid) })).join('') : '';
  const sortBtn = `<button class="bp-sort${bpInhSort ? ' on' : ''}" data-bp-sort="1" title="${bpInhSort ? '눌러서 원래 순서로' : '눌러서 마신이 높은 순서로 정렬'}">마신순 ${bpInhSort ? '✓' : '↓'}</button>`;
  sktBtnRender();
  if (k === 'c') {
    $('bpInhHead').innerHTML = '인자로 받아올 스킬 <span class="muted">부모·조부모 계승·인자 + 직접 추가</span>' + sortBtn;
    const lin = bpSortG(bpMerge(bpLineageInherit(k))), from = bpSortG(bpMerge(bpInheritedFrom(k)));
    const reds = BP_SLOTS.filter(x => state.bp[x].uma && state.bp[x].red).map(x => ({ from: x, red: state.bp[x].red }));
    const whts = BP_SLOTS.filter(x => state.bp[x].uma && state.bp[x].wht).map(x => ({ from: x, wht: state.bp[x].wht }));
    const grns = BP_SLOTS.filter(x => state.bp[x].grn && grnSkill(x)).map(x => ({ from: x, star: state.bp[x].grn.star, s: grnSkill(x) }));
    $('bpInhList').innerHTML = (
      (lin.length ? `<div class="bp-group">부모·조부모 계승 스킬 (자동) ${lin.length}개</div>` +
        lin.map(x => bpSkillRow(x.sid, { src: bpWhoAll(x.from), auto: true })).join('') : '') +
      (grns.length ? `<div class="bp-group">부모·조부모 녹인자 ${grns.length}개</div>` +
        grns.map(x => `<div class="bp-red-row grn small" title="${esc(x.s.desc)}"><span class="tag">녹인자</span><b>${esc(x.s.name)}</b>${starHtml(x.star)}<span class="src">${bpWho(x.from)}</span></div>`).join('') : '') +
      (whts.length ? `<div class="bp-group">부모·조부모 청인자 ${whts.length}개</div>` +
        whts.map(x => `<div class="bp-red-row wht small"><span class="tag">청인자</span><b>${WHT_NAME[x.wht.stat]}</b>${starHtml(x.wht.star)}<span class="src">${bpWho(x.from)}</span></div>`).join('') : '') +
      (reds.length ? `<div class="bp-group">부모·조부모 적인자 ${reds.length}개</div>` +
        reds.map(x => `<div class="bp-red-row small"><span class="tag">적인자</span><b>${RED_NAME[x.red.apt]}</b><span class="stars">${'★'.repeat(x.red.star)}<i>${'★'.repeat(3 - x.red.star)}</i></span><span class="src">${bpWho(x.from)}</span></div>`).join('') : '') +
      (from.length ? `<div class="bp-group">부모·조부모 완성 인자 ${from.length}개</div>` +
        from.map(x => bpSkillRow(x.sid, { src: bpWhoAll(x.from), from: true })).join('') : '') + manual) ||
      '<div class="empty-msg">부모·조부모를 고르면 계승 스킬이 자동으로 들어옵니다. 검색하거나 장바구니에서 추가할 수도 있습니다.</div>';
  } else if (isParent) {
    $('bpInhHead').innerHTML = '계승으로 받아 올 스킬 <span class="muted">조부모의 완성 된 인자</span>' + sortBtn;
    const from = bpSortG(bpMerge(BP_PARENTS[k].flatMap(g => state.bp[g].fac.map(sid => ({ sid, from: g })))));
    $('bpInhList').innerHTML = from.length
      ? from.map(x => bpSkillRow(x.sid, { src: bpWhoAll(x.from), ...pk(x.sid) })).join('')
      : '<div class="empty-msg">조부모의 완성 된 인자가 여기에 모입니다. 조부모 원을 눌러 인자를 채우세요.</div>';
  } else {
    $('bpInhHead').innerHTML = '계승으로 받아 올 스킬 <span class="muted">검색 · 장바구니에서 추가</span>' + sortBtn;
    $('bpInhList').innerHTML = manual || '<div class="empty-msg">검색하거나 장바구니에서 스킬을 추가하세요.</div>';
  }

  // 오른쪽 칸: 완성 된 인자
  if (wide) {
    const cnt = n.fac.length + n.ext.length + (n.red ? 1 : 0) + (n.wht ? 1 : 0) + (n.grn ? 1 : 0);
    const gs = grnSkill(k);
    const grn = n.grn && gs ? `<div class="bp-red-row grn" title="녹인자 — ${esc(gs.desc)}"><span class="tag">녹인자</span>
        <b>${esc(gs.name)}</b>${[1, 2, 3].map(x => `<button class="gstar${x <= n.grn.star ? ' on' : ''}" data-grn-set="${x}" title="${x}성">★</button>`).join('')}
        <button class="act" data-grn-clear="1" title="녹인자 해제">✕</button></div>` : '';
    $('bpFacCount').textContent = cnt ? `${cnt}개` : '';
    const wht = n.wht ? `<div class="bp-red-row wht" title="청인자 — 왼쪽 청인자 칸에서 바꿀 수 있습니다"><span class="tag">청인자</span>
        <b>${WHT_NAME[n.wht.stat]}</b>${starHtml(n.wht.star)}
        <button class="act" data-wht-clear="1" title="청인자 해제">✕</button></div>` : '';
    const red = n.red ? `<div class="bp-red-row" title="적인자 — 왼쪽 적성 표시에서 바꿀 수 있습니다"><span class="tag">적인자</span>
        <b>${RED_NAME[n.red.apt]}</b><span class="stars">${'★'.repeat(n.red.star)}<i>${'★'.repeat(3 - n.red.star)}</i></span>
        <button class="act" data-red-clear="1" title="적인자 해제">✕</button></div>` : '';
    const ext = n.ext.map(bpExtRow).join('');
    $('bpFacList').innerHTML = grn + wht + red + (n.fac.length ? n.fac.map(sid => bpSkillRow(sid, { removable: true, from: true })).join('')
      : (red || wht || grn || ext ? '' : '<div class="empty-msg">아직 인자가 없습니다. 왼쪽 적성을 누르면 적인자를 지정할 수 있습니다.</div>')) + ext;
  }
  paintUmaColors();
}

function bpAddInh(sids, field = 'inh') {
  const n = state.bp[state.bpOpen];
  for (const sid of sids) if (SKILLS[sid] && !n[field].includes(sid)) n[field].push(sid);
  save(); renderBp();
}
const bpAddFac = sid => {
  const n = state.bp[state.bpOpen];
  // 고유 스킬을 인자로 고르면 물려주는 것은 그 계승 스킬(고유 인자)
  const u = UMA_BY_ID.get(n.uma);
  if (u && sid === u.uniq && u.inh && SKILLS[u.inh]) sid = u.inh;
  if (n.fac.includes(sid)) { toast(`${SKILLS[sid].name}: 이미 완성 된 인자에 있습니다.`); return; }
  bpAddInh([sid], 'fac');
};
$('bpClose').addEventListener('click', closeBpNode);
$('bpModal').addEventListener('click', e => { if (e.target.id === 'bpModal') closeBpNode(); });
$('bpPortrait').addEventListener('click', () => openUmaPicker(state.bpOpen));
/** 청인자 칸: 비었으면 (청인자 ＋), 고르면 이름·별. 누르면 능력치 × 1~3성 고르기 창 */
function bpWhtHtml(n) {
  const w = n.wht;
  const head = w
    ? `<div class="wht-pick on"><span class="lbl">청인자</span><button class="nm" data-wht-open="1" title="눌러서 능력치 바꾸기">${WHT_NAME[w.stat]}</button>
        ${[1, 2, 3].map(x => `<button class="star${x <= w.star ? ' on' : ''}" data-wht-star="${x}" title="${x}성">★</button>`).join('')}
        <button class="clr" data-wht-clear="1" title="청인자 해제">✕</button></div>`
    : `<button class="wht-pick empty" data-wht-open="1" title="청인자 고르기"><span class="lbl">청인자</span><span class="plus">＋</span></button>`;
  const pop = bpWhtPick ? `<div class="wht-pop">${Object.entries(WHT_NAME).map(([s, t]) =>
    `<div class="wht-opt${w && w.stat === s ? ' cur' : ''}"><span>${t}</span>${[1, 2, 3].map(x =>
      `<button data-wht-set="${s}" data-wht-n="${x}" class="${w && w.stat === s && w.star === x ? 'on' : ''}" title="${t} ${x}성">${'★'.repeat(x)}</button>`).join('')}</div>`).join('')}</div>` : '';
  return `<div class="wht-wrap">${head}${pop}</div>`;
}
// 적인자: 적성 버튼 = 지정/해제(처음 지정은 3성), 별 = 1~3성, ✕ = 해제
function bpRedClick(e) {
  const k = state.bpOpen; if (!k || k === 'c') return;
  const n = state.bp[k];
  const a = e.target.closest('[data-red]'), st = e.target.closest('[data-star]'), clr = e.target.closest('[data-red-clear]');
  const wo = e.target.closest('[data-wht-open]'), ws = e.target.closest('[data-wht-set]'), wst = e.target.closest('[data-wht-star]'), wc = e.target.closest('[data-wht-clear]');
  if (wo) { bpWhtPick = !bpWhtPick; e.stopPropagation(); renderBpModal(); return; }
  if (ws) { n.wht = { stat: ws.dataset.whtSet, star: Number(ws.dataset.whtN) }; bpWhtPick = false; }
  else if (wst && n.wht) n.wht.star = Number(wst.dataset.whtStar);
  else if (wc) { n.wht = null; bpWhtPick = false; }
  else if (a) n.red = n.red && n.red.apt === a.dataset.red ? null : { apt: a.dataset.red, star: n.red ? n.red.star : 3 };
  else if (st && n.red) n.red.star = Number(st.dataset.star);
  else if (clr) n.red = null;
  else return;
  e.stopPropagation(); save(); renderBp();
}
$('bpWho').addEventListener('click', bpRedClick);
$('bpOwnList').addEventListener('click', e => { const t = e.target.closest('[data-skill]'); if (t) toggleCart(Number(t.dataset.skill)); });
// 청인자 고르기 창 바깥을 누르면 닫는다
$('bpCard').addEventListener('click', e => {
  if (bpWhtPick && !e.target.closest('.wht-wrap')) { bpWhtPick = false; renderBpModal(); }
  if (bpGrnPick && !e.target.closest('.grn-pop')) { bpGrnPick = false; renderBpModal(); }
});
$('bpDeck').addEventListener('click', e => {
  const slot = e.target.closest('.bp-slot'); if (!slot) return;
  const i = Number(slot.dataset.i), deck = state.bp[state.bpOpen].deck;
  if (e.target.dataset.act === 'remove') { deck[i] = null; onDeckChange(); return; }
  if (e.target.dataset.act === 'lb') return;
  openPicker('bp:' + state.bpOpen, i);
});
$('bpDeck').addEventListener('change', e => {
  if (e.target.dataset.act !== 'lb') return;
  state.bp[state.bpOpen].deck[Number(e.target.closest('.bp-slot').dataset.i)].lb = Number(e.target.value);
  save(); renderBp();
});
async function bpPaste(src) {
  const from = getDeck(src);
  if (!from.some(Boolean)) { toast(`${deckLabel(src)}이 비어 있습니다.`); return; }
  const n = state.bp[state.bpOpen];
  const key = state.bpOpen;
  if (n.deck.some(Boolean) && !await askConfirm({ title: `${BP_NAME[key]}의 편성을 덮어쓸까요?`,
    message: `지금 편성된 카드가 <b>${esc(deckLabel(src))}</b>의 카드 6장으로 바뀝니다.`, ok: '덮어쓰기' })) return;
  if (state.bpOpen !== key) return;
  n.deck = from.map(d => (d ? { ...d } : null));
  onDeckChange(); toast(`${deckLabel(src)} → ${BP_NAME[state.bpOpen]} 편성`);
}
$('bpPasteB').addEventListener('click', () => bpPaste('B'));
$('bpPasteA').addEventListener('click', () => bpPaste('A'));
$('bpClearDeck').addEventListener('click', () => { state.bp[state.bpOpen].deck = emptyDeck(); onDeckChange(); });
// 부모·조부모: 왼쪽·가운데 칸의 스킬을 누르면 완성 된 인자에 추가. 육성마: 장바구니 토글
const bpPickOrCart = sid => (state.bpOpen === 'c' ? toggleCart(sid) : bpAddFac(sid));
// 녹인자: 별 버튼 = 1~3성 지정, ✕ = 해제
function bpGrnClick(e) {
  const k = state.bpOpen; if (!k || k === 'c') return false;
  const set = e.target.closest('[data-grn-set]'), clr = e.target.closest('[data-grn-clear]');
  if (!set && !clr) return false;
  const n = state.bp[k];
  n.grn = set ? { star: Number(set.dataset.grnSet) } : null;
  bpGrnPick = false; e.stopPropagation(); save(); renderBp();
  if (set) toast(`녹인자 ${grnSkill(k) ? grnSkill(k).name : ''} ${'★'.repeat(n.grn.star)}`);
  return true;
}
$('bpDeckSkills').addEventListener('click', e => {
  if (bpGrnClick(e)) return;
  const t = e.target.closest('[data-skill]'); if (!t) return;
  const sid = Number(t.dataset.skill), u = UMA_BY_ID.get(state.bp[state.bpOpen].uma);
  if (state.bpOpen !== 'c' && u && sid === u.uniq) { bpGrnPick = !bpGrnPick; e.stopPropagation(); renderBpModal(); return; }
  bpPickOrCart(sid);
});
const HINT_OFF = [0, 0.1, 0.2, 0.3, 0.35, 0.4];   // 힌트 레벨별 스킬 Pt 할인율

// ---- 청사진 육성마: 스킬 편성 테스트 (별도 화면)
// 편성으로 얻는 스킬 · 인자로 받아올 스킬 · 육성마 보유 스킬(+ 전체 검색)에서 배울 스킬을 담고, 스킬마다 힌트 레벨을 골라 필요 Pt를 합산한다.
// ○ 스킬은 담으면 같은 줄이 ◎로 바뀌어 한 번 더 담을 수 있다. 금 스킬을 담으면 하위 스킬도 따로 담겨 각자의 힌트 레벨로 할인된다.
// 수완가는 모든 스킬에 일괄 10%. 저장: state.bp.c.skt = { sel: [[sid, 힌트Lv], ...], kire, target(완료 시점의 합계) }
const sktNode = () => state.bp.c;
const sktState = () => (sktNode().skt ||= { sel: [], kire: false, target: null });
const sktCost = (sid, lv, kire) => { let v = Math.round(SKILLS[sid].pt * (1 - HINT_OFF[lv])); if (kire) v = Math.round(v * 0.9); return v; };
/** ○ 스킬 id → ◎ 스킬 id (일반 등급끼리의 상하위) */
const SKT_UP = new Map();
for (const x of Object.values(SKILLS)) { if (x.rarity !== 'normal') continue; const lo = skillLower(x); if (lo) SKT_UP.set(lo.id, x.id); }
const SKT_DOWN = new Map([...SKT_UP].map(([lo, up]) => [up, lo]));
const sktOk = sid => SKILLS[sid] && SKILLS[sid].rarity !== 'unique' && SKILLS[sid].pt;   // 고유 스킬(계승 스킬 원본)·Pt 없는 스킬은 뺀다
function sktSum(st = sktState()) {
  let total = 0, base = 0;
  for (const [sid, lv] of st.sel) if (SKILLS[sid] && SKILLS[sid].pt) { total += sktCost(sid, lv, st.kire); base += SKILLS[sid].pt; }
  return { total, base };
}
function sktBtnRender() {
  const b = $('sktOpen'); b.hidden = state.bpOpen !== 'c';
  const t = sktNode().skt && sktNode().skt.target;
  b.classList.toggle('done', t != null);
  b.innerHTML = t != null ? `목표 PT : <b>${t.toLocaleString()}</b>` : '스킬 편성 테스트해보기';
}
/** ◎ 스킬은 ○ 스킬 한 줄로 합친다 */
const sktBase = sid => SKT_DOWN.get(sid) || sid;
/** 세 출처의 스킬(중복 없이, 먼저 나온 출처에만) */
function sktSources() {
  const n = sktNode(), u = UMA_BY_ID.get(n.uma), seen = new Set(), out = [];
  const grp = (title, ids) => {
    const list = [];
    for (let sid of ids) { if (!sktOk(sid)) continue; sid = sktBase(sid); if (!seen.has(sid)) { seen.add(sid); list.push(sid); } }
    if (list.length) out.push({ title, list });
  };
  grp('이 편성으로 획득하는 스킬', [...bpDeckSkillMap('c').keys()]);
  // 녹인자는 고유 스킬 원본이 아니라 그 계승 스킬의 힌트를 준다
  const grns = BP_SLOTS.filter(x => state.bp[x].grn).map(x => (UMA_BY_ID.get(state.bp[x].uma) || {}).inh);
  grp('인자로 받아올 스킬', [...bpLineageInherit('c'), ...bpInheritedFrom('c')].map(x => x.sid).concat(grns, n.inh));
  grp('육성마 보유 스킬', u ? [...(u.own || []), ...(u.awk || [])] : []);
  return out;
}
function openSkt() {
  sktState(); $('sktSearch').value = '';
  $('sktModal').hidden = false; renderSkt();
}
function closeSkt() { $('sktModal').hidden = true; sktBtnRender(); }
function renderSkt() {
  const st = sktState(), gains = currentGains(), q = $('sktSearch').value.trim().toLowerCase().replace(/\s+/g, '');
  const u = UMA_BY_ID.get(sktNode().uma);
  $('sktWho').textContent = u ? `${u.name} · ${u.title}` : '';
  const selSet = new Set(st.sel.map(x => x[0]));
  const icon = s => s.icon ? `<img src="${IMG_ROOT}${s.icon}" alt="" loading="lazy">` : '<span></span>';
  const gTxt = sid => gains.has(sid) ? `${gains.get(sid).toFixed(2)} 마신` : '';
  const sortG = list => list.sort((a, b) => (gains.get(SKT_UP.get(b) || b) ?? -1) - (gains.get(SKT_UP.get(a) || a) ?? -1));
  const row = base => {
    // ○ 스킬: ○를 담았으면 같은 줄이 ◎로 바뀐다
    const up = SKT_UP.get(base), sid = up && selSet.has(base) ? up : base;
    const s = SKILLS[sid], on = selSet.has(sid), p = skillPt(sid);
    const ptT = sid === up ? `${s.pt}pt <small>(◎ 추가)</small>` : p.chain.length ? `${p.total}pt <small>(하위 포함)</small>` : `${p.own}pt`;
    const mk = on ? '✓' : sid === up ? '◎' : '＋';
    return `<div class="skt-row bg-${s.rarity}${on ? ' on' : ''}${sid === up && !on ? ' up' : ''}" data-skt-add="${sid}" title="${esc(s.desc)}">
      ${icon(s)}<div class="nm"><b>${esc(s.name)}</b><span class="g">${gTxt(sid)}</span></div>
      <span class="pt">${ptT}</span><span class="mk">${mk}</span></div>`;
  };
  if (q) {
    // 모든 스킬에서 검색해 수동으로 담기
    const hit = [...new Set(Object.values(SKILLS).filter(x => sktOk(x.id) && x.name.toLowerCase().replace(/\s+/g, '').includes(q)).map(x => sktBase(x.id)))];
    sortG(hit);
    $('sktSrc').innerHTML = hit.length ? `<div class="bp-group">검색 결과 ${hit.length}개 <span class="muted">모든 스킬</span></div>` + hit.slice(0, 80).map(row).join('')
      : '<div class="empty-msg">찾는 스킬이 없습니다.</div>';
  } else {
    $('sktSrc').innerHTML = sktSources().map(g => `<div class="bp-group">${g.title} ${g.list.length}개</div>` + sortG(g.list).map(row).join('')).join('')
      || '<div class="empty-msg">서포트 카드 편성·부모·조부모·육성마를 고르면 배울 수 있는 스킬이 모입니다. 위 검색으로 모든 스킬에서 담을 수도 있습니다.</div>';
  }
  // 담은 목록: 하위 스킬이 상위 스킬 바로 위에 오도록 담은 순서 그대로
  $('sktSel').innerHTML = st.sel.filter(([sid]) => SKILLS[sid]).map(([sid, lv]) => {
    const s = SKILLS[sid], c = sktCost(sid, lv, st.kire);
    const need = st.sel.filter(([x]) => x !== sid && SKILLS[x] && (skillPt(x)?.chain || []).some(lo => lo.id === sid)).map(([x]) => SKILLS[x].name);
    return `<div class="skt-row sel bg-${s.rarity}" title="${esc(s.desc)}">
      ${icon(s)}<div class="nm"><b>${esc(s.name)}</b>${need.length ? `<span class="lo">하위 · ${esc(need.join(', '))}</span>` : `<span class="g">${gTxt(sid)}</span>`}</div>
      <span class="hint" title="힌트 레벨 (Lv.${lv}: −${Math.round(HINT_OFF[lv] * 100)}%)">
        <button data-skt-lv="${sid}" data-d="-1"${lv <= 0 ? ' disabled' : ''}>−</button><b>Lv.${lv}</b><button data-skt-lv="${sid}" data-d="1"${lv >= HINT_OFF.length - 1 ? ' disabled' : ''}>＋</button></span>
      <span class="pt">${c !== s.pt ? `<s>${s.pt}</s> ` : ''}<b>${c}pt</b></span>
      <button class="act" data-skt-rm="${sid}" title="빼기${need.length ? ' (이 스킬이 필요한 상위 스킬도 함께 빠집니다)' : ''}">✕</button></div>`;
  }).join('') || '<div class="empty-msg">왼쪽에서 배울 스킬을 눌러 담으세요.</div>';
  const { total, base } = sktSum(st);
  $('sktCount').textContent = st.sel.length ? `${st.sel.length}개` : '';
  $('sktTotal').textContent = `${total.toLocaleString()}pt`;
  $('sktBase').textContent = total !== base ? base.toLocaleString() : '';
  $('sktKire').classList.toggle('on', st.kire); $('sktKire').setAttribute('aria-pressed', st.kire);
  drawSktCard();
}

// ---- 이미지 카드: 초상화 · 목표 Pt · 담은 스킬(2열)만 그린다. 미리보기와 저장이 같은 canvas.
// 하위 스킬(○ → ◎, 일반 → 금)은 게임처럼 상위 스킬 한 칸으로만 보인다.
const SKT_IMG = new Map();
function sktLoadImg(src) {
  if (!SKT_IMG.has(src)) SKT_IMG.set(src, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }));
  return SKT_IMG.get(src);
}
function sktCardSkills(st = sktState()) {
  const ids = st.sel.map(x => x[0]).filter(sid => SKILLS[sid]);
  const lower = new Set();
  for (const sid of ids) {
    for (const lo of (skillPt(sid)?.chain || [])) lower.add(lo.id);
    if (SKT_DOWN.has(sid)) lower.add(SKT_DOWN.get(sid));
  }
  const out = ids.filter(sid => !lower.has(sid));
  // 맨 앞: 육성마 고유 스킬(항상) → 계승 스킬(담은 순서와 상관없이) → 나머지(담은 순서)
  const u = UMA_BY_ID.get(sktNode().uma), uniq = u && SKILLS[u.uniq] ? [u.uniq] : [];
  const inh = out.filter(sid => SKILLS[sid].kind === 'inherit');
  return [...uniq, ...inh, ...out.filter(sid => SKILLS[sid].kind !== 'inherit' && !uniq.includes(sid))];
}
let sktDrawSeq = 0;
async function drawSktCard() {
  const seq = ++sktDrawSeq, cv = $('sktCanvas'); if (!cv || $('sktModal').hidden) return;
  const st = sktState(), u = UMA_BY_ID.get(sktNode().uma), ids = sktCardSkills(st), { total, base } = sktSum(st);
  const [face, ...icons] = await Promise.all([u && u.img ? sktLoadImg(IMG_ROOT + u.img) : null,
    ...ids.map(sid => SKILLS[sid].icon ? sktLoadImg(IMG_ROOT + SKILLS[sid].icon) : null)]);
  if (seq !== sktDrawSeq) return;
  const W = 720, P = 22, BAR = 44, HEAD = BAR + 150, TH = 54, GAP = 10, COLW = (W - P * 2 - GAP) / 2;
  const rows = Math.max(1, Math.ceil(ids.length / 2));
  const H = HEAD + P + rows * TH + (rows - 1) * GAP + P, R = 2;
  cv.width = W * R; cv.height = H * R;
  const g = cv.getContext('2d'); g.setTransform(R, 0, 0, R, 0, 0);
  const font = getComputedStyle(document.body).fontFamily;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  // 바탕 · 제목 띠
  g.fillStyle = '#f7f4ec'; rr(0, 0, W, H, 18); g.fill();
  const bg = g.createLinearGradient(0, 0, 0, BAR); bg.addColorStop(0, '#6cc04a'); bg.addColorStop(1, '#4f9f34');
  g.fillStyle = bg; rr(0, 0, W, BAR, [18, 18, 0, 0]); g.fill();
  g.fillStyle = '#fff'; g.font = `800 21px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('스킬 편성 미리보기', W / 2, BAR / 2 + 1); g.textAlign = 'left';
  const hg = g.createLinearGradient(0, BAR, 0, HEAD); hg.addColorStop(0, '#fffdf6'); hg.addColorStop(1, '#efe8d6');
  g.fillStyle = hg; g.fillRect(0, BAR, W, HEAD - BAR);
  g.fillStyle = '#d9cfb4'; g.fillRect(0, HEAD - 1, W, 1);
  // 초상화
  const cx = P + 58, cy = BAR + (HEAD - BAR) / 2, cr = 56;
  g.save(); g.beginPath(); g.arc(cx, cy, cr + 5, 0, Math.PI * 2); g.fillStyle = '#f4c542'; g.fill();
  g.beginPath(); g.arc(cx, cy, cr, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.clip();
  if (face) { const s = Math.max(cr * 2 / face.width, cr * 2 / face.height); const w = face.width * s, h = face.height * s; g.drawImage(face, cx - w / 2, cy - h / 2, w, h); }
  g.restore();
  // 이름 (칭호는 작게 위에)
  const tx = cx + cr + 28;
  g.textBaseline = 'alphabetic';
  if (u) {
    g.fillStyle = '#8a7f66'; g.font = `600 15px ${font}`; g.fillText(`[${u.title}]`, tx, BAR + 40);
    g.fillStyle = '#3d3a33'; g.font = `800 26px ${font}`; g.fillText(u.name, tx, BAR + 70);
  } else {
    g.fillStyle = '#9aa1ad'; g.font = `600 18px ${font}`; g.fillText('육성마를 고르세요', tx, BAR + 66);
  }
  // 목표 Pt · 원래 Pt(취소선) · 수완가
  const py = BAR + 124;
  g.fillStyle = '#5aa64b'; rr(tx, py - 24, 82, 30, 15); g.fill();
  g.fillStyle = '#fff'; g.font = `800 15px ${font}`; g.textAlign = 'center'; g.fillText('목표 PT', tx + 41, py - 4); g.textAlign = 'left';
  let x = tx + 96;
  g.fillStyle = '#2f7a2a'; g.font = `800 38px ${font}`; g.fillText(total.toLocaleString(), x, py + 6);
  x += g.measureText(total.toLocaleString()).width + 14;
  if (base !== total) {
    const bt = base.toLocaleString();
    g.fillStyle = '#9a9184'; g.font = `600 20px ${font}`; g.fillText(bt, x, py + 2);
    const bw = g.measureText(bt).width;
    g.strokeStyle = '#9a9184'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 2, py - 5); g.lineTo(x + bw + 2, py - 5); g.stroke();
    x += bw + 14;
  }
  if (st.kire) {
    g.font = `800 14px ${font}`; const kw = g.measureText('수완가').width + 20;
    g.fillStyle = '#fff3c4'; rr(x, py - 20, kw, 26, 13); g.fill();
    g.strokeStyle = '#e9b53a'; g.lineWidth = 1; rr(x + .5, py - 19.5, kw - 1, 25, 13); g.stroke();
    g.fillStyle = '#9a6a00'; g.fillText('수완가', x + 10, py - 2);
  }
  // 스킬 칸
  g.textBaseline = 'middle';
  if (!ids.length) { g.fillStyle = '#9aa1ad'; g.font = `500 17px ${font}`; g.fillText('담은 스킬이 없습니다', P + 8, HEAD + P + TH / 2); }
  ids.forEach((sid, i) => {
    const s = SKILLS[sid], x = P + (i % 2) * (COLW + GAP), y = HEAD + P + Math.floor(i / 2) * (TH + GAP);
    const gr = g.createLinearGradient(x, 0, x + COLW, 0);
    if (s.rarity === 'unique') { gr.addColorStop(0, '#fde7f6'); gr.addColorStop(.55, '#f3c8f0'); gr.addColorStop(1, '#c9b6ff'); }
    else if (s.rarity === 'rare') { gr.addColorStop(0, '#fff3c4'); gr.addColorStop(1, '#ffc94a'); }
    else { gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#d9dbea'); }
    g.save(); g.shadowColor = 'rgba(60,60,90,.18)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
    g.fillStyle = gr; rr(x, y, COLW, TH, 9); g.fill(); g.restore();
    g.strokeStyle = s.rarity === 'unique' ? '#d9a3e6' : s.rarity === 'rare' ? '#e9b53a' : '#c9cbe0'; g.lineWidth = 1; rr(x + .5, y + .5, COLW - 1, TH - 1, 9); g.stroke();
    const ic = icons[i]; if (ic) g.drawImage(ic, x + 9, y + (TH - 36) / 2, 36, 36);
    g.fillStyle = '#4a4458'; g.font = `700 17px ${font}`;
    let nm = s.name; const maxW = COLW - 64;
    while (nm.length > 1 && g.measureText(nm).width > maxW) nm = nm.slice(0, -1);
    g.fillText(nm === s.name ? nm : nm.slice(0, -1) + '…', x + 54, y + TH / 2 + 1);
  });
}
$('sktSave').addEventListener('click', async () => {
  await drawSktCard();
  const u = UMA_BY_ID.get(sktNode().uma);
  $('sktCanvas').toBlob(b => {
    if (!b) { toast('이미지를 만들지 못했습니다.'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `스킬편성_${u ? u.name.replace(/[\\/:*?"<>|\s]+/g, '_') : '육성마'}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }, 'image/png');
});
function sktAdd(sid) {
  const st = sktState(), has = id => st.sel.some(x => x[0] === id);
  if (has(sid)) { sktRemove(sid); return; }
  const p = skillPt(sid); if (!p) return;
  for (const lo of [...p.chain].reverse()) if (!has(lo.id)) st.sel.push([lo.id, 0]);   // 하위 → 상위 순
  st.sel.push([sid, 0]);
}
function sktRemove(sid) {
  const st = sktState();
  // 이 스킬을 하위로 쓰는 상위 스킬도 함께 뺀다(하위 없이 상위만 살 수는 없음)
  const drop = new Set([sid, ...st.sel.filter(([x]) => (skillPt(x)?.chain || []).some(lo => lo.id === sid)).map(x => x[0])]);
  st.sel = st.sel.filter(([x]) => !drop.has(x));
}
$('sktOpen').addEventListener('click', openSkt);
$('sktClose').addEventListener('click', closeSkt);
$('sktModal').addEventListener('click', e => { if (e.target.id === 'sktModal') closeSkt(); });
$('sktSearch').addEventListener('input', renderSkt);
$('sktSrc').addEventListener('click', e => {
  const t = e.target.closest('[data-skt-add]'); if (!t) return;
  sktAdd(Number(t.dataset.sktAdd)); save(); renderSkt();
});
$('sktSel').addEventListener('click', e => {
  const lvb = e.target.closest('[data-skt-lv]');
  if (lvb) {
    const it = sktState().sel.find(x => x[0] === Number(lvb.dataset.sktLv));
    if (it) it[1] = Math.max(0, Math.min(HINT_OFF.length - 1, it[1] + Number(lvb.dataset.d)));
    save(); renderSkt(); return;
  }
  const t = e.target.closest('[data-skt-rm]'); if (!t) return;
  sktRemove(Number(t.dataset.sktRm)); save(); renderSkt();
});
$('sktKire').addEventListener('click', () => { const st = sktState(); st.kire = !st.kire; save(); renderSkt(); });
$('sktClear').addEventListener('click', () => { const st = sktState(); st.sel = []; st.target = null; save(); renderSkt(); });
$('sktDone').addEventListener('click', () => {
  const st = sktState(); st.target = st.sel.length ? sktSum(st).total : null; save(); closeSkt();
});
$('bpInhHead').addEventListener('click', e => {
  if (!e.target.closest('[data-bp-sort]')) return;
  bpInhSort = !bpInhSort;
  localStorage.setItem('spk-bpsort', bpInhSort ? '1' : '0');
  renderBpModal();
});
$('bpInhList').addEventListener('click', e => {
  const rm = e.target.closest('[data-rm]');
  if (rm) { const n = state.bp[state.bpOpen]; n.inh = n.inh.filter(x => x !== Number(rm.dataset.rm)); save(); renderBp(); return; }
  const t = e.target.closest('[data-skill]'); if (t) bpPickOrCart(Number(t.dataset.skill));
});
$('bpFacList').addEventListener('click', e => {
  if (bpGrnClick(e)) return;
  if (e.target.closest('[data-red-clear], [data-wht-clear]')) { bpRedClick(e); return; }
  const rx = e.target.closest('[data-rm-ext]');
  if (rx) { const n = state.bp[state.bpOpen]; n.ext = n.ext.filter(x => x !== rx.dataset.rmExt); save(); renderBp(); return; }
  const rm = e.target.closest('[data-rm]');
  if (rm) { const n = state.bp[state.bpOpen]; n.fac = n.fac.filter(x => x !== Number(rm.dataset.rm)); save(); renderBp(); return; }
  const t = e.target.closest('[data-skill]'); if (t) toggleCart(Number(t.dataset.skill));
});
$('bpQuick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.addall) bpAddInh(state.cart); else bpAddInh([Number(b.dataset.add)]);
});
// 스킬 검색: 이름·보유 우마무스메 (띄어쓰기·문장부호 무시). field = 추가할 목록(inh | fac)
function bpWireSearch(inputId, resId, field) {
  const inp = $(inputId), box = $(resId);
  inp.addEventListener('input', () => {
    const q = inp.value.trim();
    if (!normQ(q)) { box.hidden = true; return; }
    const have = new Set(state.bp[state.bpOpen][field]);
    const gains = currentGains();
    const hits = Object.values(SKILLS).filter(s => s.kind !== 'card' && s.kind !== 'evo' && skillMatches(s, q) && !have.has(s.id))   // 진화 스킬은 인자로 물려받을 수 없다
      .sort((a, b) => (gains.get(b.id) ?? -1) - (gains.get(a.id) ?? -1)).slice(0, 40);
    // 완성 된 인자 검색에서만 히든·시나리오 인자도 찾는다
    const ex = field === 'fac' ? EXT_FAC.filter(f => !state.bp[state.bpOpen].ext.includes(f.key) && (normQ(f.name).includes(normQ(q)) || (f.alias && normQ(f.alias).includes(normQ(q))))).slice(0, 20) : [];
    box.innerHTML = hits.length || ex.length ? hits.map(s => `<div class="r" data-add="${s.id}">${rarityPill(s)}<b>${esc(s.name)}</b>
        <span class="muted">${s.owner ? esc(s.owner) + ' · ' : ''}${gains.has(s.id) ? fmt(gains.get(s.id)) + ' 마신' : ''}</span></div>`).join('')
        + ex.map(f => `<div class="r" data-add-ext="${esc(f.key)}" title="${esc(f.desc)}"><span class="ext-tag ${f.kind}">${f.grp}</span><b>${esc(f.name)}</b>
        <span class="muted">마신 계산 대상 아님</span></div>`).join('')
      : `<div class="r muted">${field === 'fac' ? '찾는 인자가' : '찾는 스킬이'} 없습니다.</div>`;
    box.hidden = false;
  });
  box.addEventListener('click', e => {
    const rx = e.target.closest('[data-add-ext]');
    if (rx) { const n = state.bp[state.bpOpen]; if (!n.ext.includes(rx.dataset.addExt)) n.ext.push(rx.dataset.addExt); save(); renderBp(); }
    const r = e.target.closest('[data-add]');
    if (!r && !rx) return;
    if (r) bpAddInh([Number(r.dataset.add)], field);
    inp.value = ''; box.hidden = true; inp.focus();
  });
}
bpWireSearch('bpInhSearch', 'bpInhRes', 'inh');
bpWireSearch('bpFacSearch', 'bpFacRes', 'fac');
document.addEventListener('click', e => { if (!e.target.closest('.bp-inh-tools')) { $('bpInhRes').hidden = true; $('bpFacRes').hidden = true; } });

// ---- 청사진 초기화
$('bpReset').addEventListener('click', async e => {
  e.stopPropagation();
  const used = BP_KEYS.some(k => { const n = state.bp[k]; return n.uma || n.deck.some(Boolean) || n.inh.length || n.fac.length || n.ext.length; });
  if (!used) { toast('청사진이 이미 비어 있습니다.'); return; }
  if (!await askConfirm({ title: '청사진을 초기화할까요?', danger: true, ok: '초기화',
    message: '육성마·부모·조부모와 각자의 서포트 카드 편성, 인자가 모두 지워집니다.<br><b>되돌릴 수 없습니다.</b>' })) return;
  for (const k of BP_KEYS) state.bp[k] = { uma: null, deck: emptyDeck(), inh: [], fac: [], red: null, wht: null, grn: null, ext: [] };
  closeBpNode(); save(); renderBp(); toast('청사진을 초기화했습니다.');
});

// ---- 장바구니의 계승 원천 → 청사진 자리 고르기 (부모 1·2, 조부모 1-1 ~ 2-2)
let slotFor = null;     // { uma, sid }
// ---- 자동 배치: 장바구니의 계승 스킬 → 그 원천 우마무스메들을 부모·조부모 6자리에 상성 최대가 되게 놓는다.
// 진화 가능한 계승 스킬(진화형을 담았거나 원래 계승 스킬에 진화형이 있는 것)의 원천은 항상 부모 자리에 둔다.
function bpAutoReqs() {
  const reqs = new Map(), skipped = [];
  for (const sid of state.cart) {
    const s = SKILLS[sid]; if (!s || s.kind !== 'inherit') continue;
    const base = s.evo || sid;
    const umas = (INH_SOURCES.get(base) || []).filter(umaServerOk);
    if (!umas.length) { skipped.push(s.name); continue; }
    const r = reqs.get(base) || { base, sids: [], umas, evo: false };
    r.sids.push(sid);
    r.evo = r.evo || !!s.evo || !!(SKILLS[base] && SKILLS[SKILLS[base].evoTo]);
    reqs.set(base, r);
  }
  return { reqs: [...reqs.values()], skipped };
}
const REL_MEMO = new Map();
const relMemo = (...cs) => { const k = cs.join(','); let v = REL_MEMO.get(k); if (v === undefined) REL_MEMO.set(k, v = relPts(...cs)); return v; };
function bpAffinityOf(ch) {   // ch: 자리 키 → 캐릭터 id
  const c = ch.c;
  const branch = (p, gs) => (c && ch[p] ? relMemo(c, ch[p]) + gs.reduce((t, g) => t + (ch[g] ? relMemo(c, ch[p], ch[g]) : 0), 0) : 0);
  const b1 = branch('p1', ['g11', 'g12']), b2 = branch('p2', ['g21', 'g22']);
  const pp = ch.p1 && ch.p2 ? relMemo(ch.p1, ch.p2) : 0;
  return { b1, b2, pp, total: b1 + b2 + pp };
}
function bpAutoPlan() {
  const cu = UMA_BY_ID.get(state.bp.c.uma);
  if (!cu) return { error: '육성마를 먼저 고르세요. 상성은 육성마 기준으로 계산합니다.' };
  const { reqs, skipped } = bpAutoReqs();
  if (!reqs.length) return { error: '장바구니에 계승 스킬(계승 원천이 있는 스킬)을 담아 주세요.' + (skipped.length ? ` (이 서버에 원천이 없는 스킬: ${skipped.join(', ')})` : '') };
  // 원천이 6명보다 많으면 6명만 고른다(빠지는 원천도 함께 골라 상성 최대). 진화 원천은 부모 2자리뿐이라 3명 이상이면 일부가 빠진다
  const evoN = reqs.filter(r => r.evo).length;
  const need = Math.min(6, reqs.length, reqs.length - evoN + 2);
  let skips = reqs.length - need;
  if (reqs.length <= 6 && evoN > 2) return { error: `진화 가능한 계승 스킬의 원천이 ${evoN}명입니다. 부모 자리는 2개뿐이라 2명 이하로 줄이거나, 원천을 7명 이상 담아 일부를 빼고 고르게 하세요.` };
  if (reqs.length > 6) { const f = bpAutoPlanMany(cu, reqs); return f ? { ...f, reqs, skipped, total0: reqs.length } : { error: '조건을 모두 만족하는 배치가 없습니다.' }; }
  reqs.sort((a, b) => b.evo - a.evo);            // 부모 고정부터 놓아 가지치기
  const ch = { c: cu.chara }, at = {}, out = [];
  let best = null, tried = 0;
  const ok = (k, chara) => !BP_CONFLICT[k].some(o => (o === 'c' ? ch.c : at[o] && ch[o]) === chara);
  const dfs = i => {
    if (i === reqs.length) {
      tried++;
      const a = bpAffinityOf(ch);
      const par = (at.p1 ? 1 : 0) + (at.p2 ? 1 : 0);   // 같은 점수면 부모 자리를 채운 쪽
      if (!best || a.total > best.total || (a.total === best.total && par > best.par)) best = { ...a, par, at: { ...at }, excluded: out.slice() };
      return;
    }
    const r = reqs[i];
    if (skips > 0) { skips--; out.push(r); dfs(i + 1); out.pop(); skips++; }   // 이 원천은 빼고
    for (const k of r.evo ? ['p1', 'p2'] : BP_SLOTS) {
      if (at[k]) continue;
      for (const u of r.umas) {
        if (!ok(k, u.chara)) continue;
        at[k] = u.id; ch[k] = u.chara;
        dfs(i + 1);
        delete at[k]; delete ch[k];
      }
    }
  };
  dfs(0);
  if (!best) return { error: '조건을 모두 만족하는 배치가 없습니다. 같은 캐릭터(의상 무관)는 같은 가지에 함께 둘 수 없고, 육성마와 같은 캐릭터는 부모가 될 수 없습니다.' };
  return { ...best, reqs, skipped, tried, total0: reqs.length };
}
/** 원천이 7명 이상: 부모 둘을 모두 시도하고, 조부모는 가지마다 점수 상위 후보만 추려 끝까지 비교한다.
 *  (한 가지에 2자리뿐이라 각 가지 상위 4명 밖의 후보가 최적에 들 수 없다.) 진화 원천은 부모가 아니면 뺀다 */
function bpAutoPlanMany(cu, reqs) {
  const c = cu.chara;
  const items = reqs.flatMap((r, ri) => r.umas.map(u => ({ r, ri, u, ch: u.chara })));
  let best = null, tried = 0;
  const better = (t, n) => !best || t > best.total || (t === best.total && n > best.n);
  for (const P1 of items) for (const P2 of items) {
    if (P1.ri === P2.ri || P1.ch === P2.ch || P1.ch === c || P2.ch === c) continue;
    const base = relMemo(c, P1.ch) + relMemo(c, P2.ch) + relMemo(P1.ch, P2.ch);
    const pool = items.filter(g => g.ri !== P1.ri && g.ri !== P2.ri && !g.r.evo);
    const top = (P, k) => pool.filter(g => g.ch !== P.ch).map(g => ({ g, v: relMemo(c, P.ch, g.ch) }))
      .sort((a, b) => b.v - a.v).slice(0, k).map(x => x.g);
    const cand = [...new Set([...top(P1, 4), ...top(P2, 4)])];
    const pairs = P => {        // 한 가지의 조부모 두 자리(순서 무관, 빈 자리 포함)
      const ok = cand.filter(g => g.ch !== P.ch), out = [[]];
      ok.forEach((g, i) => { out.push([g]); for (let j = i + 1; j < ok.length; j++) if (ok[j].ri !== g.ri && ok[j].ch !== g.ch) out.push([g, ok[j]]); });
      return out.map(gs => ({ gs, v: gs.reduce((t, g) => t + relMemo(c, P.ch, g.ch), 0) }));
    };
    const A = pairs(P1), B = pairs(P2);
    for (const a of A) for (const b of B) {
      tried++;
      if (b.gs.some(g => a.gs.some(h => h.ri === g.ri))) continue;
      const t = base + a.v + b.v, n = a.gs.length + b.gs.length;
      if (better(t, n)) best = { total: t, n, b1: relMemo(c, P1.ch) + a.v, b2: relMemo(c, P2.ch) + b.v, pp: relMemo(P1.ch, P2.ch), P1, P2, a: a.gs, b: b.gs };
    }
  }
  if (!best) return null;
  const at = { p1: best.P1.u.id, p2: best.P2.u.id };
  const used = new Set([best.P1.ri, best.P2.ri]);
  [['g11', 'g12', best.a, best.P1], ['g21', 'g22', best.b, best.P2]].forEach(([k1, k2, gs, P]) => {
    gs.forEach((g, i) => { at[i ? k2 : k1] = g.u.id; used.add(g.ri); });
    for (const k of [k1, k2]) {    // 상위 후보로 못 채운 자리는 점수 0인 남은 원천으로 채운다
      if (at[k]) continue;
      const sib = UMA_BY_ID.get(at[k === k1 ? k2 : k1]);
      const g = items.find(x => !used.has(x.ri) && !x.r.evo && x.ch !== P.ch && (!sib || sib.chara !== x.ch));
      if (g) { at[k] = g.u.id; used.add(g.ri); }
    }
  });
  const ch = { c };
  for (const k in at) ch[k] = UMA_BY_ID.get(at[k]).chara;
  return { ...bpAffinityOf(ch), at, tried, excluded: reqs.filter((r, i) => !used.has(i)) };
}
function bpApplyPlan(plan) {
  const old = state.bp, byUma = new Map();
  for (const k of BP_SLOTS) if (old[k].uma) byUma.set(old[k].uma, old[k]);
  const fresh = uma => ({ uma, deck: emptyDeck(), inh: [], fac: [], red: null, wht: null, grn: null, ext: [] });
  for (const k of BP_SLOTS) {
    const id = plan.at[k];
    state.bp[k] = id ? (byUma.get(id) ? { ...byUma.get(id), uma: id } : fresh(id)) : fresh(null);
  }
  save(); renderBp(); renderCart();
}
async function bpAutoPlace() {
  const plan = bpAutoPlan();
  if (plan.error) { toast(plan.error); return; }
  const row = k => {
    const u = UMA_BY_ID.get(plan.at[k]);
    const r = u && plan.reqs.find(x => x.umas.some(v => v.id === u.id));
    const sk = r ? r.sids.map(sid => SKILLS[sid].name).join(', ') : '';
    const evo = r && r.evo && (k === 'p1' || k === 'p2') ? ' <b class="evo-mark">진화</b>' : '';
    return `<tr><th>${BP_NAME[k]}</th><td>${u ? `<b>${esc(u.name)}</b> <span class="muted">${esc(u.title)}</span>` : '<span class="muted">비움</span>'}</td><td class="muted">${esc(sk)}${evo}</td></tr>`;
  };
  const lost = BP_SLOTS.map(k => state.bp[k].uma).filter(id => id && !Object.values(plan.at).includes(id)).map(id => UMA_BY_ID.get(id)).filter(Boolean);
  const okGo = await askConfirm({
    title: '청사진 자동 배치',
    message: `<div class="auto-plan"><div class="auto-score">상성 <b>${affMark(plan.total)} ${plan.total}</b>
        <span class="muted">부모 1 가지 ${plan.b1} · 부모 2 가지 ${plan.b2} · 부모끼리 ${plan.pp}</span></div>
      <table>${BP_SLOTS.map(row).join('')}</table>
      <div class="muted small">육성마 ${esc(UMA_BY_ID.get(state.bp.c.uma).name)} 기준 · ${plan.tried}가지 배치 중 최대. 진화 가능한 계승 스킬의 원천은 부모 자리에 고정했습니다.
      이미 청사진에 있던 우마무스메는 편성·인자를 그대로 가지고 자리를 옮깁니다.${lost.length ? `<br><b>빠지는 우마무스메:</b> ${lost.map(u => esc(u.name)).join(', ')} (편성·인자도 함께 지워집니다 — 필요하면 먼저 저장하세요)` : ''}
      ${plan.excluded.length ? `<br><b>자리가 모자라 뺀 원천 ${plan.excluded.length}명</b> (원천 ${plan.total0}명 중 상성이 가장 높은 ${plan.total0 - plan.excluded.length}명 선택): ${plan.excluded.map(r => `${esc(r.umas[0].name)}(${r.sids.map(sid => esc(SKILLS[sid].name)).join(', ')})`).join(', ')}` : ''}
      ${plan.skipped.length ? `<br>이 서버에 원천이 없어 제외: ${plan.skipped.map(esc).join(', ')}` : ''}</div></div>`,
    ok: '이대로 배치',
  });
  if (okGo) { bpApplyPlan(plan); toast(`자동 배치 완료 — 상성 ${affMark(plan.total)} ${plan.total}`); }
}
$('btnAutoBp').addEventListener('click', bpAutoPlace);

function openSlotPicker(umaId, sid) {
  const u = UMA_BY_ID.get(umaId) || UMA_BY_ID.get(Number(umaId)); if (!u) return;
  slotFor = { uma: u.id, sid };
  $('bpSlotModal').hidden = false;
  renderSlotPicker();
}
function closeSlotPicker() { slotFor = null; $('bpSlotModal').hidden = true; }
function renderSlotPicker() {
  if (!slotFor) return;
  const u = UMA_BY_ID.get(slotFor.uma), s = SKILLS[slotFor.sid];
  $('bpSlotTitle').textContent = '청사진에 배치할 자리 고르기';
  $('bpSlotDesc').innerHTML = `<span class="who" data-uc="${u.id}">${u.img ? `<img src="${IMG_ROOT}${u.img}" alt="">` : ''}</span>
    <div><b>${esc(u.name)}</b> <span class="muted">${esc(u.title)}</span>
    <div class="muted">계승 스킬 <b>${esc(s ? s.name : '')}</b> 의 원천 — 놓을 자리를 누르세요. 이미 있는 자리는 바뀝니다.</div></div>`;
  const slot = k => {
    const n = state.bp[k], cu = UMA_BY_ID.get(n.uma), same = n.uma === u.id;
    const dup = !same && bpConflict(k, u.id);
    return `<button class="bps ${k}${same ? ' same' : ''}${cu ? ' filled' : ''}${dup ? ' blocked' : ''}" data-slot="${k}"${dup ? ` data-dup="${dup}" title="${BP_NAME[dup]}에 같은 캐릭터가 있어 둘 수 없습니다"` : ''}${cu ? ` data-uc="${cu.id}"` : ''}>
      <span class="ph">${cu && cu.img ? `<img src="${IMG_ROOT}${cu.img}" alt="">` : '＋'}</span>
      <span class="t"><span class="role">${BP_NAME[k]}</span><b>${cu ? esc(cu.name) : '비어 있음'}</b>${same ? '<em>여기에 있음</em>' : dup ? `<em class="no">${BP_NAME[dup]}과 중복</em>` : cu ? '<em>바꾸기</em>' : ''}</span>
    </button>`;
  };
  const cu = UMA_BY_ID.get(state.bp.c.uma);
  $('bpSlotBody').innerHTML = [1, 2].map(i => `<div class="branch">
      ${slot('p' + i)}<div class="kids">${slot(`g${i}1`)}${slot(`g${i}2`)}</div></div>`).join('') +
    `<div class="center-note">육성마: ${cu ? esc(cu.name) : '미선택'}</div>`;
  paintUmaColors();
}
function placeUma(k) {
  const n = state.bp[k], u = UMA_BY_ID.get(slotFor.uma);
  if (n.uma === u.id) { closeSlotPicker(); return; }
  const old = UMA_BY_ID.get(n.uma);
  // 캐릭터를 바꾸면 그 자리의 편성·인자는 남겨 둔다(사용자가 직접 지우도록) — 바뀐 사실만 알린다
  n.uma = u.id;
  save(); closeSlotPicker(); renderBp(); renderCart();
  toast(`${u.name} → 청사진 ${BP_NAME[k]}${old ? ` (${old.name} 대신)` : ''}`);
}
$('bpSlotBody').addEventListener('click', e => {
  const b = e.target.closest('[data-slot]'); if (!b) return;
  if (b.dataset.dup) { toast(`${BP_NAME[b.dataset.dup]}에 같은 캐릭터가 있습니다. 같은 트리 안에는 둘 수 없습니다.`); return; }
  placeUma(b.dataset.slot);
});
$('bpSlotClose').addEventListener('click', closeSlotPicker);
$('bpSlotModal').addEventListener('click', e => { if (e.target.id === 'bpSlotModal') closeSlotPicker(); });

// ---- 우마무스메 선택
let umaFor = null;
function openUmaPicker(k) {
  umaFor = k;
  $('umaTitle').textContent = `${BP_NAME[k]} · 우마무스메 선택`;
  $('umaSearch').value = '';
  $('umaModal').hidden = false;
  renderUmaPicker();
  $('umaSearch').focus();
}
function closeUmaPicker() { $('umaModal').hidden = true; }
function renderUmaPicker() {
  const q = normQ($('umaSearch').value);
  const cur = state.bp[umaFor].uma;
  const list = (window.UMAS || []).filter(u => umaServerOk(u) &&
    (!q || normQ(u.name + u.title + u.nameJp + (u.uniq && SKILLS[u.uniq] ? SKILLS[u.uniq].name : '')).includes(q)));
  $('umaGrid').innerHTML = list.length ? list.map(u => {
    const dup = bpConflict(umaFor, u.id);
    return `<div class="uma-pick${u.id === cur ? ' on' : ''}${dup ? ' blocked' : ''}" data-uma="${u.id}"${dup ? ` data-dup="${dup}"` : ''}
      title="${dup ? `${BP_NAME[dup]}에 같은 캐릭터가 있어 고를 수 없습니다` : esc(u.nameJp)}">
      ${srvTag(u)}${umaImg(u)}${dup ? `<span class="dup-note">${BP_NAME[dup]}과 중복</span>` : ''}
      <div class="nm">${esc(u.name)}</div><div class="sub">${esc(u.title)}</div></div>`;
  }).join('')
    : '<div class="empty-msg" style="grid-column:1/-1">조건에 맞는 우마무스메가 없습니다.</div>';
}
$('umaSearch').addEventListener('input', renderUmaPicker);
$('umaGrid').addEventListener('click', e => {
  const p = e.target.closest('[data-uma]'); if (!p) return;
  if (p.dataset.dup) { toast(`${BP_NAME[p.dataset.dup]}에 같은 캐릭터가 있습니다. 같은 트리 안에는 둘 수 없습니다.`); return; }
  state.bp[umaFor].uma = Number(p.dataset.uma);
  closeUmaPicker(); save(); renderBp();
});
$('btnUmaNone').addEventListener('click', () => { state.bp[umaFor].uma = null; closeUmaPicker(); save(); renderBp(); });
$('btnUmaClose').addEventListener('click', closeUmaPicker);
$('umaModal').addEventListener('click', e => { if (e.target.id === 'umaModal') closeUmaPicker(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('scanModal').hidden) closeScan();
  else if (!$('sktModal').hidden) closeSkt();
  else if (!$('presetModal').hidden) closePresets();
  else if (!$('bpSlotModal').hidden) closeSlotPicker();
  else if (!$('umaModal').hidden) closeUmaPicker();
  else if (!$('pickerModal').hidden) return;
  else if (!$('bpModal').hidden) closeBpNode();
  else if (!$('confirmModal').hidden) return;
  else if (bpOv && state.tab === 'bp') closeOverview();
}, true);  // 캡처 단계: 카드 선택창이 열려 있으면 그 창만 닫히게

// ---------------------------------------------------------------- 편성·청사진 저장
// 이름을 붙여 브라우저(localStorage)에 여러 개 저장해 두고 불러오거나 지운다
const PRESET_KEY = 'spk-presets';
const presets = (() => { try { return Object.assign({ deck: [], bp: [] }, JSON.parse(localStorage.getItem(PRESET_KEY) || '{}')); } catch { return { deck: [], bp: [] }; } })();
const savePresets = () => localStorage.setItem(PRESET_KEY, JSON.stringify(presets));
let presetKind = 'deck';
const PRESET_TITLE = { deck: '서포트 카드 편성 저장', bp: '청사진 저장' };
function openPresets(kind) {
  presetKind = kind;
  $('presetTitle').textContent = PRESET_TITLE[kind];
  $('presetName').value = '';
  $('presetName').placeholder = kind === 'deck' ? '예: 도쿄 2400 선행' : '예: 중거리 선행 청사진';
  $('presetModal').hidden = false;
  renderPresets();
  setTimeout(() => $('presetName').focus(), 30);
}
function closePresets() { $('presetModal').hidden = true; }
function presetSummary(kind, p) {
  if (kind === 'deck') return `<span class="ps-cards">${p.deck.map(d => { const c = d && CARD_BY_ID.get(d.id);
    return c && c.img ? `<img src="${IMG_CARD}${c.img}" alt="" title="${esc(c.name)}">` : '<i></i>'; }).join('')}</span>`;
  return `<span class="ps-umas">${BP_KEYS.map(k => { const u = UMA_BY_ID.get((p.bp[k] || {}).uma);
    return u ? `<span class="pu${k === 'c' ? ' c' : ''}" title="${BP_NAME[k]} ${esc(u.name)}">${umaImg(u)}</span>` : '<span class="pu e"></span>'; }).join('')}</span>`;
}
function renderPresets() {
  const list = presets[presetKind];
  $('presetList').innerHTML = list.length ? list.map((p, i) => `<div class="ps-row" data-i="${i}">
      <div class="ps-main"><b>${esc(p.name)}</b><span class="muted">${esc(p.at || '')}</span></div>
      ${presetSummary(presetKind, p)}
      <button class="ghost small" data-load="${i}">불러오기</button>
      <button class="ghost small" data-over="${i}" title="지금 내용으로 덮어쓰기">덮어쓰기</button>
      <button class="ps-del" data-del="${i}" title="삭제">✕</button></div>`).join('')
    : '<div class="empty-msg">아직 저장한 것이 없습니다. 위에 이름을 적고 저장하세요.</div>';
}
const nowText = () => { const d = new Date(); return `${fmtDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const presetData = kind => (kind === 'deck' ? { deck: JSON.parse(JSON.stringify(state.deck)) } : { bp: JSON.parse(JSON.stringify(state.bp)) });
$('presetSave').addEventListener('click', () => {
  const name = $('presetName').value.trim() || (presetKind === 'deck' ? '편성' : '청사진') + ' ' + (presets[presetKind].length + 1);
  presets[presetKind].unshift({ name, at: nowText(), ...presetData(presetKind) });
  savePresets(); renderPresets(); $('presetName').value = '';
  toast(`'${name}' 저장했습니다`);
});
$('presetName').addEventListener('keydown', e => { if (e.key === 'Enter') $('presetSave').click(); });
$('presetList').addEventListener('click', async e => {
  const list = presets[presetKind];
  const ld = e.target.closest('[data-load]'), ov = e.target.closest('[data-over]'), del = e.target.closest('[data-del]');
  if (ld) {
    const p = list[Number(ld.dataset.load)];
    if (presetKind === 'deck') state.deck = p.deck.map(d => (d && CARD_BY_ID.has(d.id) ? { ...d } : null));
    else BP_KEYS.forEach(k => { const n = p.bp[k] || {};
      state.bp[k] = { uma: UMA_BY_ID.has(n.uma) ? n.uma : null, deck: (n.deck || emptyDeck()).map(d => (d && CARD_BY_ID.has(d.id) ? { ...d } : null)),
        inh: (n.inh || []).filter(x => SKILLS[x]), fac: (n.fac || []).filter(x => SKILLS[x]), red: n.red || null, wht: n.wht || null, grn: n.grn || null, ext: extOk(n.ext) }; });
    closePresets(); onDeckChange(); toast(`'${p.name}' 불러왔습니다`);
  } else if (ov) {
    const p = list[Number(ov.dataset.over)];
    if (!await askConfirm({ title: '덮어쓸까요?', message: `'${esc(p.name)}'을(를) 지금 내용으로 바꿉니다.`, ok: '덮어쓰기' })) return;
    Object.assign(p, presetData(presetKind), { at: nowText() }); savePresets(); renderPresets();
  } else if (del) {
    const p = list[Number(del.dataset.del)];
    if (!await askConfirm({ title: '삭제할까요?', message: `'${esc(p.name)}'을(를) 지웁니다. 되돌릴 수 없습니다.`, ok: '삭제', danger: true })) return;
    list.splice(Number(del.dataset.del), 1); savePresets(); renderPresets();
  }
});
$('presetClose').addEventListener('click', closePresets);
$('presetModal').addEventListener('click', e => { if (e.target.id === 'presetModal') closePresets(); });
$('btnDeckPreset').addEventListener('click', () => openPresets('deck'));
$('bpPresetBtn').addEventListener('click', e => { e.stopPropagation(); openPresets('bp'); });

// ---------------------------------------------------------------- 이미지로 저장
// 화면 요소를 복제해 SVG(foreignObject)에 스타일·이미지와 함께 담고, 캔버스에 그려 PNG로 내려받는다(외부 라이브러리 없음)
let cssTextCache = null;
async function pageCss() {
  if (cssTextCache) return cssTextCache;
  try { cssTextCache = await fetch('style.css').then(r => { if (!r.ok) throw 0; return r.text(); }); }
  catch { cssTextCache = [...document.styleSheets].map(sh => { try { return [...sh.cssRules].map(r => r.cssText).join('\n'); } catch { return ''; } }).join('\n'); }
  return cssTextCache;
}
const dataUrlCache = new Map();
function toDataUrl(src) {
  if (!dataUrlCache.has(src)) dataUrlCache.set(src, fetch(src).then(r => r.blob()).then(b => new Promise((ok, no) => {
    const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); })));
  return dataUrlCache.get(src);
}
const attrEsc = t => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
async function exportImage(clone, w, h, filename) {
  const css = await pageCss();
  let missing = 0;
  await Promise.all([...clone.querySelectorAll('img')].map(async im => {
    im.removeAttribute('loading');
    try { im.setAttribute('src', await toDataUrl(im.src)); } catch { missing++; im.remove(); }
  }));
  const rootVars = getComputedStyle(document.documentElement);
  const vars = [...new Set(css.match(/--[\w-]+(?=\s*:)/g) || [])].map(v => `${v}:${rootVars.getPropertyValue(v)}`).join(';');
  const bodyFont = getComputedStyle(document.body).fontFamily.replace(/"/g, "'");
  const xml = new XMLSerializer().serializeToString(clone);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject x="0" y="0" width="100%" height="100%">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="${attrEsc(`${vars};font-family:${bodyFont};color:var(--text);font-size:14px;width:${w}px;height:${h}px`)}">` +
    `<style><![CDATA[${css.replace(/\]\]>/g, '')}]]></style>${xml}</div></foreignObject></svg>`;
  const bad = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror');
  if (bad) throw new Error('svg: ' + bad.textContent.slice(0, 200));
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const scale = Math.min(2, 4096 / Math.max(w, h));
  const cv = document.createElement('canvas'); cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
  const ctx = cv.getContext('2d'); ctx.scale(scale, scale); ctx.drawImage(img, 0, 0);
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('canvas');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return missing;
}
const fileStamp = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`; };
async function runExport(btn, make) {
  if (btn.disabled) return;
  btn.disabled = true; const old = btn.innerHTML; btn.innerHTML = '<span class="ic">⏳</span><span class="tx">저장 중…</span>';
  try {
    const missing = await make();
    toast(missing ? `이미지를 저장했습니다 (그림 ${missing}개는 불러오지 못해 빠졌습니다)` : '이미지를 저장했습니다');
  } catch (err) {
    console.error(err);
    toast('이미지를 만들지 못했습니다. 웹 서버(또는 GitHub Pages)로 열었을 때 동작합니다');
  } finally { btn.disabled = false; btn.innerHTML = old; }
}
// 청사진 화면 그대로(버튼·장바구니 제외)
function exportStage() {
  return runExport($('bpShotBtn'), () => {
    const st = $('bpStage'), w = st.clientWidth, h = st.clientHeight;
    const clone = st.cloneNode(true);
    clone.classList.remove('ov-open');
    clone.querySelectorAll('#bpOverview, .bp-ov-btn, .bp-cart-btn, .bp-tools, .bp-shot-ov').forEach(x => x.remove());
    clone.querySelectorAll('.bp-box.expanded').forEach(b => { b.classList.remove('expanded', 'collapsing'); b.style.height = b.dataset.hcss || b.style.height; b.style.transform = ''; });
    clone.style.width = w + 'px'; clone.style.height = h + 'px'; clone.style.margin = '0';
    clone.removeAttribute('id');
    return exportImage(clone, w, h, `청사진_${fileStamp()}.png`);
  });
}
// 펼치기 화면: 정렬된 박스 6개만(흐린 배경 없이)
function exportOverview() {
  return runExport($('bpShotOv'), () => {
    const st = $('bpStage'), w = st.clientWidth, grid = $('bpOvGrid');
    const wrap = document.createElement('div');
    wrap.className = 'bp-stage bp-shot-wrap';
    wrap.style.cssText = `width:${w}px;margin:0;aspect-ratio:auto;height:auto;overflow:visible;border:0;border-radius:0`;
    const g = grid.cloneNode(true);
    g.removeAttribute('id'); g.style.paddingTop = '2.2cqw';
    wrap.appendChild(g);
    // 화면 밖에 잠깐 붙여 실제 높이를 잰다
    wrap.style.position = 'fixed'; wrap.style.left = '-99999px'; wrap.style.top = '0';
    document.body.appendChild(wrap);
    const h = Math.ceil(wrap.scrollHeight);
    wrap.remove(); wrap.style.position = ''; wrap.style.left = ''; wrap.style.top = '';
    wrap.style.height = h + 'px';
    return exportImage(wrap, w, h, `청사진_펼치기_${fileStamp()}.png`);
  });
}
$('bpShotBtn').addEventListener('click', e => { e.stopPropagation(); exportStage(); });
$('bpShotOv').addEventListener('click', e => { e.stopPropagation(); exportOverview(); });

// ---------------------------------------------------------------- 청사진: 인자 스크린샷 인식 (factor_scan.js)
// 게임의 «우마무스메 상세 › 계승» 캡처를 읽어 본인·계승 근원 2명의 인자를 청사진 자리에 넣는다.
// 자리 고르기: 캡처에 한 명만 있으면 같은 캐릭터가 있는 자리(없으면 지금 연 자리), 여러 명이면
// 같은 캐릭터가 있는 자리를 먼저 쓰고 나머지는 순서대로(본인 → 연 자리, 계승 근원 → 그 아래 조부모 자리).
let scanRes = null;
let scanCands = null;
function scanCandidates() {
  if (scanCands) return scanCands;
  const sk = [], seen = new Set();
  for (const s of Object.values(SKILLS)) if (s.kind === 'common' && !seen.has(s.name)) { seen.add(s.name); sk.push({ key: s.id, name: s.name }); }
  const um = (window.UMAS || []).filter(u => u.uniq && SKILLS[u.uniq]).map(u => ({ key: u.id, name: SKILLS[u.uniq].name }));
  return (scanCands = { sk, um, ext: EXT_FAC.flatMap(f => [{ key: f.key, name: f.name }, ...(f.alias ? [{ key: f.key, name: f.alias }] : [])]), wht: Object.entries(WHT_NAME).map(([key, name]) => ({ key, name })),
    red: Object.entries(RED_NAME).map(([key, name]) => ({ key, name })) });
}
function scanTargets(k, umas) {
  const group = BP_PARENTS[k] ? [k, ...BP_PARENTS[k]] : [k];
  const same = (slot, u) => u && state.bp[slot].uma === u;
  if (umas.length === 1) return [group.find(x => same(x, umas[0])) || BP_SLOTS.find(x => same(x, umas[0])) || k];
  const res = umas.map(() => null), used = new Set();
  umas.forEach((u, i) => { const m = group.find(x => !used.has(x) && same(x, u)); if (m) { res[i] = m; used.add(m); } });
  umas.forEach((u, i) => {
    if (res[i]) return;
    const m = group[i] && !used.has(group[i]) ? group[i] : group.find(x => !used.has(x));
    if (m) { res[i] = m; used.add(m); }
  });
  return res;
}
/** 두 짧은 영문의 다른 정도(0 같음 ~ 1 다름) */
function levTail(a, b) {
  if (!a || !b) return 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] / Math.max(a.length, b.length);
}
function scanResolve(secs, k) {
  const C = scanCandidates(), M = FactorScan.bestMatch;
  const out = secs.map(s => {
    // 녹인자: 한국어로 읽은 것과 영어로 읽은 것 중 더 잘 맞는 쪽
    const um = s.grn && [M(s.grn.text, C.um, 0.6), s.grn.alt && M(s.grn.alt, C.um, 0.6)].filter(Boolean).sort((a, b) => b.sim - a.sim)[0];
    const w = s.wht && M(s.wht.text, C.wht, 0.4), r = s.red && M(s.red.text, C.red, 0.4);
    const got = new Set();
    const skills = s.skills.map(x => {
      // 스킬과 히든·시나리오 인자 이름 중 더 잘 맞는 쪽. 스킬은 0.78 미만이면 버린다(연전연승→완전연소 0.75 같은 오인 방지).
      // 어느 쪽에도 없는 것(읽지 못한 칸)은 넣지 않는다
      // 한국어로 읽은 것, 영어로 읽은 것, 둘을 낱말별로 섞은 것(한글 낱말은 한국어, 나머지는 영어: 'Legends 시나리오') 중 가장 잘 맞는 쪽
      const alt = x.alt ? x.alt.replace(/\$/g, 'S') : '';
      let mix = '';
      if (alt) {
        const kw = x.text.split(' '), aw = alt.split(' ');
        mix = kw.length === aw.length ? kw.map((w, i) => (/[가-힣]/.test(w) ? w : aw[i])).join(' ') : '';
      }
      const two = (cands, a, b) => [x.text, alt, mix].filter(Boolean).map(t => M(t, cands, a, b)).filter(Boolean).sort((p, q) => q.sim - p.sim)[0] || null;
      const m = two(C.sk, 0.78, 0.65);
      let e = two(C.ext, 0.72, 0.65);
      // 'OO 시나리오・SPD'처럼 뒤만 다른 인자: 뒷부분은 영어로 읽은 마지막 낱말과 가장 비슷한 것으로 고른다
      if (e && alt && e.name.includes('・')) {
        const head = e.name.split('・')[0], tail = (alt.split(/[\s・·\-]+/).pop() || '').toUpperCase();
        const sib = C.ext.filter(c => c.name.startsWith(head + '・'));
        const pick = sib.map(c => ({ c, d: 1 - levTail(c.name.split('・')[1].toUpperCase(), tail) })).sort((p, q) => q.d - p.d)[0];
        if (pick && pick.d > 0.3) e = { ...e, key: pick.c.key, name: pick.c.name };
      }
      const best = m && (!e || m.sim >= e.sim) ? m : e;
      const dup = best && got.has(best.key);
      if (best) got.add(best.key);
      const ok = best && !dup;
      return { text: x.text, star: x.star, sid: ok && best === m ? best.key : null, ext: ok && best === e ? best.key : null, on: !!ok };
    });
    return { uma: um ? um.key : null, grnText: s.grn ? s.grn.text : '',
      wht: w && s.wht.star ? { stat: w.key, star: s.wht.star } : null,
      red: r && s.red.star ? { apt: r.key, star: s.red.star } : null,
      grn: s.grn && s.grn.star ? { star: s.grn.star } : null, skills, target: null };
  });
  scanTargets(k, out.map(x => x.uma)).forEach((t, i) => { out[i].target = t; });
  return out;
}
function renderScan() {
  $('scanBody').innerHTML = scanRes.map((x, i) => {
    const u = UMA_BY_ID.get(x.uma);
    const opts = '<option value="">넣지 않음</option>' + BP_SLOTS.map(s => {
      const cu = UMA_BY_ID.get(state.bp[s].uma);
      return `<option value="${s}"${x.target === s ? ' selected' : ''}>${BP_NAME[s]}${cu ? ' · ' + esc(cu.name) : ''}</option>`;
    }).join('');
    const ok = x.skills.map((s, j) => [s, j]).filter(([s]) => s.sid || s.ext), bad = x.skills.filter(s => !s.sid && !s.ext);
    return `<div class="scan-sec${x.target ? '' : ' off'}">
      <div class="scan-sec-head">
        <div class="scan-who">${u ? `<span class="pic">${umaImg(u)}</span>` : '<span class="pic q">?</span>'}
          <div><div class="muted">${i === 0 ? '본인' : '계승 근원 ' + i}</div>${u ? `<b>${esc(u.name)}</b> <span class="muted">${esc(u.title)}</span>`
            : `<b class="err">캐릭터를 알아보지 못함</b> <span class="muted">${esc(x.grnText)}</span>`}</div></div>
        <label class="scan-target">넣을 자리 <select data-scan-target="${i}">${opts}</select></label>
      </div>
      <div class="scan-facs">
        ${x.wht ? `<span class="sf wht">청인자 ${whtText(x.wht)}</span>` : '<span class="sf miss">청인자 ?</span>'}
        ${x.red ? `<span class="sf red">적인자 ${redText(x.red)}</span>` : '<span class="sf miss">적인자 ?</span>'}
        ${x.grn && u ? `<span class="sf grn">녹인자 ${esc(SKILLS[u.uniq].name)} ${'★'.repeat(x.grn.star)}</span>` : ''}
      </div>
      <div class="scan-skills">${ok.map(([s, j]) => `<label class="scan-sk"><input type="checkbox" data-scan-sk="${i}:${j}"${s.on ? ' checked' : ''}>
        ${s.ext ? `<span class="ext-tag ${EXT_BY_KEY.get(s.ext).kind}">${EXT_BY_KEY.get(s.ext).grp}</span>` : ''}<span class="nm" title="${esc(s.sid ? SKILLS[s.sid].name : EXT_BY_KEY.get(s.ext).name)}">${esc(s.sid ? SKILLS[s.sid].name : EXT_BY_KEY.get(s.ext).name)}</span><span class="st">${'★'.repeat(s.star)}</span></label>`).join('') || '<span class="muted">흰 인자 없음</span>'}</div>
      ${bad.length ? `<div class="scan-skip" title="스킬·히든·레이스·시나리오 인자 목록에 없는 이름은 넣지 않습니다">읽지 못한 칸 ${bad.length}개: ${bad.map(s => esc(s.text || '?')).join(', ')}</div>` : ''}
    </div>`;
  }).join('');
}
const scanStatus = (t, p) => {
  $('scanStatus').innerHTML = `<span>${t}</span>` + (p != null ? `<div class="scan-bar"><i style="width:${Math.round(p * 100)}%"></i></div>` : '');
};
const SCAN_STEP = { 'loading tesseract core': 'OCR 엔진 불러오는 중', 'initializing tesseract': 'OCR 엔진 준비 중',
  'loading language traineddata': '한국어 글자 데이터 불러오는 중 (처음 한 번)', 'initializing api': 'OCR 준비 중',
  'recognizing text': '글자 읽는 중' };
function loadImageFile(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => res(im); im.onerror = () => rej(new Error('이미지를 열 수 없습니다'));
    im.src = url;
  });
}
async function scanRun(file) {
  const k = state.bpOpen;
  if (!k || k === 'c' || !file || !/^image\//.test(file.type)) return;
  scanRes = null;
  $('scanModal').hidden = false; $('scanApply').disabled = true; $('scanBody').innerHTML = '';
  scanStatus('이미지 여는 중', 0);
  try {
    const img = await loadImageFile(file);
    const raw = await FactorScan.analyze(img, (st, p) => scanStatus(SCAN_STEP[st] || st, p));
    scanRes = scanResolve(raw.sections, k);
    const n = scanRes.reduce((a, x) => a + x.skills.filter(s => s.sid).length, 0), ne = scanRes.reduce((a, x) => a + x.skills.filter(s => s.ext).length, 0);
    scanStatus(`${scanRes.length}명 · 스킬 인자 ${n}개, 레이스·히든·시나리오 인자 ${ne}개를 읽었습니다. 넣을 자리와 내용을 확인한 뒤 적용하세요.`);
    renderScan();
    $('scanApply').disabled = false;
  } catch (e) {
    scanStatus(`<span class="err">${esc(e.message || String(e))}</span>`);
  }
}
const closeScan = () => { $('scanModal').hidden = true; scanRes = null; };
$('bpScanBtn').addEventListener('click', () => { $('bpScanFile').value = ''; $('bpScanFile').click(); });
$('bpScanFile').addEventListener('change', e => scanRun(e.target.files[0]));
// 청사진 상세 창에 이미지를 끌어다 놓거나 붙여넣기(Ctrl+V)해도 인식 (육성마 자리는 인자가 없으므로 제외)
$('bpCard').addEventListener('dragover', e => { if (state.bpOpen && state.bpOpen !== 'c') e.preventDefault(); });
$('bpCard').addEventListener('drop', e => {
  if (!state.bpOpen || state.bpOpen === 'c') return;
  const f = [...(e.dataTransfer.files || [])].find(x => /^image\//.test(x.type));
  if (f) { e.preventDefault(); scanRun(f); }
});
document.addEventListener('paste', e => {
  if ($('bpModal').hidden || !state.bpOpen || state.bpOpen === 'c' || !$('scanModal').hidden) return;
  const it = [...(e.clipboardData && e.clipboardData.items || [])].find(x => /^image\//.test(x.type));
  if (it) { e.preventDefault(); scanRun(it.getAsFile()); }
});
$('scanBody').addEventListener('change', e => {
  if (!scanRes) return;
  const t = e.target.closest('[data-scan-target]');
  if (t) { scanRes[Number(t.dataset.scanTarget)].target = t.value || null; renderScan(); return; }
  const c = e.target.closest('[data-scan-sk]');
  if (c) { const [i, j] = c.dataset.scanSk.split(':').map(Number); scanRes[i].skills[j].on = c.checked; }
});
$('scanApply').addEventListener('click', () => {
  if (!scanRes) return;
  const tg = scanRes.map(x => x.target).filter(Boolean);
  if (new Set(tg).size !== tg.length) { toast('같은 자리에 두 명을 넣을 수 없습니다. 넣을 자리를 다시 골라 주세요.'); return; }
  const done = [];
  for (const x of scanRes) {
    const t = x.target; if (!t) continue;
    const n = state.bp[t];
    if (x.uma && n.uma !== x.uma) {
      const dup = bpConflict(t, x.uma);
      if (dup) toast(`${BP_NAME[dup]}에 같은 캐릭터가 있어 ${BP_NAME[t]}의 캐릭터는 바꾸지 않았습니다`);
      else n.uma = x.uma;
    }
    n.fac = x.skills.filter(s => s.on && s.sid).map(s => s.sid);
    n.ext = x.skills.filter(s => s.on && s.ext).map(s => s.ext);
    if (x.red) n.red = x.red;
    if (x.wht) n.wht = x.wht;
    if (x.grn && n.uma === x.uma) n.grn = x.grn;
    done.push(BP_NAME[t]);
  }
  closeScan(); save(); renderBp();
  toast(done.length ? `${done.join(', ')}에 인자를 넣었습니다` : '넣을 자리를 고르지 않아 아무것도 바꾸지 않았습니다');
});
$('scanClose').addEventListener('click', closeScan);
$('scanCancel').addEventListener('click', closeScan);
$('scanModal').addEventListener('click', e => { if (e.target.id === 'scanModal') closeScan(); });

// ---------------------------------------------------------------- 시작
renderCourseControls();
setTab(state.tab);
onDeckChange();
