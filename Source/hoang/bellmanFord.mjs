const MAX_EDGE_COST = 1e9;
const EPS = 1e-9;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function checkId(id, seen, field, issues) {
  if (typeof id !== "string" || !id || id !== id.trim()) {
    issues.push({ code: "INVALID_ID", field, message: "ID phải là chuỗi khác rỗng, không thừa khoảng trắng ở hai đầu." });
  } else if (seen.has(id)) {
    issues.push({ code: "DUPLICATE_ID", field, message: `ID “${id}” đã được sử dụng.` });
  } else {
    seen.add(id);
  }
}

export function validateGraph(graph) {
  const issues = [];
  if (!isRecord(graph)) {
    return { ok: false, issues: [{ code: "EXPECTED_GRAPH", field: "graph", message: "Cần một đối tượng dữ liệu đồ thị." }] };
  }
  if (graph.directed !== true) {
    issues.push({ code: "DIRECTED_REQUIRED", field: "directed", message: "Hãy mô tả mỗi chiều truyền tải bằng một cung riêng và đặt directed bằng true." });
  }
  const costModel = graph.costModel === undefined ? "operating" : graph.costModel;
  if (costModel !== "operating" && costModel !== "net") {
    issues.push({ code: "INVALID_MODEL", field: "costModel", message: "Chọn mô hình phí operating hoặc net." });
  }

  const nodeIds = new Set();
  if (!Array.isArray(graph.nodes) || graph.nodes.length === 0) {
    issues.push({ code: "NODES_REQUIRED", field: "nodes", message: "Danh sách trạm cần có ít nhất một trạm." });
  } else {
    for (const [index, node] of graph.nodes.entries()) {
      const field = `nodes[${index}]`;
      if (!isRecord(node)) {
        issues.push({ code: "INVALID_NODE", field, message: "Mỗi trạm phải là một đối tượng có ID." });
        continue;
      }
      checkId(node.id, nodeIds, `${field}.id`, issues);
    }
  }

  const edgeIds = new Set();
  if (!Array.isArray(graph.edges)) {
    issues.push({ code: "EDGES_REQUIRED", field: "edges", message: "Cần danh sách cung, có thể dùng mảng rỗng." });
  } else {
    for (const [index, edge] of graph.edges.entries()) {
      const field = `edges[${index}]`;
      if (!isRecord(edge)) {
        issues.push({ code: "INVALID_EDGE", field, message: "Mỗi cung phải có ID, hai đầu mút và chi phí." });
        continue;
      }
      checkId(edge.id, edgeIds, `${field}.id`, issues);
      for (const end of ["from", "to"]) {
        if (!nodeIds.has(edge[end])) {
          issues.push({ code: "UNKNOWN_ENDPOINT", field: `${field}.${end}`, message: "Đầu mút phải là ID của một trạm trong mạng." });
        }
      }
      if (!Number.isFinite(edge.cost) || Math.abs(edge.cost) > MAX_EDGE_COST) {
        issues.push({ code: "INVALID_COST", field: `${field}.cost`, message: "Chi phí phải là một số hữu hạn có trị tuyệt đối không vượt quá 1e9." });
      } else if (edge.cost < 0 && costModel === "operating") {
        issues.push({ code: "NEGATIVE_OPERATING_COST", field: `${field}.cost`, message: "Phí truyền tải phải không âm. Chỉ dùng phí âm trong mô hình ưu đãi giả định net." });
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

function failure(code, message) {
  return Object.assign(new Error(message), { code });
}

function addCost(distance, cost) {
  const sum = distance + cost;
  return sum === 0 ? 0 : sum;
}

function describeStep(edge, start, oldDistance, candidate, outcome) {
  if (outcome === "skipped") {
    return `Bỏ qua ${edge.from} → ${edge.to} vì chưa đến được ${edge.from}.`;
  }
  const oldLabel = oldDistance === Infinity ? "∞" : oldDistance;
  const calculation = `${start} + (${edge.cost}) = ${candidate}`;
  if (outcome === "updated") {
    return `${calculation} < ${oldLabel}. Đổi nhãn ${edge.to} thành ${candidate}, tiền nhiệm là ${edge.from} qua ${edge.id}.`;
  }
  return `${calculation} ≥ ${oldLabel}. Giữ nhãn và tiền nhiệm của ${edge.to}.`;
}

// Sau V−1 lượt, các đầu nhận còn giảm được là hạt giống.
// Mọi đỉnh đi tiếp được từ một hạt giống cũng có chi phí không có cận dưới.
function findAffectedNodesIndexed(nodeCount, edgeCount, fromIdx, toIdx, edgeCosts, dist) {
  const degree = new Int32Array(nodeCount);
  const affected = new Uint8Array(nodeCount);
  const queue = new Int32Array(nodeCount);
  let tail = 0;

  for (let e = 0; e < edgeCount; e++) {
    const u = fromIdx[e];
    const v = toIdx[e];
    degree[u]++;
    const start = dist[u];
    if (start !== Infinity && addCost(start, edgeCosts[e]) < dist[v] - EPS) {
      if (!affected[v]) {
        affected[v] = 1;
        queue[tail++] = v;
      }
    }
  }

  let propagationEdgesScanned = 0;
  if (tail > 0) {
    // Xây danh sách kề nén (CSR) để BFS không cấp phát mảng con theo từng đỉnh.
    const offsets = new Int32Array(nodeCount + 1);
    for (let i = 0; i < nodeCount; i++) offsets[i + 1] = offsets[i] + degree[i];
    const cursor = offsets.slice(0, nodeCount);
    const targets = new Int32Array(edgeCount);
    for (let e = 0; e < edgeCount; e++) {
      targets[cursor[fromIdx[e]]++] = toIdx[e];
    }

    for (let head = 0; head < tail; head++) {
      const u = queue[head];
      const end = offsets[u + 1];
      for (let i = offsets[u]; i < end; i++) {
        propagationEdgesScanned++;
        const next = targets[i];
        if (!affected[next]) {
          affected[next] = 1;
          queue[tail++] = next;
        }
      }
    }
  }

  return {
    affected,
    affectedCount: tail,
    negativeCycleCheckEdges: edgeCount,
    propagationEdgesScanned
  };
}

export function runBellmanFord(graph, sourceId, { trace = true } = {}) {
  const validation = validateGraph(graph);
  if (!validation.ok) {
    const error = failure("INVALID_GRAPH", validation.issues[0].message);
    error.issues = validation.issues;
    throw error;
  }

  const nodeCount = graph.nodes.length;
  const edgeCount = graph.edges.length;
  const nodeIds = new Array(nodeCount);
  const nodeIndex = new Map();
  for (let i = 0; i < nodeCount; i++) {
    const id = graph.nodes[i].id;
    nodeIds[i] = id;
    nodeIndex.set(id, i);
  }
  const sourceIndex = nodeIndex.get(sourceId);
  if (sourceIndex === undefined) {
    throw failure("UNKNOWN_SOURCE", "Trạm nguồn chưa có trong mạng.");
  }

  const fromIdx = new Int32Array(edgeCount);
  const toIdx = new Int32Array(edgeCount);
  const edgeCosts = new Float64Array(edgeCount);
  for (let e = 0; e < edgeCount; e++) {
    const edge = graph.edges[e];
    fromIdx[e] = nodeIndex.get(edge.from);
    toIdx[e] = nodeIndex.get(edge.to);
    edgeCosts[e] = edge.cost;
  }

  const dist = new Float64Array(nodeCount);
  dist.fill(Infinity);
  dist[sourceIndex] = 0;
  const predEdge = new Int32Array(nodeCount);
  predEdge.fill(-1);

  const steps = [];
  const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  let passes = 0;
  let changed = true;
  let edgesScanned = 0;
  let relaxations = 0;
  let skippedEdges = 0;

  if (!trace) {
    for (let pass = 1; pass < nodeCount; pass++) {
      changed = false;
      for (let e = 0; e < edgeCount; e++) {
        edgesScanned++;
        const start = dist[fromIdx[e]];
        if (start === Infinity) {
          skippedEdges++;
          continue;
        }
        const v = toIdx[e];
        const candidate = addCost(start, edgeCosts[e]);
        if (candidate < dist[v] - EPS) {
          dist[v] = candidate;
          predEdge[v] = e;
          changed = true;
          relaxations++;
        }
      }
      passes = pass;
      if (!changed) break;
    }
  } else {
    const predObjs = new Array(nodeCount).fill(null);
    for (let pass = 1; pass < nodeCount; pass++) {
      changed = false;
      for (let e = 0; e < edgeCount; e++) {
        edgesScanned++;
        const edge = graph.edges[e];
        const u = fromIdx[e];
        const v = toIdx[e];
        const start = dist[u];
        const oldDistance = dist[v];
        const oldPredecessor = predObjs[v];
        let outcome = "skipped";
        let candidate = Infinity;
        if (start !== Infinity) {
          candidate = addCost(start, edgeCosts[e]);
          outcome = "unchanged";
          if (candidate < oldDistance - EPS) {
            dist[v] = candidate;
            predEdge[v] = e;
            predObjs[v] = { nodeId: edge.from, edgeId: edge.id };
            outcome = "updated";
            changed = true;
            relaxations++;
          }
        } else {
          skippedEdges++;
        }
        steps.push({
          pass, edgeId: edge.id, from: edge.from, to: edge.to, outcome,
          oldDistance, newDistance: dist[v],
          oldPredecessor, newPredecessor: predObjs[v],
          message: describeStep(edge, start, oldDistance, candidate, outcome)
        });
      }
      passes = pass;
      if (!changed) break;
    }
  }

  // Một lượt trọn vẹn không giảm nhãn nào đã chứng minh không còn cung cải thiện.
  const cycleCheck = changed
    ? findAffectedNodesIndexed(nodeCount, edgeCount, fromIdx, toIdx, edgeCosts, dist)
    : { affected: null, affectedCount: 0, negativeCycleCheckEdges: 0, propagationEdgesScanned: 0 };

  if (trace && changed && cycleCheck.affectedCount > 0) {
    // Lượt kiểm tra thứ V: chỉ ghi lại các cung còn giảm được nhãn để mô phỏng,
    // không cập nhật dist/predEdge và không đổi kết quả cuối.
    for (let e = 0; e < edgeCount; e++) {
      const start = dist[fromIdx[e]];
      if (start === Infinity) continue;
      const v = toIdx[e];
      const oldDistance = dist[v];
      const candidate = addCost(start, edgeCosts[e]);
      if (candidate < oldDistance - EPS) {
        const edge = graph.edges[e];
        const pe = predEdge[v];
        const currentPred = pe === -1 ? null : { nodeId: graph.edges[pe].from, edgeId: graph.edges[pe].id };
        steps.push({
          pass: nodeCount,
          edgeId: edge.id,
          from: edge.from,
          to: edge.to,
          outcome: "negative-cycle",
          oldDistance,
          newDistance: oldDistance,
          oldPredecessor: currentPred,
          newPredecessor: currentPred,
          message: `Lượt kiểm tra thứ ${nodeCount}: ${start} + (${edge.cost}) = ${candidate} < ${oldDistance}. Cung ${edge.from} → ${edge.to} vẫn giảm được nhãn sau ${nodeCount - 1} lượt (dấu hiệu có chu trình âm tới được từ nguồn ảnh hưởng đến ${edge.to}; cung này không nhất thiết nằm trên chu trình âm).`
        });
      }
    }
  }

  const distances = new Map();
  const predecessors = new Map();
  const status = new Map();
  const affectedNodes = new Set();

  for (let i = 0; i < nodeCount; i++) {
    const id = nodeIds[i];
    if (cycleCheck.affected && cycleCheck.affected[i]) {
      affectedNodes.add(id);
      distances.set(id, -Infinity);
      predecessors.set(id, null);
      status.set(id, "unbounded");
    } else {
      const d = dist[i];
      distances.set(id, d);
      const pe = predEdge[i];
      predecessors.set(id, pe === -1 ? null : { nodeId: graph.edges[pe].from, edgeId: graph.edges[pe].id });
      status.set(id, d === Infinity ? "unreachable" : "finite");
    }
  }

  const finishedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  const stats = {
    passes,
    edgesScanned,
    relaxations,
    skippedEdges,
    negativeCycleCheckEdges: cycleCheck.negativeCycleCheckEdges,
    propagationEdgesScanned: cycleCheck.propagationEdgesScanned,
    elapsedMs: Math.max(0, Number((finishedAt - startedAt).toFixed(3)))
  };
  return { sourceId, distances, predecessors, status, steps, negativeCycle: affectedNodes.size > 0, affectedNodes, passes, stats };
}

export function reconstructPath(result, targetId) {
  if (typeof result?.status?.has !== "function" || typeof result.status.get !== "function" ||
    typeof result.distances?.get !== "function" || typeof result.predecessors?.get !== "function" ||
    !Number.isInteger(result.distances.size) || !result.status.has(result.sourceId)) {
    throw failure("INVALID_RESULT", "Cần kết quả đã tính bằng Bellman–Ford.");
  }
  if (!result.status.has(targetId)) {
    throw failure("UNKNOWN_TARGET", "Trạm đích chưa có trong mạng.");
  }
  const status = result.status.get(targetId);
  if (status === "unreachable" || status === "unbounded") {
    return { status, nodeIds: [], edgeIds: [], totalCost: null };
  }
  if (status !== "finite" || !Number.isFinite(result.distances.get(targetId))) {
    throw failure("INVALID_RESULT", "Trạng thái hoặc nhãn chi phí của trạm đích không hợp lệ.");
  }

  const nodeIds = [targetId];
  const edgeIds = [];
  const visited = new Set([targetId]);
  let current = targetId;
  while (current !== result.sourceId) {
    const previous = result.predecessors.get(current);
    if (!previous || typeof previous.edgeId !== "string" || !previous.edgeId ||
      previous.edgeId !== previous.edgeId.trim() ||
      result.status.get(previous.nodeId) !== "finite" ||
      visited.has(previous.nodeId) ||
      nodeIds.length >= result.distances.size) {
      throw failure("INVALID_RESULT", "Chuỗi tiền nhiệm không dẫn về trạm nguồn.");
    }
    visited.add(previous.nodeId);
    edgeIds.push(previous.edgeId);
    nodeIds.push(previous.nodeId);
    current = previous.nodeId;
  }
  return { status, nodeIds: nodeIds.reverse(), edgeIds: edgeIds.reverse(), totalCost: result.distances.get(targetId) };
}
