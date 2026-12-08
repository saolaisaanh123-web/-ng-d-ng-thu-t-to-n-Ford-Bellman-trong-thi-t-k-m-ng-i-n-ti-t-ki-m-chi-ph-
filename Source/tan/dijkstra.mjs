import { validateGraph } from "./lienKet.mjs";
import { addExact, failure } from "./soThapPhan.mjs";

// Dijkstra cho mạng có hướng, phí không âm. Kết quả có cùng hình dạng với
// runBellmanFord (kể cả `stats` mà panel của Hoàng đọc) nên reconstructPath
// và mountPanel dùng chung được cho cả hai thuật toán.

// Hàng đợi ưu tiên nhị phân. Hai khóa bằng nhau ra theo thứ tự vào trước.
class MinHeap {
  constructor() { this.items = []; this.counter = 0; }
  get size() { return this.items.length; }
  before(a, b) { return a.distance < b.distance || (a.distance === b.distance && a.order < b.order); }
  push(nodeId, distance) {
    const items = this.items;
    items.push({ nodeId, distance, order: this.counter++ });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.before(items[i], items[parent])) break;
      [items[i], items[parent]] = [items[parent], items[i]];
      i = parent;
    }
  }
  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let best = i;
        if (l < items.length && this.before(items[l], items[best])) best = l;
        if (r < items.length && this.before(items[r], items[best])) best = r;
        if (best === i) break;
        [items[i], items[best]] = [items[best], items[i]];
        i = best;
      }
    }
    return top;
  }
}

function describe(edge, start, oldDistance, candidate, outcome) {
  const oldLabel = oldDistance === Infinity ? "∞" : oldDistance;
  const calculation = `${start} + (${edge.cost}) = ${candidate}`;
  if (outcome === "updated") {
    return `${calculation} < ${oldLabel}. Đổi nhãn ${edge.to} thành ${candidate}, tiền nhiệm là ${edge.from} qua ${edge.id}.`;
  }
  return `${calculation} ≥ ${oldLabel}. Giữ nhãn và tiền nhiệm của ${edge.to}.`;
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

export function runDijkstra(graph, sourceId, { trace = true } = {}) {
  const validation = validateGraph(graph);
  if (!validation.ok) {
    const error = failure("INVALID_GRAPH", validation.issues[0].message);
    error.issues = validation.issues;
    throw error;
  }
  const negative = graph.edges.find(edge => edge.cost < 0);
  if (negative) {
    throw failure("NEGATIVE_COST_NOT_SUPPORTED",
      `Dijkstra không dùng được khi có phí âm (cung ${negative.id}). Hãy dùng Bellman–Ford.`);
  }
  const distances = new Map(graph.nodes.map(node => [node.id, Infinity]));
  const predecessors = new Map(graph.nodes.map(node => [node.id, null]));
  if (!distances.has(sourceId)) throw failure("UNKNOWN_SOURCE", "Trạm nguồn chưa có trong mạng.");

  const outgoing = new Map(graph.nodes.map(node => [node.id, []]));
  for (const edge of graph.edges) outgoing.get(edge.from).push(edge);

  const startedAt = now();
  distances.set(sourceId, 0);
  const heap = new MinHeap();
  heap.push(sourceId, 0);
  const settled = new Set();
  const order = [];
  const steps = [];
  let edgesScanned = 0;
  let relaxations = 0;

  while (heap.size) {
    const { nodeId, distance } = heap.pop();
    // Mục cũ trong hàng đợi (nhãn đã giảm sau khi được đưa vào) thì bỏ qua.
    if (settled.has(nodeId) || distance !== distances.get(nodeId)) continue;
    settled.add(nodeId);
    order.push(nodeId);
    for (const edge of outgoing.get(nodeId)) {
      edgesScanned++;
      const oldDistance = distances.get(edge.to);
      const oldPredecessor = predecessors.get(edge.to);
      const candidate = addExact(distance, edge.cost);
      let outcome = "unchanged";
      if (candidate < oldDistance) {
        distances.set(edge.to, candidate);
        predecessors.set(edge.to, { nodeId: edge.from, edgeId: edge.id });
        heap.push(edge.to, candidate);
        outcome = "updated";
        relaxations++;
      }
      if (trace) {
        steps.push({
          pass: order.length, edgeId: edge.id, from: edge.from, to: edge.to, outcome,
          oldDistance, newDistance: distances.get(edge.to),
          oldPredecessor, newPredecessor: predecessors.get(edge.to),
          message: describe(edge, distance, oldDistance, candidate, outcome)
        });
      }
    }
  }

  const status = new Map(graph.nodes.map(({ id }) => [id, distances.get(id) === Infinity ? "unreachable" : "finite"]));
  // pass = thứ tự chốt trạm; passes = số trạm đã chốt. order là thứ tự chốt nhãn.
  const stats = {
    passes: order.length, edgesScanned, relaxations,
    skippedEdges: 0, negativeCycleCheckEdges: 0, propagationEdgesScanned: 0,
    elapsedMs: Math.max(0, Number((now() - startedAt).toFixed(3)))
  };
  return {
    sourceId, distances, predecessors, status, steps,
    negativeCycle: false, affectedNodes: new Set(), passes: order.length, stats, order
  };
}
