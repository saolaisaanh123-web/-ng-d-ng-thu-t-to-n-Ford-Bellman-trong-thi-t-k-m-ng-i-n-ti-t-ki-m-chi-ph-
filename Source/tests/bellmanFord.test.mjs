import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { validateGraph, runBellmanFord, reconstructPath } from '../hoang/bellmanFord.mjs';

function network(ids, arcs, costModel = 'operating') {
  return {
    directed: true,
    costModel,
    nodes: ids.map(id => ({ id })),
    edges: arcs.map(([from, to, cost], index) => ({ id: 'e' + (index + 1), from, to, cost }))
  };
}

function demo() {
  return JSON.parse(readFileSync(new URL('../data/sampleGraph.json', import.meta.url), 'utf8'));
}

function assertCostEqual(actual, expected) {
  if (Number.isInteger(expected) || !Number.isFinite(expected)) {
    assert.equal(actual, expected);
  } else {
    assert.ok(Math.abs(actual - expected) < 1e-9, `Expected ${actual} ≈ ${expected}`);
  }
}

function finite(result, target, nodeIds, edgeIds, totalCost) {
  assert.equal(result.status.get(target), 'finite');
  assertCostEqual(result.distances.get(target), totalCost);
  const path = reconstructPath(result, target);
  assert.equal(path.status, 'finite');
  assert.deepEqual(path.nodeIds, nodeIds);
  assert.deepEqual(path.edgeIds, edgeIds);
  assertCostEqual(path.totalCost, totalCost);
}

function noRoute(result, target, status) {
  assert.equal(result.status.get(target), status);
  assert.equal(result.distances.get(target), status === 'unbounded' ? -Infinity : Infinity);
  assert.deepEqual(reconstructPath(result, target), { status, nodeIds: [], edgeIds: [], totalCost: null });
}

test('01 · Một trạm cũng là nguồn và đích', () => {
  const result = runBellmanFord(network(['S'], []), 'S');
  finite(result, 'S', ['S'], [], 0);
  assert.equal(result.passes, 0);
  assert.equal(result.negativeCycle, false);
});

test('02 · JSON trình diễn, lộ trình chi phí 6 và dừng sớm', () => {
  const graph = demo();
  const result = runBellmanFord(graph, 'S');
  assert.deepEqual(['S', 'A', 'B', 'C', 'T'].map(id => result.distances.get(id)), [0, 3, 2, 3, 6]);
  finite(result, 'T', ['S', 'B', 'A', 'T'], ['e1', 'e2', 'e3'], 6);
  assert.equal(result.passes, 2);
  assert.equal(result.negativeCycle, false);
  assert.equal(result.affectedNodes.size, 0);
  assert.equal(result.stats.passes, 2);
  assert.equal(result.stats.edgesScanned, 2 * graph.edges.length);
  assert.ok(result.stats.relaxations > 0);
  assert.ok(result.stats.elapsedMs >= 0);
});

test('03 · Chạy lại sau khi tăng e2, đường đổi và chi phí thành 7', () => {
  const graph = demo();
  const oldResult = runBellmanFord(graph, 'S');
  graph.edges.find(edge => edge.id === 'e2').cost = 5;
  const result = runBellmanFord(graph, 'S');
  assert.deepEqual(['S', 'A', 'B', 'C', 'T'].map(id => result.distances.get(id)), [0, 4, 2, 3, 7]);
  finite(result, 'T', ['S', 'A', 'T'], ['e4', 'e3'], 7);
  finite(oldResult, 'T', ['S', 'B', 'A', 'T'], ['e1', 'e2', 'e3'], 6);
});

test('04 · Đích tồn tại nhưng cô lập; cung có hướng', () => {
  const graph = network(['S', 'A', 'T'], [['S', 'A', 2]]);
  const result = runBellmanFord(graph, 'S');
  noRoute(result, 'T', 'unreachable');
  finite(result, 'A', ['S', 'A'], ['e1'], 2);
  noRoute(runBellmanFord(graph, 'A'), 'S', 'unreachable');
});

