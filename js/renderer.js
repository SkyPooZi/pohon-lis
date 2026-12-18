(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const R = global.LISLayout.NODE_RADIUS;
  const MIN_ZOOM = 0.15;
  const MAX_ZOOM = 3;
  const EXPORT_PAD = 28;
  const EXPORT_STYLE_PROPS = [
    'fill', 'fill-opacity', 'stroke', 'stroke-opacity', 'stroke-width',
    'stroke-dasharray', 'stroke-dashoffset', 'opacity',
    'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline',
  ];

  function svgEl(name, attrs) {
    const node = document.createElementNS(SVG_NS, name);
    if (attrs) for (const key in attrs) node.setAttribute(key, attrs[key]);
    return node;
  }

  function formatValue(v) {
    let s = Number.isInteger(v) ? String(v) : String(+v.toFixed(2));
    if (s.length > 6) s = v.toExponential(1);
    return s;
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function create(svg, handlers = {}) {
    const viewport = svgEl('g', { class: 'viewport' });
    const edgeLayer = svgEl('g', { class: 'edges' });
    const nodeLayer = svgEl('g', { class: 'nodes' });
    viewport.append(edgeLayer, nodeLayer);
    svg.append(viewport);

    let tree = null;
    let bounds = null;
    let nodeEls = [];
    let edgeEls = [];
    let view = { x: 0, y: 0, k: 1 };
    let userMoved = false;

    function applyView() {
      viewport.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`);
    }

    function clear() {
      edgeLayer.textContent = '';
      nodeLayer.textContent = '';
      nodeEls = [];
      edgeEls = [];
      tree = null;
      bounds = null;
    }

    function setTree(nextTree, nextBounds) {
      clear();
      tree = nextTree;
      bounds = nextBounds;

      for (const node of tree.nodes) {
        if (node.parent) {
          const p = node.parent;
          const midY = (p.y + node.y) / 2;
          const edge = svgEl('path', {
            class: 'edge is-hidden',
            d: `M${p.x} ${p.y} C${p.x} ${midY} ${node.x} ${midY} ${node.x} ${node.y}`,
            pathLength: '1',
          });
          edgeLayer.append(edge);
          edgeEls[node.id] = edge;
        }

        const isRoot = node.index < 0;
        const g = svgEl('g', {
          class: 'node is-hidden' + (isRoot ? ' node--root' : ''),
          transform: `translate(${node.x} ${node.y})`,
          'data-id': node.id,
        });
        const title = svgEl('title');
        title.textContent = isRoot
          ? 'Root (kosong)'
          : `Simpul ${formatValue(node.value)}, posisi ke-${node.index + 1}, level ${node.depth}`;
        const body = svgEl('g', { class: 'node__body' });
        const ring = svgEl('circle', { class: 'node__ring', r: R + 5 });
        const disc = svgEl('circle', { class: 'node__disc', r: R });
        const label = svgEl('text', { class: 'node__label' });
        label.textContent = isRoot ? '∅' : formatValue(node.value);
        if (!isRoot && label.textContent.length > 3) {
          label.style.fontSize = label.textContent.length > 4 ? '9px' : '11px';
        }
        body.append(ring, disc, label);
        g.append(title, body);
        nodeLayer.append(g);
        nodeEls[node.id] = g;
      }
      fit();
    }

    function applyState({ visibleCount, complete, selectedIds, trailIds }) {
      if (!tree) return;
      for (const node of tree.nodes) {
        const g = nodeEls[node.id];
        const visible = node.order < visibleCount;
        const isRoot = node.index < 0;
        const longest = complete && !isRoot && node.onLongest;
        const selected = complete && selectedIds.has(node.id);
        const trail = trailIds.has(node.id);

        g.classList.toggle('is-hidden', !visible);
        g.classList.toggle('is-active', !complete && node.order === visibleCount - 1);
        g.classList.toggle('is-longest', longest);
        g.classList.toggle('is-selected', selected);
        g.classList.toggle('is-dim', complete && !isRoot && !node.onLongest);
        g.classList.toggle('is-trail', trail);

        const edge = edgeEls[node.id];
        if (edge) {
          edge.classList.toggle('is-hidden', !visible);
          edge.classList.toggle('is-longest', longest);
          edge.classList.toggle('is-selected', selected);
          edge.classList.toggle('is-dim', complete && !node.onLongest);
          edge.classList.toggle('is-trail', trail);
        }
      }
    }

    function fit() {
      userMoved = false;
      const rect = svg.getBoundingClientRect();
      if (!bounds || !rect.width || !rect.height) return;
      const pad = 36;
      const w = bounds.maxX - bounds.minX + R * 2;
      const h = bounds.maxY + R * 2;
      const fitK = Math.min((rect.width - pad * 2) / w, (rect.height - pad * 2) / h, 1.15);
      const minK = rect.width < 640 ? 0.5 : MIN_ZOOM;
      view.k = clamp(Math.max(fitK, minK), MIN_ZOOM, MAX_ZOOM);
      const k = view.k;

      if (w * k > rect.width) {
        const rootX = tree ? tree.nodes[0].x : (bounds.minX + bounds.maxX) / 2;
        view.x = rect.width / 2 - rootX * k;
      } else {
        view.x = (rect.width - w * k) / 2 - (bounds.minX - R) * k;
      }
      view.y = h * k > rect.height ? pad + R * k : (rect.height - h * k) / 2 + R * k;
      applyView();
    }

    function zoomAt(px, py, factor) {
      const k = clamp(view.k * factor, MIN_ZOOM, MAX_ZOOM);
      const ratio = k / view.k;
      view.x = px - (px - view.x) * ratio;
      view.y = py - (py - view.y) * ratio;
      view.k = k;
      userMoved = true;
      applyView();
    }

    function zoomBy(factor) {
      const rect = svg.getBoundingClientRect();
      zoomAt(rect.width / 2, rect.height / 2, factor);
    }

    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0016));
    }, { passive: false });

    let drag = null;
    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, target: e.target };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
        svg.classList.add('is-grabbing');
      }
      if (drag.moved) {
        view.x = drag.vx + dx;
        view.y = drag.vy + dy;
        userMoved = true;
        applyView();
      }
    });
    function endDrag(e, allowClick) {
      if (!drag) return;
      const { moved, target } = drag;
      drag = null;
      svg.classList.remove('is-grabbing');
      if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
      if (allowClick && !moved && handlers.onPick) {
        const g = target.closest && target.closest('.node');
        handlers.onPick(g ? Number(g.dataset.id) : null);
      }
    }
    svg.addEventListener('pointerup', (e) => endDrag(e, true));
    svg.addEventListener('pointercancel', (e) => endDrag(e, false));

    nodeLayer.addEventListener('pointerover', (e) => {
      const g = e.target.closest('.node');
      if (g && handlers.onHover) handlers.onHover(Number(g.dataset.id));
    });
    nodeLayer.addEventListener('pointerout', (e) => {
      const g = e.target.closest('.node');
      if (g && !g.contains(e.relatedTarget) && handlers.onHover) handlers.onHover(null);
    });

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => { if (!userMoved) fit(); }).observe(svg);
    }

    let lastExportSize = { w: 0, h: 0 };

    function exportSVG() {
      if (!bounds) throw new Error('Belum ada pohon.');
      const w = Math.ceil(bounds.maxX - bounds.minX + R * 2 + EXPORT_PAD * 2);
      const h = Math.ceil(bounds.maxY + R * 2 + EXPORT_PAD * 2);
      lastExportSize = { w, h };

      const clone = svg.cloneNode(true);
      const sources = svg.querySelectorAll('*');
      const copies = clone.querySelectorAll('*');
      sources.forEach((src, i) => {
        const cs = getComputedStyle(src);
        EXPORT_STYLE_PROPS.forEach((prop) => {
          const val = cs.getPropertyValue(prop);
          if (val) copies[i].style.setProperty(prop, val);
        });
      });

      const bg = getComputedStyle(svg).backgroundColor;
      clone.setAttribute('xmlns', SVG_NS);
      clone.setAttribute('width', w);
      clone.setAttribute('height', h);
      clone.setAttribute('viewBox', `0 0 ${w} ${h}`);
      clone.removeAttribute('class');
      clone.removeAttribute('style');
      clone.querySelector('.viewport').setAttribute(
        'transform', `translate(${EXPORT_PAD + R - bounds.minX} ${EXPORT_PAD + R})`
      );
      clone.insertBefore(svgEl('rect', { width: w, height: h, fill: bg }), clone.firstChild);
      return new XMLSerializer().serializeToString(clone);
    }

    function exportPNG(scale = 2) {
      const markup = exportSVG();
      const { w, h } = lastExportSize;
      const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = w * scale;
          canvas.height = h * scale;
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob gagal'))), 'image/png');
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gambar gagal dimuat')); };
        img.src = url;
      });
    }

    return { setTree, clear, applyState, fit, zoomBy, exportSVG, exportPNG };
  }

  global.LISRenderer = { create, formatValue };
})(window);
