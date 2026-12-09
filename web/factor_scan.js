// 인자 스크린샷 인식 — 게임의 '우마무스메 상세 › 계승' 화면 캡처에서 인물별 청·적·녹·흰 인자를 읽는다.
//
// 화면 구조(한섭 기준):
//   인물마다 [청인자(파랑) | 적인자(분홍)] 줄로 시작하고, 다음 줄 왼쪽이 녹인자(초록 = 고유 스킬),
//   그 뒤로 회색 칸(흰 인자: 스킬·레이스·시나리오)이 두 줄씩 이어진다. 칸 아래쪽에 별 3개(노랑 = 채워짐).
//   위에서부터 본인 → 계승 근원 1 → 계승 근원 2 순서. 한 명만 찍힌 캡처도 같은 규칙으로 읽힌다.
// 색·위치·별은 픽셀로 바로 판정하고, 글자만 OCR(Tesseract.js, 한국어)로 읽은 뒤 이 사이트의 이름 목록에서
// 가장 비슷한 이름으로 맞춘다(스킬·히든·시나리오 인자 목록에 없는 레이스 인자는 버린다).
(function () {
  'use strict';
  // OCR 엔진은 사이트에 함께 올린 파일을 쓴다(web/vendor/tesseract: tesseract.js 5.1.1, 한국어·영어 4.0.0_best_int).
  // 처음 쓸 때 한 번 받고, 한국어 데이터는 브라우저(IndexedDB)에 저장되어 다음부터 빠르다.
  const VENDOR = new URL('vendor/tesseract/', document.baseURI).href;
  const TESS_SRC = VENDOR + 'tesseract.min.js';
  const workers = {};

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = () => rej(new Error('OCR 엔진을 불러오지 못했습니다'));
      document.head.appendChild(s);
    });
  }
  /** lang: 'kor'(스킬·인자 이름) | 'eng'(영어 고유기 이름용 — 한국어와 섞으면 한글이 영문으로 잘못 읽혀 따로 둔다) */
  function getWorker(lang, onProg) {
    if (!workers[lang]) {
      workers[lang] = (async () => {
        if (!window.Tesseract) await loadScript(TESS_SRC);
        const w = await window.Tesseract.createWorker(lang, 1, {
          workerPath: VENDOR + 'worker.min.js', corePath: VENDOR, langPath: VENDOR,
          logger: m => onProg && m.status && m.status !== 'recognizing text' && onProg(m.status, m.progress || 0),
        });
        await w.setParameters({ tessedit_pageseg_mode: '7', preserve_interword_spaces: '1' });  // 7 = 한 줄
        return w;
      })().catch(e => { delete workers[lang]; throw e; });
    }
    return workers[lang];
  }

  // ---- 픽셀 분류: B 파랑(청인자) P 분홍(적인자) G 초록(녹인자) g 회색 칸(흰 인자) . 그 밖
  function cls(r, g, b) {
    if (b > 200 && r < 160 && g > 140 && b - r > 60) return 'B';
    if (r > 200 && g < 160 && b > 140 && r - g > 60) return 'P';
    if (g > 170 && r < 200 && b < 130 && g - b > 70) return 'G';
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx - mn < 12 && mx >= 200 && mx <= 237) return 'g';
    return '.';
  }
  const isYellow = (r, g, b) => r > 200 && g > 130 && b < 110 && r - b > 110;

  function imageData(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    return { canvas: c, data: x.getImageData(0, 0, c.width, c.height) };
  }

  /** 칸 배치 찾기 → { cols: [[왼x0,x1],[오x0,x1]], rows: [{y0,y1,L,R}] } */
  function findLayout(D) {
    const W = D.width, H = D.height, d = D.data;
    const at = (x, y) => { const i = (y * W + x) * 4; return cls(d[i], d[i + 1], d[i + 2]); };
    // 1) 청인자|적인자 줄: 한 줄 안에 긴 파랑 구간과 긴 분홍 구간이 함께 있는 y
    const heads = [];
    for (let y = 0; y < H; y += 2) {
      let run = null, best = { B: null, P: null };
      for (let x = 0; x <= W; x++) {
        const k = x < W ? at(x, y) : '.';
        if (run && k === run.k) { run.x1 = x; continue; }
        if (run && (run.k === 'B' || run.k === 'P') && run.x1 - run.x0 > 0.2 * W &&
            (!best[run.k] || run.x1 - run.x0 > best[run.k][1] - best[run.k][0])) best[run.k] = [run.x0, run.x1];
        run = { k, x0: x, x1: x };
      }
      if (best.B && best.P && best.B[1] < best.P[0]) heads.push({ y, B: best.B, P: best.P });
    }
    if (!heads.length) return null;
    const med = a => a.slice().sort((p, q) => p - q)[a.length >> 1];
    const cols = [[med(heads.map(h => h.B[0])), med(heads.map(h => h.B[1]))],
                  [med(heads.map(h => h.P[0])), med(heads.map(h => h.P[1]))]];
    // 2) 줄 나누기: 각 열의 안쪽 띠에서 한 종류가 45% 이상이면 그 종류의 칸
    const band = (y, [x0, x1]) => {
      const a = Math.round(x0 + (x1 - x0) * 0.06), b = Math.round(x1 - (x1 - x0) * 0.06);
      const cnt = { B: 0, P: 0, G: 0, g: 0 };
      for (let x = a; x < b; x++) { const k = at(x, y); if (k !== '.') cnt[k]++; }
      let best = '.', bv = 0;
      for (const k in cnt) if (cnt[k] > 0.45 * (b - a) && cnt[k] > bv) { best = k; bv = cnt[k]; }
      return best;
    };
    // 칸이 있는 y를 이어 붙여 줄로 만든다. 긴 글자가 지나는 몇 줄은 칸 색이 45%에 못 미쳐 빈 줄처럼 보이므로
    // 짧은 틈(6px 이하)은 메운다. 줄의 칸 종류는 그 줄에서 가장 많이 나온 종류.
    const lines = [];
    for (let y = 0; y < H; y++) lines.push([band(y, cols[0]), band(y, cols[1])]);
    const runs = [];
    let cur = null, gap = 0;
    const GAP = Math.max(3, Math.round(W * 0.006));
    const close = () => {
      if (!cur) return;
      const pick = c => { let b = '.', bv = 0; for (const k in c) if (c[k] > bv) { b = k; bv = c[k]; } return bv > (cur.y1 - cur.y0 + 1) * 0.3 ? b : '.'; };
      runs.push({ y0: cur.y0, y1: cur.y1, L: pick(cur.c[0]), R: pick(cur.c[1]) });
      cur = null;
    };
    for (let y = 0; y < H; y++) {
      const [l, r] = lines[y];
      if (l === '.' && r === '.') { if (cur && ++gap > GAP) close(); continue; }
      if (!cur) cur = { y0: y, y1: y, c: [{}, {}] };
      gap = 0; cur.y1 = y;
      if (l !== '.') cur.c[0][l] = (cur.c[0][l] || 0) + 1;
      if (r !== '.') cur.c[1][r] = (cur.c[1][r] || 0) + 1;
    }
    close();
    // 칸 높이: 청인자 줄 높이가 기준. 너무 낮거나 높은 띠(경계선·버튼·머리 부분)는 버린다
    const headRuns = runs.filter(r => r.L === 'B' && r.R === 'P');
    if (!headRuns.length) return null;
    const hh = med(headRuns.map(r => r.y1 - r.y0));
    const rows = runs.filter(r => r.y1 - r.y0 >= hh * 0.6 && r.y1 - r.y0 <= hh * 1.4);
    // 칸의 실제 좌우 끝(파랑·분홍 구간은 왼쪽 아이콘 뒤에서 시작하므로, 바탕색이 나올 때까지 넓힌다)
    const h0 = headRuns[0], ym = Math.round((h0.y0 + h0.y1) / 2);
    const isBg = x => { const i = (ym * W + x) * 4, mx = Math.max(d[i], d[i + 1], d[i + 2]); return mx - Math.min(d[i], d[i + 1], d[i + 2]) < 6 && mx >= 239; };
    for (const c of cols) {
      while (c[0] > 0 && !isBg(c[0] - 1)) c[0]--;
      while (c[1] < W - 1 && !isBg(c[1] + 1)) c[1]++;
    }
    return { cols, rows, hh };
  }

  /** 칸 아래쪽의 채워진 별 개수(0~3). 왼쪽 아이콘(노란 원)은 위치로 걸러낸다 */
  function countStars(D, x0, x1, y0, y1) {
    const W = D.width, d = D.data, w = x1 - x0;
    const a = Math.round(x0 + w * 0.3), b = Math.round(x0 + w * 0.82);
    const ys = Math.round(y0 + (y1 - y0) * 0.55);
    const minW = Math.max(3, w * 0.025);
    let n = 0, run = 0;
    for (let x = a; x <= b + 1; x++) {
      let hit = 0;
      if (x <= b) for (let y = ys; y <= y1; y++) { const i = (y * W + x) * 4; if (isYellow(d[i], d[i + 1], d[i + 2])) { hit++; if (hit > 1) break; } }
      if (hit > 1) run++;
      else { if (run >= minW) n++; run = 0; }
    }
    return Math.min(3, n);
  }

  /** 글자 부분만 잘라 흰 바탕·검은 글자로 3배 키운 캔버스.
   *  회색 칸: 갈색 글자 → 바탕보다 어두운 만큼 진하게. 파랑·분홍·초록 칸: 흰 글자(갈색 테두리) → 흰 정도만 본다.
   *  아래쪽 별(노랑)은 지운다. 원래 크기에서 진하기를 정한 뒤 부드럽게 키운다(이진화는 Tesseract가 한다). */
  function textCanvas(D, x0, x1, y0, y1, colored, opt) {
    opt = opt || {};
    const W = D.width, d = D.data, w = x1 - x0, h = y1 - y0;
    const a = Math.round(x0 + w * 0.125), b = Math.round(x1 - w * 0.03);
    const ya = Math.round(y0 + h * (opt.top != null ? opt.top : 0.08)), yb = Math.round(y0 + h * (opt.bot != null ? opt.bot : 0.64));
    const cw = b - a, ch = yb - ya, S = opt.scale || 3, PAD = 14;
    const val = i => colored ? Math.min(d[i], d[i + 1], d[i + 2]) : 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const hist = new Array(256).fill(0);
    for (let y = ya; y < yb; y++) for (let x = a; x < b; x++) hist[Math.round(val((y * W + x) * 4))]++;
    const bg = hist.indexOf(Math.max(...hist));
    const lo = colored ? 70 : 22, hi = colored ? 125 : 85;   // 색 칸 오른쪽의 옅은 빗금 장식은 흰 글자보다 훨씬 덜 밝다
    const src = document.createElement('canvas'); src.width = cw + PAD * 2; src.height = ch + PAD * 2;
    const sx = src.getContext('2d'), sim = sx.createImageData(src.width, src.height), sd = sim.data;
    sd.fill(255);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const i = ((ya + y) * W + a + x) * 4;
      let v = 0;
      if (!isYellow(d[i], d[i + 1], d[i + 2])) v = colored ? val(i) - bg : bg - val(i);
      const t = v <= lo ? 255 : v >= hi ? 0 : Math.round(255 * (1 - (v - lo) / (hi - lo)));
      const j = ((y + PAD) * src.width + x + PAD) * 4;
      sd[j] = sd[j + 1] = sd[j + 2] = t;
    }
    sx.putImageData(sim, 0, 0);
    const out = document.createElement('canvas'); out.width = src.width * S; out.height = src.height * S;
    const o = out.getContext('2d');
    o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
    o.drawImage(src, 0, 0, out.width, out.height);
    return out;
  }

  /** 스크린샷 → { sections: [{ wht, red, grn, skills: [{text, star}] }] } (글자는 아직 OCR 전 원문) */
  async function analyze(img, onProg) {
    const { data: D } = imageData(img);
    const lay = findLayout(D);
    if (!lay) throw new Error('인자 칸을 찾지 못했습니다. 게임의 «우마무스메 상세 › 계승» 화면 캡처인지 확인해 주세요.');
    const chips = [];   // { sec, kind: 'wht'|'red'|'grn'|'skill', box }
    let sec = -1;
    for (const r of lay.rows) {
      if (r.L === 'B' && r.R === 'P') sec++;
      if (sec < 0) continue;
      const box = side => ({ x0: lay.cols[side][0], x1: lay.cols[side][1], y0: r.y0, y1: r.y1 });
      if (r.L === 'B' && r.R === 'P') { chips.push({ sec, kind: 'wht', box: box(0) }, { sec, kind: 'red', box: box(1) }); continue; }
      if (r.L === 'G') chips.push({ sec, kind: 'grn', box: box(0) });
      else if (r.L === 'g') chips.push({ sec, kind: 'skill', box: box(0) });
      if (r.R === 'g') chips.push({ sec, kind: 'skill', box: box(1) });
    }
    const kor = await getWorker('kor', onProg);
    const out = Array.from({ length: sec + 1 }, () => ({ wht: null, red: null, grn: null, skills: [] }));
    const read = async (w, cv) => ((await w.recognize(cv)).data.text || '').replace(/\s+/g, ' ').trim();
    let done = 0;
    for (const c of chips) {
      const { x0, x1, y0, y1 } = c.box;
      const star = countStars(D, x0, x1, y0, y1);
      const cv = textCanvas(D, x0, x1, y0, y1, c.kind !== 'skill');
      const item = { text: await read(kor, cv), star };
      // 영어가 섞인 이름(영어 고유기, S2000·SMS·Legends 시나리오 등)은 한국어 OCR에서 숫자·이상한 글자로 깨지므로 영어로도 읽어 둔다
      if (c.kind === 'grn' || (c.kind === 'skill' && /[0-9A-Za-z]|[ㄱ-ㅣ]|시나리오./.test(item.text))) item.alt = await read(await getWorker('eng', onProg), cv);
      if (c.kind === 'skill') out[c.sec].skills.push(item); else out[c.sec][c.kind] = item;
      onProg && onProg('글자 읽는 중', ++done / chips.length);
    }
    return { sections: out };
  }

  // ---- 이름 맞추기: 한글을 자모로 풀어 편집 거리로 비교
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ',
    JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
  function jamo(s) {
    let o = '';
    for (const ch of s) {
      const c = ch.charCodeAt(0) - 0xac00;
      if (c >= 0 && c < 11172) o += CHO[Math.floor(c / 588)] + JUNG[Math.floor((c % 588) / 28)] + (c % 28 ? JONG[c % 28] : '');
      else o += ch;
    }
    return o;
  }
  /** 비교용 정리: 공백 제거, 가운뎃점 통일, 끝의 O·0·〇 → ○ */
  function norm(s) {
    return (s || '').replace(/\s+/g, '').replace(/[·.ㆍ･•]/g, '・').replace(/[|]/g, '')
      .replace(/[O0o〇◯ㅇ()]+$/, '○').replace(/[@©®]$/, '◎').toLowerCase();
  }
  function lev(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  /** a의 글자가 b 안에 순서대로 다 들어 있나(OCR이 글자를 빠뜨리기만 한 경우: '고독한 대' ⊂ '고독한 늑대') */
  function subseq(a, b) {
    let j = 0;
    for (let i = 0; i < b.length && j < a.length; i++) if (a[j] === b[i]) j++;
    return j === a.length;
  }
  /** 후보 [{key, name}] 중 가장 비슷한 것 → {key, name, sim} | null.
   *  dropMin: 유사도가 minSim에 못 미쳐도, 읽은 글자가 후보에서 몇 글자 빠진 꼴이면 이 값까지는 받아 준다 */
  function bestMatch(text, cands, minSim, dropMin) {
    const t = jamo(norm(text));
    if (!t) return null;
    let best = null, drop = null;
    for (const c of cands) {
      const k = c._j || (c._j = jamo(norm(c.name)));
      const sim = 1 - lev(t, k) / Math.max(t.length, k.length);
      if (!best || sim > best.sim) best = { key: c.key, name: c.name, sim };
      if (dropMin && sim >= dropMin && t.length >= 4 && subseq(t, k) && (!drop || sim > drop.sim)) drop = { key: c.key, name: c.name, sim };
    }
    if (best && best.sim >= minSim) return best;
    return drop;
  }

  window.FactorScan = { analyze, bestMatch, norm, jamo, findLayout, countStars, textCanvas, imageData };
})();