test('05 · Giữ tuyến tìm thấy trước khi hai tổng bằng nhau', () => {
  const graph = network(['S', 'A', 'B', 'T'], [['S', 'A', 1], ['S', 'B', 1], ['A', 'T', 2], ['B', 'T', 2]]);
  finite(runBellmanFord(graph, 'S'), 'T', ['S', 'A', 'T'], ['e1', 'e3'], 3);
});

test('06 · Cung chi phí 0 vẫn nối được hai trạm', () => {
  const graph = network(['S', 'A', 'T'], [['S', 'A', 0], ['A', 'T', 2], ['S', 'T', 4]]);
  const result = runBellmanFord(graph, 'S');
  finite(result, 'A', ['S', 'A'], ['e1'], 0);
  finite(result, 'T', ['S', 'A', 'T'], ['e1', 'e2'], 2);
});

test('07 · Ưu đãi ròng và số thập phân hữu hạn', () => {
  const graph = network(['S', 'A', 'T'], [['S', 'T', 1], ['S', 'A', 4.25], ['A', 'T', -5.5]], 'net');
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  finite(result, 'T', ['S', 'A', 'T'], ['e2', 'e3'], -1.25);
});

test('08 · Chu trình âm tới được và các đích ở hạ lưu', () => {
  const graph = network(['S', 'A', 'B', 'T', 'C'], [
    ['S', 'A', 1], ['A', 'B', -3], ['B', 'A', 1], ['B', 'T', 4], ['S', 'C', 7]
  ], 'net');
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, true);
  assert.deepEqual(result.affectedNodes, new Set(['A', 'B', 'T']));
  assert.equal(result.stats.negativeCycleCheckEdges, graph.edges.length);
  assert.ok(result.stats.propagationEdgesScanned > 0);
  for (const id of ['A', 'B', 'T']) noRoute(result, id, 'unbounded');
  finite(result, 'C', ['S', 'C'], ['e5'], 7);
  finite(result, 'S', ['S'], [], 0);
});

test('09 · Chu trình âm ngoài thành phần của nguồn', () => {
  const graph = network(['S', 'T', 'X', 'Y'], [['S', 'T', 3], ['X', 'Y', -4], ['Y', 'X', 1]], 'net');
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  assert.equal(result.affectedNodes.size, 0);
  finite(result, 'T', ['S', 'T'], ['e1'], 3);
  for (const id of ['X', 'Y']) noRoute(result, id, 'unreachable');
});

test('10 · Phân biệt đúng ID của hai cung song song', () => {
  const graph = network(['S', 'T'], [['S', 'T', 7], ['S', 'T', 2]]);
  finite(runBellmanFord(graph, 'S'), 'T', ['S', 'T'], ['e2'], 2);
});

test('11 · Nguồn/đích không tồn tại', () => {
  const graph = demo();
  assert.throws(() => runBellmanFord(graph, 'Z'), { code: 'UNKNOWN_SOURCE' });
  const result = runBellmanFord(graph, 'S');
  assert.throws(() => reconstructPath(result, 'Z'), { code: 'UNKNOWN_TARGET' });
});

test('12 · Từ chối dữ liệu sai, trả lỗi có thể hiển thị', () => {
  const invalid = [
    null,
    { directed: false, nodes: [{ id: 'S' }], edges: [] },
    network([], []),
    network(['S', 'S'], []),
    network([' S'], []),
    network(['S'], [['S', 'Z', 1]]),
    network(['S'], [['S', 'S', 'abc']]),
    network(['S'], [['S', 'S', NaN]]),
    network(['S'], [['S', 'S', Infinity]]),
    network(['S'], [['S', 'S', -1]])
  ];
  const duplicate = demo();
  duplicate.edges[1].id = duplicate.edges[0].id;
  invalid.push(duplicate);
  assert.deepEqual(validateGraph(demo()), { ok: true, issues: [] });
  for (const graph of invalid) {
    const validation = validateGraph(graph);
    assert.equal(validation.ok, false);
    assert.ok(validation.issues.length);
    for (const issue of validation.issues) {
      for (const field of ['code', 'field', 'message']) assert.ok(issue[field], field);
    }
    assert.throws(() => runBellmanFord(graph, 'S'), { code: 'INVALID_GRAPH' });
  }
});

