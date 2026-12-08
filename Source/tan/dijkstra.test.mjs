import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { runBellmanFord, reconstructPath } from "./lienKet.mjs";
import { runDijkstra } from "./dijkstra.mjs";

function network(ids, arcs, costModel = "operating") {
  return {
    directed: true, costModel,
    nodes: ids.map(id => ({ id })),
    edges: arcs.map(([from, to, cost], index) => ({ id: "e" + (index + 1), from, to, cost }))
  };
}
const demo = () => JSON.parse(readFileSync(new URL("../data/sampleGraph.json", import.meta.url), "utf8"));

test("D01 · Mạng mẫu cho 6, sửa e2 thành 5 cho 7", () => {
  const graph = demo();
  let result = runDijkstra(graph, "S");
  assert.deepEqual(reconstructPath(result, "T"),
    { status: "finite", nodeIds: ["S", "B", "A", "T"], edgeIds: ["e1", "e2", "e3"], totalCost: 6 });
  assert.deepEqual(["S", "A", "B", "C", "T"].map(id => result.distances.get(id)), [0, 3, 2, 3, 6]);
  graph.edges.find(edge => edge.id === "e2").cost = 5;
  result = runDijkstra(graph, "S");
  assert.deepEqual(reconstructPath(result, "T"),
    { status: "finite", nodeIds: ["S", "A", "T"], edgeIds: ["e4", "e3"], totalCost: 7 });
});

test("D02 · Một trạm, đích cô lập, cung có hướng", () => {
  const single = runDijkstra(network(["S"], []), "S");
  assert.deepEqual(reconstructPath(single, "S"), { status: "finite", nodeIds: ["S"], edgeIds: [], totalCost: 0 });
  const graph = network(["S", "A", "T"], [["S", "A", 2]]);
  assert.equal(reconstructPath(runDijkstra(graph, "S"), "T").status, "unreachable");
  assert.equal(reconstructPath(runDijkstra(graph, "A"), "S").status, "unreachable");
});

test("D03 · Đồng hạng giữ tuyến tìm trước, cung song song đúng mã", () => {
  const ties = network(["S", "A", "B", "T"], [["S", "A", 1], ["S", "B", 1], ["A", "T", 2], ["B", "T", 2]]);
  assert.deepEqual(reconstructPath(runDijkstra(ties, "S"), "T").edgeIds, ["e1", "e3"]);
  const parallel = network(["S", "T"], [["S", "T", 7], ["S", "T", 2]]);
  assert.deepEqual(reconstructPath(runDijkstra(parallel, "S"), "T").edgeIds, ["e2"]);
});

test("D04 · Cung phí 0 và khuyên không làm hỏng kết quả", () => {
  const graph = network(["S", "A", "T"], [["S", "A", 0], ["A", "A", 5], ["A", "T", 2], ["S", "T", 4]]);
  const result = runDijkstra(graph, "S");
  assert.deepEqual(reconstructPath(result, "T"),
    { status: "finite", nodeIds: ["S", "A", "T"], edgeIds: ["e1", "e3"], totalCost: 2 });
});

test("D05 · Phí thập phân cộng chính xác như Bellman–Ford", () => {
  const graph = network(["S", "A", "T"], [["S", "A", 0.1], ["A", "T", 0.2], ["S", "T", 0.3]]);
  const result = runDijkstra(graph, "S");
  assert.equal(result.distances.get("T"), 0.3);
  assert.deepEqual(reconstructPath(result, "T").edgeIds, ["e3"]);
});

test("D06 · Từ chối phí âm, dữ liệu sai, nguồn lạ, tràn số", () => {
  const negative = network(["S", "T"], [["S", "T", -1]], "net");
  assert.throws(() => runDijkstra(negative, "S"), { code: "NEGATIVE_COST_NOT_SUPPORTED" });
  assert.throws(() => runDijkstra(network(["S"], [["S", "Z", 1]]), "S"), { code: "INVALID_GRAPH" });
  assert.throws(() => runDijkstra(demo(), "Z"), { code: "UNKNOWN_SOURCE" });
  const big = network(["S", "A", "T"], [["S", "A", Number.MAX_VALUE], ["A", "T", Number.MAX_VALUE]]);
  assert.throws(() => runDijkstra(big, "S"), { code: "COST_OUT_OF_RANGE" });
});

