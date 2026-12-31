import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addStation, removeStation, addLine, setCost, removeLine, setCostModel } from '../hoang/editor.mjs';
import { runBellmanFord, reconstructPath } from '../hoang/bellmanFord.mjs';

const base = JSON.parse(readFileSync(new URL('../data/sampleGraph.json', import.meta.url)));
const route = g => reconstructPath(runBellmanFord(g, 'S'), 'T');

test('thêm trạm, tuyến và tính lại bằng Bellman–Ford', () => {
  let g = addStation(base, ' D ');
  g = addLine(addLine(g, 'S', 'D', '1'), 'D', 'T', '1');
  assert.deepEqual(route(g).nodeIds, ['S', 'D', 'T']);
  assert.equal(route(g).totalCost, 2);
  assert.equal(base.nodes.length, 5);
});
test('đổi chi phí, xóa tuyến và xóa trạm', () => {
  assert.equal(route(setCost(base, 'e2', '5')).totalCost, 7);
  assert.equal(removeLine(base, 'e1').edges.length, 5);
  const g = removeStation(base, 'A');
  assert.ok(g.edges.every(e => e.from !== 'A' && e.to !== 'A'));
  assert.equal(route(g).totalCost, 9);
});
test('chặn dữ liệu sai', () => {
  assert.throws(() => addStation(base, 'A'));
  assert.throws(() => addStation(base, '  '));
  assert.throws(() => addLine(base, 'S', 'S', 1));
  assert.throws(() => addLine(base, 'S', 'T', ''));
  assert.throws(() => setCost(base, 'e1', -1));
  assert.throws(() => setCostModel(setCost(setCostModel(base, 'net'), 'e1', -1), 'operating'));
});