test('13 · Chuỗi 500 trạm, duyệt cạnh ngược, tắt lịch sử', context => {
  const n = 500;
  const ids = Array.from({ length: n }, (_, index) => 'n' + index);
  const arcs = ids.slice(1).map((id, index) => [ids[index], id, 1]).reverse();
  const graph = network(ids, arcs);
  const run = () => runBellmanFord(graph, ids[0], { trace: false });
  const result = run();
  ids.forEach((id, index) => assert.equal(result.distances.get(id), index));
  finite(result, ids.at(-1), ids, graph.edges.map(edge => edge.id).reverse(), n - 1);
  assert.equal(result.passes, n - 1);
  assert.equal(result.steps.length, 0);
  assert.equal(result.stats.edgesScanned, result.passes * graph.edges.length);
  assert.ok(result.stats.skippedEdges > 0);
  const milliseconds = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    run();
    milliseconds.push(performance.now() - start);
  }
  milliseconds.sort((a, b) => a - b);
  context.diagnostic('Node ' + process.version + ', 5 lượt sau làm nóng, trung vị ' +
    milliseconds[2].toFixed(2) + ' ms');
});

test('14 · Khuyên âm tại nguồn ảnh hưởng cả nguồn và đích', () => {
  const graph = network(['S', 'T'], [['S', 'S', -1], ['S', 'T', 3]], 'net');
  const result = runBellmanFord(graph, 'S');
  noRoute(result, 'S', 'unbounded');
  noRoute(result, 'T', 'unbounded');
});

test('15 · Phát và tua ngược lịch sử khôi phục đủ nhãn và tiền nhiệm', () => {
  const graph = demo();
  graph.nodes.push({ id: 'X' });
  graph.edges.push({ id: 'e7', from: 'X', to: 'S', cost: 1 });
  const original = structuredClone(graph);
  const result = runBellmanFord(graph, 'S');
  const distances = new Map(graph.nodes.map(({ id }) => [id, id === 'S' ? 0 : Infinity]));
  const predecessors = new Map(graph.nodes.map(({ id }) => [id, null]));
  const initialDistances = new Map(distances);
  const initialPredecessors = new Map(predecessors);
  const outcomes = new Set();
  result.steps.forEach((step, index) => {
    const edge = graph.edges[index % graph.edges.length];
    assert.equal(step.pass, Math.floor(index / graph.edges.length) + 1);
    assert.equal(step.edgeId, edge.id);
    assert.equal(step.from, edge.from);
    assert.equal(step.to, edge.to);
    assert.ok(step.message.trim());
    assert.equal(step.oldDistance, distances.get(step.to));
    assert.deepEqual(step.oldPredecessor, predecessors.get(step.to));
    const candidate = distances.get(step.from) + edge.cost;
    if (distances.get(step.from) === Infinity) assert.equal(step.outcome, 'skipped');
    else if (candidate < step.oldDistance) assert.equal(step.outcome, 'updated');
    else assert.equal(step.outcome, 'unchanged');
    if (step.outcome === 'updated') {
      assert.equal(step.newDistance, candidate);
      assert.deepEqual(step.newPredecessor, { nodeId: edge.from, edgeId: edge.id });
    } else {
      assert.equal(step.newDistance, step.oldDistance);
      assert.deepEqual(step.newPredecessor, step.oldPredecessor);
    }
    distances.set(step.to, step.newDistance);
    predecessors.set(step.to, step.newPredecessor);
    outcomes.add(step.outcome);
  });
  assert.equal(result.steps.length, result.passes * graph.edges.length);
  assert.deepEqual(outcomes, new Set(['skipped', 'updated', 'unchanged']));
  assert.deepEqual(distances, result.distances);
  assert.deepEqual(predecessors, result.predecessors);
  for (const step of [...result.steps].reverse()) {
    distances.set(step.to, step.oldDistance);
    predecessors.set(step.to, step.oldPredecessor);
  }
  assert.deepEqual(distances, initialDistances);
  assert.deepEqual(predecessors, initialPredecessors);
  assert.deepEqual(graph, original);
});

