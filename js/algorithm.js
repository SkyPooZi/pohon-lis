(function (global) {
  'use strict';

  const LIMITS = Object.freeze({
    maxItems: 40,
    maxDrawNodes: 600,
    maxSolutions: 300,
  });

  function parseSequence(text) {
    const tokens = String(text).split(/[\s,;|]+/).filter(Boolean);
    if (tokens.length === 0) {
      return { ok: false, error: 'Isi minimal satu bilangan, dipisah koma atau spasi.' };
    }
    if (tokens.length > LIMITS.maxItems) {
      return { ok: false, error: `Maksimal ${LIMITS.maxItems} bilangan. Kamu memasukkan ${tokens.length}.` };
    }
    const values = [];
    for (const token of tokens) {
      const value = Number(token);
      if (!Number.isFinite(value)) {
        return { ok: false, error: `"${token}" bukan bilangan. Pakai titik untuk desimal, contoh 2.5.` };
      }
      values.push(value);
    }
    return { ok: true, values };
  }

  function randomSequence(count, min, max) {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    const out = [];
    for (let i = 0; i < count; i++) out.push(lo + Math.floor(Math.random() * (hi - lo + 1)));
    return out;
  }

  function makeFollow(direction, strict) {
    if (direction === 'decreasing') return strict ? (a, b) => b < a : (a, b) => b <= a;
    return strict ? (a, b) => b > a : (a, b) => b >= a;
  }

  function dpAnalysis(seq, follow) {
    const n = seq.length;
    const endLen = new Array(n).fill(1);
    const heightFrom = new Array(n).fill(1);
    const chains = new Array(n).fill(1);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < i; j++) {
        if (follow(seq[j], seq[i]) && endLen[j] + 1 > endLen[i]) endLen[i] = endLen[j] + 1;
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) {
        if (!follow(seq[i], seq[j])) continue;
        if (heightFrom[j] + 1 > heightFrom[i]) {
          heightFrom[i] = heightFrom[j] + 1;
          chains[i] = chains[j];
        } else if (heightFrom[j] + 1 === heightFrom[i]) {
          chains[i] += chains[j];
        }
      }
    }
    const length = Math.max(...heightFrom);
    let count = 0;
    for (let i = 0; i < n; i++) if (heightFrom[i] === length) count += chains[i];
    return { endLen, heightFrom, length, count };
  }

  function countFullTreeSize(seq, follow) {
    const n = seq.length;
    const size = new Array(n).fill(1);
    let total = 1;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = i + 1; j < n; j++) if (follow(seq[i], seq[j])) size[i] += size[j];
    }
    for (let i = 0; i < n; i++) total += size[i];
    return total;
  }

  function buildTree(seq, follow, dp, options = {}) {
    const onlyLongest = !!options.onlyLongest;
    const maxNodes = options.maxNodes || Infinity;
    const n = seq.length;
    const nodes = [];
    let truncated = false;

    function createNode(index, parent) {
      return {
        id: -1,
        order: -1,
        index,
        value: index < 0 ? null : seq[index],
        depth: parent ? parent.depth + 1 : 0,
        parent,
        children: [],
        height: 0,
        onLongest: false,
        x: 0,
        y: 0,
      };
    }

    function grow(node) {
      node.id = node.order = nodes.length;
      nodes.push(node);
      for (let j = node.index + 1; j < n; j++) {
        if (node.index >= 0 && !follow(seq[node.index], seq[j])) continue;
        if (onlyLongest && dp.heightFrom[j] !== dp.length - node.depth) continue;
        if (nodes.length >= maxNodes) { truncated = true; return; }
        const child = createNode(j, node);
        node.children.push(child);
        grow(child);
        if (truncated) return;
      }
    }

    function computeHeight(node) {
      let h = 0;
      for (const c of node.children) {
        computeHeight(c);
        h = Math.max(h, c.height + 1);
      }
      node.height = h;
    }

    const root = createNode(-1, null);
    grow(root);
    computeHeight(root);
    for (const node of nodes) node.onLongest = node.depth + node.height === root.height;

    return { root, nodes, truncated };
  }

  function collectSolutions(root, limit) {
    const out = [];
    const maxDepth = root.height;
    (function walk(node, path) {
      if (out.length >= limit) return;
      if (node.depth === maxDepth) {
        out.push({
          indices: path.map((p) => p.index),
          values: path.map((p) => p.value),
          nodeIds: path.map((p) => p.id),
        });
        return;
      }
      for (const c of node.children) {
        if (c.depth + c.height === maxDepth) walk(c, path.concat(c));
      }
    })(root, []);
    return out;
  }

  function pathTo(node) {
    const path = [];
    for (let cur = node; cur && cur.parent; cur = cur.parent) path.unshift(cur);
    return path;
  }

  function solve(seq, options = {}) {
    const direction = options.direction === 'decreasing' ? 'decreasing' : 'increasing';
    const strict = options.strict !== false;
    const follow = makeFollow(direction, strict);

    const dp = dpAnalysis(seq, follow);
    const fullSize = countFullTreeSize(seq, follow);
    const autoPruned = !options.onlyLongest && fullSize > LIMITS.maxDrawNodes;
    const pruned = !!options.onlyLongest || autoPruned;

    const tree = buildTree(seq, follow, dp, { onlyLongest: pruned, maxNodes: LIMITS.maxDrawNodes });
    const solutions = collectSolutions(tree.root, LIMITS.maxSolutions);

    const vertices = tree.nodes.length;
    const edges = tree.nodes.reduce((sum, node) => sum + node.children.length, 0);
    const leaves = tree.nodes.filter((node) => node.children.length === 0).length;
    const complete = !tree.truncated && solutions.length < LIMITS.maxSolutions;

    return {
      seq,
      direction,
      strict,
      dp,
      tree: { ...tree, pruned, autoPruned },
      solutions,
      length: tree.root.height,
      stats: { vertices, edges, leaves, height: tree.root.height, fullSize },
      checks: {
        lengthMatchesDP: tree.root.height === dp.length,
        countMatchesDP: complete ? solutions.length === dp.count : null,
        edgesEqualVMinus1: edges === vertices - 1,
      },
    };
  }

  const api = {
    LIMITS, parseSequence, randomSequence, makeFollow, dpAnalysis,
    countFullTreeSize, buildTree, collectSolutions, pathTo, solve,
  };
  global.LISAlgo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
