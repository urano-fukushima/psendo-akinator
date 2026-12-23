// 擬似アキネーター 判定エンジン（ジャンル共通・AI不使用のルールベース）
(function () {
  const ANSWERS = [
    { label: "はい", value: 2 },
    { label: "たぶんそう", value: 1 },
    { label: "わからない", value: 0 },
    { label: "たぶん違う", value: -1 },
    { label: "いいえ", value: -2 }
  ];
  const CORE_MULT = 1.5;

  // 候補＝「系統×重さ」の組み合わせ。属性は梅竹松3本の平均
  function buildCandidates(items, attrs) {
    const map = new Map();
    for (const it of items) {
      const key = it.family + "|" + it.weight;
      if (!map.has(key)) map.set(key, { key, family: it.family, weight: it.weight, items: [] });
      map.get(key).items.push(it);
    }
    const cands = [...map.values()];
    for (const c of cands) {
      c.attrs = {};
      for (const a of attrs) {
        c.attrs[a] = c.items.reduce((s, it) => s + it.attrs[a], 0) / c.items.length;
      }
      c.score = 0;
    }
    return cands;
  }

  // 質問がその候補に与える影響（属性は1〜5、3を中心に-1〜+1へ）
  function effect(q, cand) {
    let e = 0;
    for (const [a, w] of Object.entries(q.weights)) e += w * (cand.attrs[a] - 3) / 2;
    return e;
  }

  function probabilities(cands) {
    const T = 0.6;
    const max = Math.max(...cands.map(c => c.score));
    const ex = cands.map(c => Math.exp((c.score - max) / T));
    const sum = ex.reduce((a, b) => a + b, 0);
    return ex.map(x => x / sum);
  }

  class Engine {
    constructor(data, questions, config) {
      this.cfg = config;
      this.attrs = data.attributes;
      this.cands = buildCandidates(data.items, this.attrs);
      this.questions = questions;
      this.asked = [];
    }
    // 次の質問：重要質問を先に、その中で上位候補を最もよく分ける質問を選ぶ
    next() {
      if (this.isDone()) return null;
      const left = this.questions.filter(q => !this.asked.some(a => a.q.id === q.id));
      const pool = left.some(q => q.core) ? left.filter(q => q.core) : left;
      const p = probabilities(this.cands);
      let best = null, bestVar = -1;
      for (const q of pool) {
        const es = this.cands.map(c => effect(q, c));
        const mean = es.reduce((s, e, i) => s + p[i] * e, 0);
        const v = es.reduce((s, e, i) => s + p[i] * (e - mean) ** 2, 0);
        if (v > bestVar) { bestVar = v; best = q; }
      }
      return best;
    }
    // 各候補が「その質問にどう答えそうか」を予測し、実際の回答とのずれが小さい候補ほど高得点
    // 「わからない」は情報なしとして点数に入れない
    rescore() {
      for (const c of this.cands) {
        c.score = 0;
        for (const { q, value } of this.asked) {
          if (value === 0) continue;
          const m = q.core ? CORE_MULT : 1;
          const predicted = Math.max(-1, Math.min(1, effect(q, c)));
          c.score -= m * (value / 2 - predicted) ** 2;
        }
      }
    }
    answer(q, value) {
      this.asked.push({ q, value });
      this.rescore();
    }
    undo() {
      const last = this.asked.pop();
      this.rescore();
      return last ? last.q : null;
    }
    ranking() {
      const p = probabilities(this.cands);
      return this.cands.map((c, i) => ({ c, p: p[i] })).sort((a, b) => b.p - a.p);
    }
    isDone() {
      const n = this.asked.length;
      if (n >= this.cfg.maxQuestions || n >= this.questions.length) return true;
      if (n < this.cfg.minQuestions) return false;
      const r = this.ranking();
      return r[0].p - r[1].p >= this.cfg.stopGap;
    }
    result() {
      const top = this.ranking()[0].c;
      const order = { "梅": 0, "竹": 1, "松": 2 };
      return { family: top.family, weight: top.weight, items: [...top.items].sort((a, b) => order[a.tier] - order[b.tier]) };
    }
  }

  function amazonUrl(item, tag) {
    if (item.link === "dp" && item.asin) {
      return "https://www.amazon.co.jp/dp/" + item.asin + "/?tag=" + encodeURIComponent(tag);
    }
    const kw = item.keyword || (item.brand + " " + item.name);
    return "https://www.amazon.co.jp/s?k=" + encodeURIComponent(kw) + "&tag=" + encodeURIComponent(tag);
  }

  window.PseudoAkinator = { Engine, ANSWERS, amazonUrl };
})();