test('16 · Trọng số vượt ngưỡng 1e6 bị từ chối ở đầu vào với thông báo rõ', () => {
  const graph = network(['S', 'A', 'T'], [['S', 'A', Number.MAX_VALUE], ['A', 'T', 1]]);
  const check = validateGraph(graph);
  assert.equal(check.ok, false);
  assert.equal(check.issues[0].code, 'INVALID_COST');
  assert.ok(check.issues[0].message.includes('1e6'));
  assert.throws(() => runBellmanFord(graph, 'S'), { code: 'INVALID_GRAPH', message: /1e6/ });
});

test('17 · Phí thập phân đồng hạng, chu trình tổng 0 và chu trình âm vượt 1e-6', () => {
  const ties = network(['S', 'A', 'T'], [['S', 'A', 0.1], ['A', 'T', 0.2], ['S', 'T', 0.3]]);
  const result = runBellmanFord(ties, 'S');
  finite(result, 'T', ['S', 'A', 'T'], ['e1', 'e2'], 0.3);
  const net = network(['S', 'A', 'B', 'C'], [
    ['S', 'A', 0], ['A', 'B', -0.1], ['B', 'C', -0.2], ['C', 'A', 0.3]
  ], 'net');
  const balanced = runBellmanFord(net, 'S');
  assert.equal(balanced.negativeCycle, false);
  finite(balanced, 'C', ['S', 'A', 'B', 'C'], ['e1', 'e2', 'e3'], -0.3);
  net.edges[3].cost = 0.29999;
  const neg = runBellmanFord(net, 'S');
  assert.equal(neg.negativeCycle, true);
  noRoute(neg, 'C', 'unbounded');
});

test('18 · Từ chối trọng số vượt 1e6 và cộng đúng ở biên 1e6', () => {
  const tooLarge = network(['S', 'A'], [['S', 'A', 1e20], ['A', 'A', -1]], 'net');
  assert.throws(() => runBellmanFord(tooLarge, 'S'), { code: 'INVALID_GRAPH', message: /1e6/ });
  const atBound = network(['S', 'A', 'T'], [['S', 'A', 1e6], ['A', 'T', 1e6]]);
  finite(runBellmanFord(atBound, 'S'), 'T', ['S', 'A', 'T'], ['e1', 'e2'], 2e6);
});

test('19 · Đổi phí nhiều lần và đảo thứ tự cung vẫn cho đúng chi phí', () => {
  const graph = demo();
  const e2 = graph.edges.find(edge => edge.id === 'e2');
  for (const [cost, total] of [[1, 6], [5, 7], [0, 5], [2, 7], [1, 6]]) {
    e2.cost = cost;
    graph.edges.reverse();
    assert.equal(reconstructPath(runBellmanFord(graph, 'S'), 'T').totalCost, total);
  }
});

test('20 · Phát hiện đầu vào truy vết sai và chuỗi tiền nhiệm bị hỏng', () => {
  for (const result of [null, undefined, {}]) {
    assert.throws(() => reconstructPath(result, 'T'), { code: 'INVALID_RESULT' });
  }
  const result = runBellmanFord(demo(), 'S');
  result.predecessors.set('T', { nodeId: 'A' });
  assert.throws(() => reconstructPath(result, 'T'), { code: 'INVALID_RESULT' });
  result.predecessors.set('T', { nodeId: 'T', edgeId: 'e3' });
  assert.throws(() => reconstructPath(result, 'T'), { code: 'INVALID_RESULT' });
});

