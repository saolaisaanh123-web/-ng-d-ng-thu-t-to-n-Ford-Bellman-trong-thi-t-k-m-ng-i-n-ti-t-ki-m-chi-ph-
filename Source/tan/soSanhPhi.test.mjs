import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runBellmanFord, reconstructPath } from "./lienKet.mjs";
import { compareCostChange } from "./soSanhPhi.mjs";

const demo = () => JSON.parse(readFileSync(new URL("../data/sampleGraph.json", import.meta.url), "utf8"));
function network(ids, arcs, costModel = "operating") {
  return {
    directed: true, costModel,
    nodes: ids.map(id => ({ id })),
    edges: arcs.map(([from, to, cost], index) => ({ id: "e" + (index + 1), from, to, cost }))
  };
}

test("S01 · Ví dụ chung: e2 từ 1 lên 5 làm tuyến 6 thành 7", () => {
  const result = compareCostChange(demo(), "S", "T", { edgeId: "e2", cost: 5 });
  assert.deepEqual(result.before,
    { status: "finite", nodeIds: ["S", "B", "A", "T"], edgeIds: ["e1", "e2", "e3"], totalCost: 6 });
  assert.deepEqual(result.after,
    { status: "finite", nodeIds: ["S", "A", "T"], edgeIds: ["e4", "e3"], totalCost: 7 });
  assert.equal(result.routeChanged, true);
  assert.equal(result.costDelta, 1);
  assert.equal(result.usedChangedEdge, true);
  assert.deepEqual(result.changedEdges,
    [{ edgeId: "e2", from: "B", to: "A", oldCost: 1, newCost: 5, delta: 4 }]);
  assert.match(result.summary, /S → B → A → T \(phí 6\)/);
  assert.match(result.summary, /S → A → T \(phí 7\)/);
  assert.match(result.summary, /Chênh lệch \+1/);
});

test("S02 · Không sửa đồ thị gốc, afterGraph là bản sao đã đổi phí", () => {
  const graph = demo();
  const snapshot = JSON.stringify(graph);
  const result = compareCostChange(graph, "S", "T", { edgeId: "e2", cost: 5 });
  assert.equal(JSON.stringify(graph), snapshot);
  assert.equal(result.afterGraph.edges.find(e => e.id === "e2").cost, 5);
  assert.notEqual(result.afterGraph.edges, graph.edges);
  assert.equal(result.afterGraph.edges.find(e => e.id === "e1").cost, 2);
});

test("S03 · Đổi phí cung ngoài tuyến tối ưu thì tuyến và phí giữ nguyên", () => {
  const result = compareCostChange(demo(), "S", "T", { edgeId: "e6", cost: 9 });
  assert.equal(result.routeChanged, false);
  assert.equal(result.costDelta, 0);
  assert.equal(result.usedChangedEdge, false);
  assert.match(result.summary, /Tuyến và tổng phí không đổi/);
});

test("S04 · Giảm phí cung trên tuyến: tuyến giữ nguyên, phí giảm", () => {
  const result = compareCostChange(demo(), "S", "T", { edgeId: "e3", cost: 1 });
  assert.equal(result.routeChanged, false);
  assert.equal(result.costDelta, -2);
  assert.equal(result.after.totalCost, 4);
  assert.match(result.summary, /Tuyến giữ nguyên nhưng tổng phí đổi/);
  assert.match(result.summary, /Chênh lệch -2/);
});

test("S05 · Giảm phí một cung ngoài tuyến có thể kéo tuyến mới về", () => {
  const result = compareCostChange(demo(), "S", "T", [{ edgeId: "e5", cost: 1 }, { edgeId: "e6", cost: 1 }]);
  assert.deepEqual(result.after.nodeIds, ["S", "C", "T"]);
  assert.equal(result.after.totalCost, 2);
  assert.equal(result.costDelta, -4);
  assert.equal(result.changedEdges.length, 2);
});

test("S06 · Phí thập phân: hiệu chính xác, không ra 0,19999", () => {
  const graph = network(["S", "T"], [["S", "T", 0.1]]);
  const result = compareCostChange(graph, "S", "T", { edgeId: "e1", cost: 0.3 });
  assert.equal(result.costDelta, 0.2);
  assert.equal(result.changedEdges[0].delta, 0.2);
});

