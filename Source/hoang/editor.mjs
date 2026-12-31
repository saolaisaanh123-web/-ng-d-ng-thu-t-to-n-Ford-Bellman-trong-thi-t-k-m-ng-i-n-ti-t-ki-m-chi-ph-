import { validateGraph } from './bellmanFord.mjs';

// Mỗi thao tác trả về một mạng mới đã được kiểm tra, không sửa mạng cũ.
function checked(graph) {
  const { ok, issues } = validateGraph(graph);
  if (!ok) throw new Error(issues[0].message);
  return graph;
}
function parseCost(value) {
  const cost = typeof value === 'string' && !value.trim() ? NaN : Number(value);
  if (!Number.isFinite(cost)) throw new Error('Hãy nhập chi phí là một số.');
  return cost;
}
export function addStation(graph, id, label = '') {
  id = id.trim();
  if (!id) throw new Error('Hãy nhập mã trạm.');
  if (graph.nodes.some(n => n.id === id)) throw new Error(`Trạm “${id}” đã tồn tại.`);
  return checked({ ...graph, nodes: [...graph.nodes, { id, label: label.trim() || 'Trạm ' + id }] });
}
export function removeStation(graph, id) {
  if (graph.nodes.length === 1) throw new Error('Mạng cần giữ lại ít nhất một trạm.');
  return checked({ ...graph, nodes: graph.nodes.filter(n => n.id !== id),
    edges: graph.edges.filter(e => e.from !== id && e.to !== id) });
}
export function addLine(graph, from, to, cost) {
  if (from === to) throw new Error('Hai đầu tuyến phải là hai trạm khác nhau.');
  let n = 1;
  while (graph.edges.some(e => e.id === 'e' + n)) n++;
  return checked({ ...graph, edges: [...graph.edges, { id: 'e' + n, from, to, cost: parseCost(cost) }] });
}
export function setCost(graph, id, value) {
  const cost = parseCost(value);
  return checked({ ...graph, edges: graph.edges.map(e => e.id === id ? { ...e, cost } : e) });
}
export function removeLine(graph, id) {
  return checked({ ...graph, edges: graph.edges.filter(e => e.id !== id) });
}
export function setCostModel(graph, costModel) {
  return checked({ ...graph, costModel });
}

export function mountEditor(root, initial, onChange) {
  const q = id => root.querySelector('#ed-' + id);
  let graph = initial;
  const history = [];

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }
  function say(text, error = false) {
    q('message').textContent = text;
    q('message').dataset.error = error;
  }
  function commit(next, text) {
    history.push(graph);
    graph = next;
    onChange(graph);
    render();
    say(text);
  }
  function attempt(action, text) {
    try { commit(action(), text); return true; }
    catch (error) { render(); say(error.message, true); return false; }
  }
  function removeButton(label, action, text) {
    const button = el('button', { type: 'button', textContent: 'Xóa', onclick: () => attempt(action, text) });
    button.setAttribute('aria-label', label);
    return button;
  }
  function render() {
    for (const name of ['from', 'to']) {
      const select = q(name), old = select.value;
      select.replaceChildren(...graph.nodes.map(n => new Option(n.id, n.id)));
      if (graph.nodes.some(n => n.id === old)) select.value = old;
      else if (name === 'to' && graph.nodes[1]) select.value = graph.nodes[1].id;
    }
    q('stations').replaceChildren(...graph.nodes.map(n => el('li', {},
      el('span', { textContent: n.label && n.label !== n.id ? `${n.id} · ${n.label}` : n.id }),
      removeButton('Xóa trạm ' + n.id, () => removeStation(graph, n.id), `Đã xóa trạm ${n.id} và các tuyến nối với nó.`))));
    q('lines').replaceChildren(...graph.edges.map(e => {
      const input = el('input', { type: 'number', step: 'any', value: e.cost });
      input.setAttribute('aria-label', 'Chi phí tuyến ' + e.id);
      input.onchange = () => attempt(() => setCost(graph, e.id, input.value), `Đã đổi chi phí ${e.id}. Hãy tính lại tuyến.`);
      return el('tr', {}, el('td', { textContent: e.id }), el('td', { textContent: `${e.from} → ${e.to}` }),
        el('td', {}, input), el('td', {}, removeButton('Xóa tuyến ' + e.id, () => removeLine(graph, e.id), `Đã xóa tuyến ${e.id}.`)));
    }));
    q('net').checked = graph.costModel === 'net';
    q('undo').disabled = !history.length;
  }

  q('station-form').onsubmit = event => {
    event.preventDefault();
    const id = q('id').value;
    if (attempt(() => addStation(graph, id, q('label').value), `Đã thêm trạm ${id.trim()}. Hãy nối tuyến cho trạm.`)) event.target.reset();
  };
  q('line-form').onsubmit = event => {
    event.preventDefault();
    if (attempt(() => addLine(graph, q('from').value, q('to').value, q('cost').value), 'Đã thêm tuyến. Hãy tính lại.')) q('cost').value = '';
  };
  q('net').onchange = () => attempt(() => setCostModel(graph, q('net').checked ? 'net' : 'operating'), 'Đã đổi mô hình chi phí.');
  q('undo').onclick = () => {
    graph = history.pop();
    onChange(graph);
    render();
    say('Đã hoàn tác.');
  };
  render();
  return { load: next => commit(next, 'Đã nạp kịch bản. Bấm Hoàn tác để lấy lại mạng trước.') };
}