test('21 · Lượt kiểm tra thứ V ghi nhận cung còn giảm nhãn mà không đổi kết quả cuối', () => {
  const graph = network(['S', 'A', 'B', 'T', 'C'], [
    ['S', 'A', 1], ['A', 'B', -3], ['B', 'A', 1], ['B', 'T', 4], ['S', 'C', 7]
  ], 'net');
  const withTrace = runBellmanFord(graph, 'S', { trace: true });
  const withoutTrace = runBellmanFord(graph, 'S', { trace: false });

  // Kết quả cuối cùng giữa trace: true và trace: false phải giống hệt nhau
  assert.deepEqual(withTrace.distances, withoutTrace.distances);
  assert.deepEqual(withTrace.predecessors, withoutTrace.predecessors);
  assert.deepEqual(withTrace.status, withoutTrace.status);
  assert.deepEqual(withTrace.affectedNodes, withoutTrace.affectedNodes);
  assert.equal(withTrace.passes, 4);

  const checkSteps = withTrace.steps.filter(step => step.pass === graph.nodes.length);
  assert.ok(checkSteps.length > 0);
  for (const step of checkSteps) {
    assert.equal(step.outcome, 'negative-cycle');
    assert.equal(step.newDistance, step.oldDistance);
    assert.deepEqual(step.newPredecessor, step.oldPredecessor);
    assert.ok(step.message.includes('không nhất thiết nằm trên chu trình âm'));
  }

  // Đồ thị dừng sớm không có bước kiểm tra lượt V
  const early = runBellmanFord(demo(), 'S', { trace: true });
  assert.equal(early.steps.some(step => step.outcome === 'negative-cycle'), false);
});

test('22 · Cộng số thực 100 + 1/3 không bị từ chối', () => {
  const graph = network(['S', 'A', 'T'], [['S', 'A', 100], ['A', 'T', 1 / 3]]);
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  finite(result, 'T', ['S', 'A', 'T'], ['e1', 'e2'], 100 + 1 / 3);
});

test('23 · Chu trình tổng 0.1 + 0.2 - 0.3 không bị báo chu trình âm', () => {
  const graph = network(['S', 'A', 'B', 'C'], [
    ['S', 'A', 0], ['A', 'B', 0.1], ['B', 'C', 0.2], ['C', 'A', -0.3]
  ], 'net');
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  assert.equal(result.affectedNodes.size, 0);
  finite(result, 'C', ['S', 'A', 'B', 'C'], ['e1', 'e2', 'e3'], 0.3);
});

test('24 · Chu trình âm thực sự được phát hiện chính xác', () => {
  const graph = network(['S', 'A', 'B', 'C'], [
    ['S', 'A', 0], ['A', 'B', 0.1], ['B', 'C', 0.2], ['C', 'A', -0.35]
  ], 'net');
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, true);
  assert.deepEqual(result.affectedNodes, new Set(['A', 'B', 'C']));
  for (const id of ['A', 'B', 'C']) noRoute(result, id, 'unbounded');
});

test('25 · Trọng số -1e308 bị từ chối ở đầu vào với thông báo rõ', () => {
  const graph = network(['S', 'A'], [['S', 'A', -1e308]], 'net');
  const check = validateGraph(graph);
  assert.equal(check.ok, false);
  assert.equal(check.issues[0].code, 'INVALID_COST');
  assert.ok(check.issues[0].message.includes('1e6'));
  assert.throws(() => runBellmanFord(graph, 'S'), { code: 'INVALID_GRAPH', message: /1e6/ });
});

test('26 · Chu trình tổng 0 ở trọng số lớn (999999 + 0.3 + 0.3 - 0.6) không báo chu trình âm', () => {
  const graph = network(['S', 'A', 'B', 'C'], [
    ['S', 'A', 999999], ['A', 'B', 0.3], ['B', 'C', 0.3], ['C', 'A', -0.6]
  ], 'net');
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  assert.equal(result.affectedNodes.size, 0);
  finite(result, 'A', ['S', 'A'], ['e1'], 999999);
  finite(result, 'B', ['S', 'A', 'B'], ['e1', 'e2'], 999999.3);
  finite(result, 'C', ['S', 'A', 'B', 'C'], ['e1', 'e2', 'e3'], 999999.6);
});

test('27 · So sánh hai tuyến sát biên 1e6 (999999.5 vs 999999 + 0) chọn đúng T = 999999', () => {
  const graph = network(['S', 'A', 'T'], [
    ['S', 'T', 999999.5], ['S', 'A', 999999], ['A', 'T', 0]
  ]);
  const result = runBellmanFord(graph, 'S');
  assert.equal(result.negativeCycle, false);
  finite(result, 'T', ['S', 'A', 'T'], ['e2', 'e3'], 999999);
});



