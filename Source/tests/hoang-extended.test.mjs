import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { validateGraph, runBellmanFord, reconstructPath } from '../hoang/bellmanFord.mjs';

function makeGraph(nodeIds, edgeSpecs, costModel = 'operating') {
  return {
    directed: true,
    costModel,
    nodes: nodeIds.map(id => ({ id })),
    edges: edgeSpecs.map(([from, to, cost, id], i) => ({
      id: id ?? ('e' + (i + 1)),
      from,
      to,
      cost
    }))
  };
}

// Lời giải vét cạn độc lập trên đồ thị nhỏ (dùng đơn vị nguyên 1/10 để tránh sai số dấu phẩy động):
// 1. Duyệt mọi đường đi đơn từ source để tìm chi phí nhỏ nhất nếu không bị chu trình âm chi phối.
// 2. Duyệt mọi chu trình đơn để xác định chu trình âm, sau đó tìm tập đỉnh có đường đi
//    source -> chu trình âm -> target.
function bruteForceOracle(graph, sourceId) {
  const nodeIds = graph.nodes.map(n => n.id);
  const adj = new Map(nodeIds.map(id => [id, []]));
  for (const edge of graph.edges) {
    adj.get(edge.from).push({ to: edge.to, cost10: Math.round(edge.cost * 10) });
  }

  function reachableFrom(startId) {
    const seen = new Set([startId]);
    const queue = [startId];
    for (let i = 0; i < queue.length; i++) {
      for (const { to } of adj.get(queue[i])) {
        if (!seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    }
    return seen;
  }

  const reachableFromSource = reachableFrom(sourceId);
  const negCycleNodes = new Set();

  // Tìm tất cả đỉnh thuộc ít nhất một chu trình đơn có tổng trọng số < 0
  // và có thể đi tới được từ source.
  for (const start of reachableFromSource) {
    const visited = new Set([start]);
    function dfsCycle(u, sum) {
      for (const { to, cost10 } of adj.get(u)) {
        const nextSum = sum + cost10;
        if (to === start) {
          if (nextSum < 0) negCycleNodes.add(start);
        } else if (!visited.has(to)) {
          visited.add(to);
          dfsCycle(to, nextSum);
          visited.delete(to);
        }
      }
    }
    dfsCycle(start, 0);
  }

  // Mọi đỉnh đi tới được từ một đỉnh nằm trên chu trình âm đều là unbounded.
  const unbounded = new Set();
  for (const seed of negCycleNodes) {
    for (const v of reachableFrom(seed)) unbounded.add(v);
  }

  // Duyệt mọi đường đi đơn từ source để tìm đường đi ngắn nhất cho các đỉnh còn lại.
  const best10 = new Map(nodeIds.map(id => [id, id === sourceId ? 0 : Infinity]));
  const inPath = new Set([sourceId]);
  function dfsPaths(u, sum) {
    for (const { to, cost10 } of adj.get(u)) {
      if (inPath.has(to)) continue;
      const nextSum = sum + cost10;
      if (nextSum < best10.get(to)) best10.set(to, nextSum);
      inPath.add(to);
      dfsPaths(to, nextSum);
      inPath.delete(to);
    }
  }
  dfsPaths(sourceId, 0);

  const expected = new Map();
  for (const id of nodeIds) {
    if (unbounded.has(id)) {
      expected.set(id, { status: 'unbounded', distance: -Infinity });
    } else if (best10.get(id) === Infinity) {
      expected.set(id, { status: 'unreachable', distance: Infinity });
    } else {
      expected.set(id, { status: 'finite', distance: best10.get(id) / 10 });
    }
  }
  return expected;
}

test('Edge cases · Đồ thị rỗng, vô hướng, một đỉnh (không cạnh, khuyên dương/0/âm)', () => {
  // Đồ thị rỗng (không có đỉnh) phải bị từ chối theo hợp đồng
  const emptyNodes = validateGraph({ directed: true, nodes: [], edges: [] });
  assert.equal(emptyNodes.ok, false);
  assert.equal(emptyNodes.issues[0].code, 'NODES_REQUIRED');

  // Đồ thị vô hướng (directed: false) phải bị từ chối theo hợp đồng
  const undirected = validateGraph({ directed: false, nodes: [{ id: 'S' }], edges: [] });
  assert.equal(undirected.ok, false);
  assert.equal(undirected.issues[0].code, 'DIRECTED_REQUIRED');

  // Một đỉnh với khuyên dương và khuyên 0
  const oneNodeLoops = makeGraph(['S'], [['S', 'S', 5], ['S', 'S', 0]]);
  const r1 = runBellmanFord(oneNodeLoops, 'S');
  assert.equal(r1.negativeCycle, false);
  assert.equal(r1.distances.get('S'), 0);
  assert.deepEqual(reconstructPath(r1, 'S'), { status: 'finite', nodeIds: ['S'], edgeIds: [], totalCost: 0 });

  // Một đỉnh với khuyên âm trong mô hình net
  const oneNodeNegLoop = makeGraph(['S'], [['S', 'S', -0.5]], 'net');
  const r2 = runBellmanFord(oneNodeNegLoop, 'S');
  assert.equal(r2.negativeCycle, true);
  assert.deepEqual(r2.affectedNodes, new Set(['S']));
  assert.deepEqual(reconstructPath(r2, 'S'), { status: 'unbounded', nodeIds: [], edgeIds: [], totalCost: null });
});

test('Edge cases · Không liên thông, khuyên trung gian, cạnh song song hai chiều', () => {
  const graph = makeGraph(
    ['S', 'A', 'B', 'C', 'D'],
    [
      ['S', 'A', 4, 'sa1'],
      ['S', 'A', 2, 'sa2'],
      ['A', 'S', 1, 'as1'],
      ['A', 'A', 0, 'loop0'],
      ['A', 'B', 3, 'ab1'],
      ['A', 'B', 3, 'ab2'], // đồng hạng: phải giữ ab1
      ['C', 'D', 1, 'cd1'], // thành phần không liên thông
      ['D', 'C', -2, 'dc1'] // chu trình âm ở thành phần không liên thông
    ],
    'net'
  );
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  assert.deepEqual(reconstructPath(result, 'B'), {
    status: 'finite',
    nodeIds: ['S', 'A', 'B'],
    edgeIds: ['sa2', 'ab1'],
    totalCost: 5
  });
  assert.equal(result.status.get('C'), 'unreachable');
  assert.equal(result.status.get('D'), 'unreachable');
});

test('Edge cases · Không chuẩn hóa sai số -0 và xử lý trọng số -0 hợp lệ', () => {
  const graph = makeGraph(['S', 'A', 'T'], [['S', 'A', -0], ['A', 'T', 2]]);
  const result = runBellmanFord(graph, 'S');
  assert.equal(Object.is(result.distances.get('A'), 0), true);
  assert.equal(result.distances.get('T'), 2);
});

test('Bug regression · reconstructPath từ chối edgeId rỗng, tiền nhiệm không finite và chu trình tiền nhiệm', () => {
  const sample = JSON.parse(readFileSync(new URL('../data/sampleGraph.json', import.meta.url), 'utf8'));

  // 1. edgeId là chuỗi rỗng hoặc toàn khoảng trắng
  const rEmptyEdge = runBellmanFord(sample, 'S');
  rEmptyEdge.predecessors.set('T', { nodeId: 'A', edgeId: '' });
  assert.throws(() => reconstructPath(rEmptyEdge, 'T'), { code: 'INVALID_RESULT' });

  const rSpaceEdge = runBellmanFord(sample, 'S');
  rSpaceEdge.predecessors.set('T', { nodeId: 'A', edgeId: '   ' });
  assert.throws(() => reconstructPath(rSpaceEdge, 'T'), { code: 'INVALID_RESULT' });

  // 2. Tiền nhiệm có trạng thái không phải finite (unreachable hoặc unbounded)
  const rBadStatus = runBellmanFord(sample, 'S');
  rBadStatus.status.set('A', 'unreachable');
  assert.throws(() => reconstructPath(rBadStatus, 'T'), { code: 'INVALID_RESULT' });

  // 3. Chu trình tiền nhiệm (A -> B -> A)
  const rCycle = runBellmanFord(sample, 'S');
  rCycle.predecessors.set('A', { nodeId: 'B', edgeId: 'e2' });
  rCycle.predecessors.set('B', { nodeId: 'A', edgeId: 'e1' });
  assert.throws(() => reconstructPath(rCycle, 'T'), { code: 'INVALID_RESULT' });
});

test('Đối chiếu vét cạn · 150 đồ thị ngẫu nhiên nhỏ (có hướng, khuyên, song song, trọng số âm)', () => {
  let seed = 2026;
  const nextRand = limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };

  for (let t = 0; t < 150; t++) {
    const n = 1 + nextRand(5); // 1..5 đỉnh để vét cạn đường đi đơn chạy nhanh
    const nodeIds = Array.from({ length: n }, (_, i) => 'v' + i);
    const m = nextRand(n * n + 2);
    const edgeSpecs = [];
    for (let e = 0; e < m; e++) {
      const u = nodeIds[nextRand(n)];
      const v = nodeIds[nextRand(n)];
      const cost = (nextRand(15) - 5) / 10; // [-0.5 .. 0.9]
      edgeSpecs.push([u, v, cost]);
    }
    const graph = makeGraph(nodeIds, edgeSpecs, 'net');
    const sourceId = nodeIds[nextRand(n)];

    const expected = bruteForceOracle(graph, sourceId);
    const resultTraceFalse = runBellmanFord(graph, sourceId, { trace: false });
    const resultTraceTrue = runBellmanFord(graph, sourceId, { trace: true });

    // trace: true và trace: false phải cho kết quả giống hệt nhau (trừ steps và elapsedMs)
    assert.deepEqual(resultTraceFalse.distances, resultTraceTrue.distances);
    assert.deepEqual(resultTraceFalse.predecessors, resultTraceTrue.predecessors);
    assert.deepEqual(resultTraceFalse.status, resultTraceTrue.status);
    assert.deepEqual(resultTraceFalse.affectedNodes, resultTraceTrue.affectedNodes);
    assert.equal(resultTraceFalse.passes, resultTraceTrue.passes);
    assert.equal(resultTraceFalse.stats.edgesScanned, resultTraceTrue.stats.edgesScanned);
    assert.equal(resultTraceFalse.stats.relaxations, resultTraceTrue.stats.relaxations);
    assert.equal(resultTraceFalse.stats.skippedEdges, resultTraceTrue.stats.skippedEdges);
    assert.equal(resultTraceFalse.stats.negativeCycleCheckEdges, resultTraceTrue.stats.negativeCycleCheckEdges);
    assert.equal(resultTraceFalse.stats.propagationEdgesScanned, resultTraceTrue.stats.propagationEdgesScanned);

    for (const id of nodeIds) {
      const exp = expected.get(id);
      assert.equal(resultTraceFalse.status.get(id), exp.status, `sample ${t} node ${id} status`);
      const actualDist = resultTraceFalse.distances.get(id);
      if (Number.isInteger(exp.distance) || !Number.isFinite(exp.distance)) {
        assert.equal(actualDist, exp.distance, `sample ${t} node ${id} dist`);
      } else {
        assert.ok(Math.abs(actualDist - exp.distance) < 1e-9, `sample ${t} node ${id} dist: ${actualDist} vs ${exp.distance}`);
      }
      const path = reconstructPath(resultTraceFalse, id);
      assert.equal(path.status, exp.status);
      if (exp.status === 'finite') {
        if (Number.isInteger(exp.distance)) {
          assert.equal(path.totalCost, exp.distance);
        } else {
          assert.ok(Math.abs(path.totalCost - exp.distance) < 1e-9);
        }
      } else {
        assert.equal(path.totalCost, null);
        assert.deepEqual(path.nodeIds, []);
        assert.deepEqual(path.edgeIds, []);
      }
    }
  }
});

test('Tích hợp · Hợp đồng stats (phần Đoàn Viễn Phương sử dụng trong panel.mjs) và đồ thị lớn 1000 trạm', context => {
  // Kiểm tra đầy đủ các trường stats mà panel.mjs và bellmanFord.test.mjs phụ thuộc
  const sample = JSON.parse(readFileSync(new URL('../data/sampleGraph.json', import.meta.url), 'utf8'));
  const res = runBellmanFord(sample, 'S', { trace: false });
  assert.ok(res.stats && typeof res.stats === 'object');
  for (const key of [
    'passes',
    'edgesScanned',
    'relaxations',
    'skippedEdges',
    'negativeCycleCheckEdges',
    'propagationEdgesScanned',
    'elapsedMs'
  ]) {
    assert.equal(typeof res.stats[key], 'number', `stats.${key} phải là number`);
    assert.ok(Number.isFinite(res.stats[key]) && res.stats[key] >= 0, `stats.${key} không hợp lệ`);
  }
  assert.equal(res.stats.passes, res.passes);
  assert.equal(res.stats.edgesScanned, res.passes * sample.edges.length);

  // Đồ thị lớn: mạng lưới phân tầng 1000 trạm, ~3000 cung
  const n = 1000;
  const ids = Array.from({ length: n }, (_, i) => 'n' + i);
  const arcs = [];
  for (let i = n - 2; i >= 0; i--) {
    arcs.push([ids[i], ids[i + 1], 1]);
    if (i + 2 < n) arcs.push([ids[i], ids[i + 2], 3]);
    if (i + 5 < n) arcs.push([ids[i], ids[i + 5], 6]);
  }
  const large = makeGraph(ids, arcs);
  const t0 = performance.now();
  const largeRes = runBellmanFord(large, 'n0', { trace: false });
  const elapsed = performance.now() - t0;
  assert.equal(largeRes.distances.get('n999'), 999);
  assert.equal(largeRes.negativeCycle, false);
  const path = reconstructPath(largeRes, 'n999');
  assert.equal(path.totalCost, 999);
  assert.equal(path.nodeIds.length, 1000);
  context.diagnostic(`Mạng lớn 1000 trạm, ${arcs.length} cung: ${elapsed.toFixed(2)} ms (${largeRes.passes} lượt)`);
});