test("S07 · Đích không tới được cả hai phía, và chuyển trạng thái", () => {
  const graph = network(["S", "A", "T"], [["S", "A", 2]]);
  const same = compareCostChange(graph, "S", "T", { edgeId: "e1", cost: 3 });
  assert.equal(same.before.status, "unreachable");
  assert.equal(same.after.status, "unreachable");
  assert.equal(same.routeChanged, false);
  assert.equal(same.costDelta, null);
  assert.match(same.summary, /không có tuyến tới đích/);
});

test("S08 · Chế độ net: ưu đãi tạo chu trình âm thì đích thành unbounded", () => {
  const graph = network(["S", "A", "B", "T"],
    [["S", "A", 1], ["A", "B", 1], ["B", "A", 1], ["A", "T", 2]], "net");
  const result = compareCostChange(graph, "S", "T", { edgeId: "e3", cost: -3 });
  assert.equal(result.before.status, "finite");
  assert.equal(result.after.status, "unbounded");
  assert.equal(result.routeChanged, true);
  assert.equal(result.costDelta, null);
  assert.match(result.summary, /chu trình âm/);
});

test("S09 · Phí âm bị từ chối khi costModel là operating", () => {
  assert.throws(() => compareCostChange(demo(), "S", "T", { edgeId: "e2", cost: -1 }),
    { code: "NEGATIVE_COST_NOT_ALLOWED" });
});

test("S10 · Từ chối đầu vào sai", () => {
  const g = demo();
  assert.throws(() => compareCostChange(g, "S", "T", { edgeId: "zz", cost: 1 }), { code: "UNKNOWN_EDGE" });
  assert.throws(() => compareCostChange(g, "S", "T", { edgeId: "e2", cost: NaN }), { code: "INVALID_COST" });
  assert.throws(() => compareCostChange(g, "S", "T", { edgeId: "e2", cost: "5" }), { code: "INVALID_COST" });
  assert.throws(() => compareCostChange(g, "S", "T", []), { code: "INVALID_CHANGE" });
  assert.throws(() => compareCostChange(g, "S", "T", null), { code: "INVALID_CHANGE" });
  assert.throws(() => compareCostChange(g, "S", "T",
    [{ edgeId: "e2", cost: 2 }, { edgeId: "e2", cost: 3 }]), { code: "DUPLICATE_CHANGE" });
  assert.throws(() => compareCostChange(g, "Z", "T", { edgeId: "e2", cost: 2 }), { code: "UNKNOWN_SOURCE" });
  assert.throws(() => compareCostChange(g, "S", "Z", { edgeId: "e2", cost: 2 }), { code: "UNKNOWN_TARGET" });
  assert.throws(() => compareCostChange({ directed: true, nodes: [], edges: [] }, "S", "T",
    { edgeId: "e1", cost: 1 }), { code: "INVALID_GRAPH" });
});

test("S11 · Đối chiếu ngẫu nhiên: before/after khớp chạy Bellman–Ford riêng", () => {
  let seed = 7;
  const below = limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  };
  let compared = 0;
  for (let sample = 0; sample < 300; sample++) {
    const size = 2 + below(6);
    const ids = Array.from({ length: size }, (_, i) => "n" + i);
    const arcs = Array.from({ length: 1 + below(size * 2) },
      () => [ids[below(size)], ids[below(size)], below(40) / 10]);
    const graph = network(ids, arcs);
    const edgeId = "e" + (1 + below(arcs.length));
    const cost = below(60) / 10;
    const source = ids[below(size)];
    const target = ids[below(size)];
    const result = compareCostChange(graph, source, target, { edgeId, cost });
    const edited = { ...graph, edges: graph.edges.map(e => e.id === edgeId ? { ...e, cost } : e) };
    assert.deepEqual(result.before, reconstructPath(runBellmanFord(graph, source, { trace: false }), target));
    assert.deepEqual(result.after, reconstructPath(runBellmanFord(edited, source, { trace: false }), target));
    if (result.costDelta !== null) {
      assert.equal(Math.round(result.costDelta * 10), Math.round((result.after.totalCost - result.before.totalCost) * 10));
    }
    compared++;
  }
  assert.equal(compared, 300);
});

test("S12 · stats của hai lần chạy được trả về và không dùng chung tham chiếu", () => {
  const result = compareCostChange(demo(), "S", "T", { edgeId: "e2", cost: 5 });
  for (const side of [result.stats.before, result.stats.after]) {
    assert.ok(side, "Bellman–Ford hiện tại phải trả stats");
    for (const key of ["passes", "edgesScanned", "relaxations", "elapsedMs"]) {
      assert.equal(typeof side[key], "number");
    }
  }
  assert.notEqual(result.stats.before, result.stats.after);
});
