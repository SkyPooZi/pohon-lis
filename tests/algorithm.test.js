const assert = require('node:assert');
const Algo = require('../js/algorithm.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('ok  ' + name);
}

function bruteForce(seq, follow) {
  const n = seq.length;
  let best = 0;
  let count = 0;
  for (let mask = 1; mask < 1 << n; mask++) {
    const picked = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) picked.push(seq[i]);
    let valid = true;
    for (let k = 1; k < picked.length && valid; k++) valid = follow(picked[k - 1], picked[k]);
    if (!valid) continue;
    if (picked.length > best) { best = picked.length; count = 1; }
    else if (picked.length === best) count++;
  }
  return { best, count };
}

test('contoh slide: 4, 1, 13, 7, 0, 2, 8, 11, 3', () => {
  const seq = [4, 1, 13, 7, 0, 2, 8, 11, 3];
  const r = Algo.solve(seq, {});
  assert.strictEqual(r.length, 4);
  assert.deepStrictEqual(r.solutions.map((s) => s.values), [
    [4, 7, 8, 11],
    [1, 7, 8, 11],
    [1, 2, 8, 11],
    [0, 2, 8, 11],
  ]);
  assert.strictEqual(r.dp.count, 4);
  assert.ok(r.checks.lengthMatchesDP && r.checks.countMatchesDP && r.checks.edgesEqualVMinus1);
});

test('jumlah simpul tree penuh sama dengan hitungan rumus', () => {
  const seq = [4, 1, 13, 7, 0, 2, 8, 11, 3];
  const r = Algo.solve(seq, {});
  assert.strictEqual(r.stats.vertices, r.stats.fullSize);
  assert.strictEqual(r.stats.edges, r.stats.vertices - 1);
});

test('semua nilai sama, mode ketat: panjang 1', () => {
  const r = Algo.solve([5, 5, 5], {});
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r.dp.count, 3);
});

test('semua nilai sama, mode longgar: panjang n', () => {
  const r = Algo.solve([5, 5, 5], { strict: false });
  assert.strictEqual(r.length, 3);
  assert.strictEqual(r.dp.count, 1);
});

test('mode menurun', () => {
  const r = Algo.solve([9, 8, 7, 1, 2], { direction: 'decreasing' });
  assert.deepStrictEqual(r.solutions[0].values, [9, 8, 7, 1]);
});

test('mode hanya jalur terpanjang menghasilkan solusi yang sama', () => {
  const seq = [4, 1, 13, 7, 0, 2, 8, 11, 3];
  const full = Algo.solve(seq, {});
  const pruned = Algo.solve(seq, { onlyLongest: true });
  assert.deepStrictEqual(pruned.solutions.map((s) => s.values), full.solutions.map((s) => s.values));
  assert.ok(pruned.stats.vertices < full.stats.vertices);
});

test('input besar otomatis dipangkas', () => {
  const seq = Array.from({ length: 20 }, (_, i) => i + 1);
  const r = Algo.solve(seq, {});
  assert.ok(r.tree.autoPruned);
  assert.strictEqual(r.length, 20);
  assert.strictEqual(r.stats.fullSize, 2 ** 20);
});

test('parseSequence', () => {
  assert.deepStrictEqual(Algo.parseSequence('1, 2;3  -4 2.5').values, [1, 2, 3, -4, 2.5]);
  assert.strictEqual(Algo.parseSequence('1, a').ok, false);
  assert.strictEqual(Algo.parseSequence('   ').ok, false);
  assert.strictEqual(Algo.parseSequence(new Array(41).fill(1).join(',')).ok, false);
});

test('cocok dengan brute force pada 300 urutan acak', () => {
  for (let t = 0; t < 300; t++) {
    const n = 1 + Math.floor(Math.random() * 11);
    const seq = Algo.randomSequence(n, -5, 9);
    for (const direction of ['increasing', 'decreasing']) {
      for (const strict of [true, false]) {
        const follow = Algo.makeFollow(direction, strict);
        const expected = bruteForce(seq, follow);
        const r = Algo.solve(seq, { direction, strict });
        assert.strictEqual(r.length, expected.best, `panjang ${JSON.stringify({ seq, direction, strict })}`);
        assert.strictEqual(r.dp.count, expected.count, `jumlah ${JSON.stringify({ seq, direction, strict })}`);
        assert.strictEqual(r.solutions.length, expected.count);
        assert.ok(r.checks.edgesEqualVMinus1);
      }
    }
  }
});

console.log(`\n${passed} kelompok uji lulus`);
