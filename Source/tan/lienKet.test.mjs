import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as link from "./lienKet.mjs";
import { addExact, subtractExact } from "./soThapPhan.mjs";

// Kiểm thử "hợp đồng": nếu Hoàng đổi API của bellmanFord.mjs theo cách làm
// hỏng code trong tan, các ca này báo lỗi ngay sau khi merge.
const demo = () => JSON.parse(readFileSync(new URL("../data/sampleGraph.json", import.meta.url), "utf8"));

test("L01 · lienKet xuất đủ ba hàm", () => {
  for (const name of ["validateGraph", "runBellmanFord", "reconstructPath"]) {
    assert.equal(typeof link[name], "function", name);
  }
});

test("L02 · Hình dạng kết quả Bellman–Ford mà tan phụ thuộc", () => {
  const result = link.runBellmanFord(demo(), "S", { trace: false });
  for (const key of ["distances", "predecessors", "status"]) assert.ok(result[key] instanceof Map, key);
  assert.equal(typeof result.negativeCycle, "boolean");
  assert.ok(result.affectedNodes instanceof Set);
  assert.equal(typeof result.stats?.edgesScanned, "number");
  const route = link.reconstructPath(result, "T");
  assert.deepEqual(Object.keys(route).sort(), ["edgeIds", "nodeIds", "status", "totalCost"]);
  assert.equal(route.totalCost, 6);
  assert.equal(link.validateGraph(demo()).ok, true);
});

test("L03 · addExact và subtractExact", () => {
  assert.equal(addExact(0.1, 0.2), 0.3);
  assert.equal(addExact(0, 5), 5);
  assert.equal(addExact(5, 0), 5);
  assert.equal(addExact(2, 3), 5);
  assert.equal(subtractExact(0.3, 0.1), 0.2);
  assert.equal(subtractExact(7, 6), 1);
  assert.equal(subtractExact(4, 4), 0);
  assert.throws(() => addExact(Number.MAX_VALUE, Number.MAX_VALUE), { code: "COST_OUT_OF_RANGE" });
  assert.throws(() => subtractExact(Number.MAX_VALUE, -Number.MAX_VALUE), { code: "COST_OUT_OF_RANGE" });
});
