const { diffArrays } = require("diff");
function lines(s) {
  return s === "" ? [] : s.split(/\r\n?|\n/);
}
function normalize(s, o) {
  if (o.ws) s = s.replace(/\s+/gu, "");
  return o.ic ? s.toLowerCase() : s;
}
function tokens(s, o) {
  const result = [];
  for (const m of s.matchAll(
    o.char ? /./gu : /[\p{L}\p{M}\p{N}_]+|\s+|[^\s\p{L}\p{M}\p{N}_]/gu,
  )) {
    const key = normalize(m[0], o);
    if (key) result.push({ key, start: m.index, end: m.index + m[0].length });
  }
  return result;
}
function inline(a, b, o) {
  if (a.length + b.length > 12000) return [[], []];
  const x = tokens(a, o),
    y = tokens(b, o);
  const parts = diffArrays(x, y, {
    comparator: (a, b) => a.key === b.key,
    maxEditLength: 600,
  });
  const spans = [[], []];
  for (const p of parts || []) {
    if (p.added || p.removed)
      spans[p.added ? 1 : 0].push([p.value[0].start, p.value.at(-1).end]);
  }
  return spans;
}
function compare(left, right, o = {}) {
  const a = lines(left),
    b = lines(right);
  const parts = diffArrays(
    a.map((s) => normalize(s, o)),
    b.map((s) => normalize(s, o)),
    { timeout: 1800, maxEditLength: 8000 },
  );
  if (!parts)
    throw Error("Too many differences. Try comparing smaller sections.");
  const stats = [0, 0, 0],
    groups = [];
  let i = 0,
    j = 0;
  for (let k = 0; k < parts.length;) {
    const p = parts[k++];
    if (!p.added && !p.removed) {
      i += p.count;
      j += p.count;
      continue;
    }
    let del = p.removed ? p.count : 0,
      add = p.added ? p.count : 0;
    while (parts[k]?.added || parts[k]?.removed) {
      const q = parts[k++];
      if (q.added) add += q.count;
      else del += q.count;
    }
    const n = Math.min(del, add);
    const marks = [];
    for (let t = 0; t < n; t++) marks.push(inline(a[i + t], b[j + t], o));
    groups.push({ start: [i, j], size: [del, add], marks });
    stats[0] += add - n;
    stats[1] += del - n;
    stats[2] += n;
    i += del;
    j += add;
  }
  return { stats, groups };
}
module.exports = { compare, lines };
