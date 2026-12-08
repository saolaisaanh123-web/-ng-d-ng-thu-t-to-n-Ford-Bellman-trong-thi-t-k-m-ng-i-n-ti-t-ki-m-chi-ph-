import { runBellmanFord, reconstructPath, validateGraph } from "./lienKet.mjs";
import { failure, subtractExact } from "./soThapPhan.mjs";

// So sánh tuyến rẻ nhất trước và sau khi đổi phí một hay nhiều cung.
// Dùng Bellman–Ford (thuật toán chính của đề tài) nên chấp nhận cả phí âm
// ở chế độ costModel "net". Không sửa đồ thị truyền vào, không đụng DOM.
// Mô tả thuật toán: xem SO-SANH-PHI.md cùng thư mục.

function normalizeChanges(graph, changes) {
  const list = Array.isArray(changes) ? changes : [changes];
  if (!list.length || list.some(change => change === null || typeof change !== "object")) {
    throw failure("INVALID_CHANGE", "Cần ít nhất một thay đổi dạng {edgeId, cost}.");
  }
  const byId = new Map(graph.edges.map(edge => [edge.id, edge]));
  const seen = new Set();
  return list.map(({ edgeId, cost }) => {
    const edge = byId.get(edgeId);
    if (!edge) throw failure("UNKNOWN_EDGE", `Tuyến "${edgeId}" chưa có trong mạng.`);
    if (seen.has(edgeId)) throw failure("DUPLICATE_CHANGE", `Tuyến "${edgeId}" bị đổi phí hai lần.`);
    seen.add(edgeId);
    if (typeof cost !== "number" || !Number.isFinite(cost)) {
      throw failure("INVALID_COST", `Phí mới của tuyến "${edgeId}" phải là số hữu hạn.`);
    }
    if (cost < 0 && graph.costModel !== "net") {
      throw failure("NEGATIVE_COST_NOT_ALLOWED",
        `Phí âm chỉ dùng khi costModel là "net" (tuyến "${edgeId}").`);
    }
    return { edgeId, from: edge.from, to: edge.to, oldCost: edge.cost, newCost: cost,
      delta: subtractExact(cost, edge.cost) };
  });
}

function routeText(route) {
  if (route.status === "finite") return `${route.nodeIds.join(" → ")} (phí ${route.totalCost})`;
  if (route.status === "unreachable") return "không có tuyến tới đích";
  return "phí không bị chặn dưới (chu trình âm)";
}

function sameRoute(a, b) {
  return a.status === b.status &&
    a.edgeIds.length === b.edgeIds.length && a.edgeIds.every((id, i) => id === b.edgeIds[i]);
}

// Bản sao nông của stats để kết quả trả về không giữ tham chiếu vào đối tượng
// của Bellman–Ford. Trả null nếu phiên bản Bellman–Ford chưa có stats.
const copyStats = result => (result.stats ? { ...result.stats } : null);

/**
 * @param graph    mạng theo schema chung (nodes, edges, costModel)
 * @param sourceId trạm nguồn
 * @param targetId trạm đích
 * @param changes  {edgeId, cost} hoặc mảng các thay đổi
 * @returns {before, after, changedEdges, routeChanged, costDelta, usedChangedEdge,
 *           stats, summary, afterGraph}
 *   before/after: kết quả của reconstructPath cho cùng nguồn và đích.
 *   costDelta: phí sau − phí trước, null nếu một bên không có phí hữu hạn.
 *   usedChangedEdge: tuyến trước có đi qua tuyến bị đổi phí hay không.
 *   stats: {before, after} thống kê của hai lần chạy (hoặc null).
 */
export function compareCostChange(graph, sourceId, targetId, changes) {
  const validation = validateGraph(graph);
  if (!validation.ok) {
    const error = failure("INVALID_GRAPH", validation.issues[0].message);
    error.issues = validation.issues;
    throw error;
  }
  const changedEdges = normalizeChanges(graph, changes);
  const newCosts = new Map(changedEdges.map(change => [change.edgeId, change.newCost]));
  const afterGraph = {
    ...graph,
    nodes: graph.nodes.map(node => ({ ...node })),
    edges: graph.edges.map(edge => newCosts.has(edge.id) ? { ...edge, cost: newCosts.get(edge.id) } : { ...edge })
  };

  const beforeResult = runBellmanFord(graph, sourceId, { trace: false });
  const afterResult = runBellmanFord(afterGraph, sourceId, { trace: false });
  const before = reconstructPath(beforeResult, targetId);
  const after = reconstructPath(afterResult, targetId);

  const routeChanged = !sameRoute(before, after);
  const costDelta = before.status === "finite" && after.status === "finite"
    ? subtractExact(after.totalCost, before.totalCost) : null;
  const usedChangedEdge = before.edgeIds.some(id => newCosts.has(id));

  const edits = changedEdges.map(c => `${c.edgeId} (${c.from} → ${c.to}) từ ${c.oldCost} thành ${c.newCost}`).join("; ");
  let verdict;
  if (routeChanged) verdict = "Tuyến tối ưu đã đổi.";
  else if (costDelta !== null && costDelta !== 0) verdict = "Tuyến giữ nguyên nhưng tổng phí đổi.";
  else verdict = "Tuyến và tổng phí không đổi.";
  const deltaText = costDelta === null ? "" : ` Chênh lệch ${costDelta > 0 ? "+" : ""}${costDelta}.`;

  return {
    before, after, changedEdges, routeChanged, costDelta, usedChangedEdge, afterGraph,
    stats: { before: copyStats(beforeResult), after: copyStats(afterResult) },
    summary: `Đổi ${edits}. Trước: ${routeText(before)}. Sau: ${routeText(after)}. ${verdict}${deltaText}`
  };
}
