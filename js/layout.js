(function (global) {
  'use strict';

  const NODE_RADIUS = 15;
  const X_GAP = 36;
  const Y_GAP = 76;

  function layoutTree(nodes, root) {
    let nextLeaf = 0;

    (function place(node) {
      node.y = node.depth * Y_GAP;
      if (node.children.length === 0) {
        node.x = nextLeaf * X_GAP;
        nextLeaf += 1;
        return;
      }
      node.children.forEach(place);
      const first = node.children[0];
      const last = node.children[node.children.length - 1];
      node.x = (first.x + last.x) / 2;
    })(root);

    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = 0;
    for (const node of nodes) {
      minX = Math.min(minX, node.x);
      maxX = Math.max(maxX, node.x);
      maxY = Math.max(maxY, node.y);
    }
    return { minX, maxX, maxY, radius: NODE_RADIUS };
  }

  const api = { NODE_RADIUS, X_GAP, Y_GAP, layoutTree };
  global.LISLayout = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