test("D07 · Lịch sử: mỗi bước khớp nhãn cũ, mới và tua ngược khôi phục", () => {
  const graph = demo();
  const result = runDijkstra(graph, "S");
  const distances = new Map(graph.nodes.map(({ id }) => [id, id === "S" ? 0 : Infinity]));
  const predecessors = new Map(graph.nodes.map(({ id }) => [id, null]));
  const initialDistances = new Map(distances);
  const initialPredecessors = new Map(predecessors);
  for (const step of result.steps) {
    assert.equal(step.oldDistance, distances.get(step.to));
    assert.deepEqual(step.oldPredecessor, predecessors.get(step.to));
    assert.ok(step.message.trim());
    distances.set(step.to, step.newDistance);
    predecessors.set(step.to, step.newPredecessor);
  }
  assert.deepEqual(distances, result.distances);
  assert.deepEqual(predecessors, result.predecessors);
  for (const step of [...result.steps].reverse()) {
    distances.set(step.to, step.oldDistance);
    predecessors.set(step.to, step.oldPredecessor);
  }
  assert.deepEqual(distances, initialDistances);
  assert.deepEqual(predecessors, initialPredecessors);
  assert.equal(runDijkstra(graph, "S", { trace: false }).steps.length, 0);
  assert.deepEqual(result.order, ["S", "B", "C", "A", "T"]);
});

test("D08 · Đối chiếu Bellman–Ford trên 400 mạng ngẫu nhiên phí không âm", () => {
  let seed = 91;
  const below = limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  };
  let pairs = 0;
  for (let sample = 0; sample < 400; sample++) {
    const size = 1 + below(8);
    const ids = Array.from({ length: size }, (_, i) => "n" + i);
    const arcs = Array.from({ length: below(size * size + 1) },
      () => [ids[below(size)], ids[below(size)], below(40) / 10]);
    const graph = network(ids, arcs);
    for (const source of ids) {
      const dijkstra = runDijkstra(graph, source);
      const bellman = runBellmanFord(graph, source);
      for (const target of ids) {
        const a = reconstructPath(dijkstra, target);
        const b = reconstructPath(bellman, target);
        assert.equal(a.status, b.status);
        assert.equal(a.totalCost, b.totalCost);
        if (a.status === "finite") {
          let total = 0;
          a.edgeIds.forEach((id, i) => {
            const edge = graph.edges.find(e => e.id === id);
            assert.equal(edge.from, a.nodeIds[i]);
            assert.equal(edge.to, a.nodeIds[i + 1]);
            total += Math.round(edge.cost * 10);
          });
          assert.equal(total / 10, a.totalCost);
        }
        pairs++;
      }
    }
  }
  assert.ok(pairs > 1000);
});

test("D09 · Chuỗi 2000 trạm và lưới dày chạy đúng", context => {
  const n = 2000;
  const ids = Array.from({ length: n }, (_, i) => "n" + i);
  const chain = network(ids, ids.slice(1).map((id, i) => [ids[i], id, 1]).reverse());
  const start = performance.now();
  const result = runDijkstra(chain, ids[0], { trace: false });
  const elapsed = performance.now() - start;
  assert.equal(result.distances.get(ids.at(-1)), n - 1);
  assert.equal(reconstructPath(result, ids.at(-1)).edgeIds.length, n - 1);
  const dense = network(ids.slice(0, 60), ids.slice(0, 60).flatMap((a, i) =>
    ids.slice(0, 60).map((b, j) => [a, b, (i * 7 + j * 3) % 11 + 1])));
  const reference = runBellmanFord(dense, "n0", { trace: false });
  const got = runDijkstra(dense, "n0", { trace: false });
  assert.deepEqual(got.distances, reference.distances);
  context.diagnostic(`Node ${process.version}, chuỗi 2000 trạm: ${elapsed.toFixed(2)} ms`);
});

test("D10 · Kết quả có đủ trường như Bellman–Ford, kể cả stats mà panel đọc", () => {
  const graph = demo();
  const fromDijkstra = runDijkstra(graph, "S");
  const fromBellman = runBellmanFord(graph, "S");
  for (const key of Object.keys(fromBellman)) {
    assert.ok(key in fromDijkstra, `Dijkstra thiếu trường "${key}"`);
  }
  for (const key of Object.keys(fromBellman.stats)) {
    assert.equal(typeof fromDijkstra.stats[key], "number", `stats.${key}`);
  }
  assert.equal(fromDijkstra.stats.relaxations, 6); // S: B,A,C; B: A; C: T; A: T
  assert.equal(fromDijkstra.stats.edgesScanned, graph.edges.length);
});
