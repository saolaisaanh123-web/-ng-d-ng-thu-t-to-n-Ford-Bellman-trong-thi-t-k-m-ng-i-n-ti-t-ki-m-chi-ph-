# Thuật toán so sánh tuyến trước và sau khi đổi phí

Cài đặt: `soSanhPhi.mjs`, hàm `compareCostChange(graph, sourceId, targetId, changes)`.
Kiểm thử: `soSanhPhi.test.mjs` (12 ca).

## 1. Bài toán

Cho mạng điện có hướng G = (V, E), trạm nguồn s, trạm đích t và tập thay đổi
C = {(eᵢ, cᵢ')}, nghĩa là cung eᵢ đổi phí thành cᵢ'. Cần trả lời:

1. Tuyến rẻ nhất từ s đến t **trước** và **sau** khi đổi phí là gì?
2. Tuyến có đổi không, tổng phí chênh bao nhiêu?
3. Tuyến cũ có đi qua cung bị đổi phí không?

Đây vẫn là tối ưu theo tuyến (một nguồn, một đích, một lượng quy ước 1 MWh),
không phải tối ưu chi phí xây dựng toàn mạng.

## 2. Điều kiện đầu vào

| Điều kiện | Nếu vi phạm |
|---|---|
| `graph` hợp lệ theo `validateGraph` | `INVALID_GRAPH` |
| C không rỗng, mỗi phần tử là đối tượng | `INVALID_CHANGE` |
| Mã cung có trong mạng | `UNKNOWN_EDGE` |
| Mỗi cung chỉ đổi một lần | `DUPLICATE_CHANGE` |
| Phí mới là số hữu hạn kiểu Number | `INVALID_COST` |
| Phí âm chỉ khi `costModel = "net"` | `NEGATIVE_COST_NOT_ALLOWED` |
| Nguồn và đích có trong mạng | `UNKNOWN_SOURCE`, `UNKNOWN_TARGET` |

## 3. Giả mã

```
compareCostChange(G, s, t, C):
    kiểm tra G, kiểm tra và chuẩn hóa C            // mục 2
    G' ← bản sao của G, đặt cost(eᵢ) = cᵢ' với mọi (eᵢ, cᵢ') ∈ C
    R  ← BellmanFord(G,  s)                        // không bật trace
    R' ← BellmanFord(G', s)
    P  ← truyVet(R,  t)                            // {status, nodeIds, edgeIds, totalCost}
    P' ← truyVet(R', t)
    routeChanged ← (P.status ≠ P'.status) hoặc (P.edgeIds ≠ P'.edgeIds)
    costDelta    ← P'.totalCost − P.totalCost      nếu cả hai finite, ngược lại null
    usedChangedEdge ← P.edgeIds giao C ≠ rỗng
    trả về {P, P', changedEdges, routeChanged, costDelta, usedChangedEdge, stats, summary}
```

Tuyến được so theo **dãy mã cung** chứ không theo dãy đỉnh, vì hai cung song
song cùng đầu mút có thể có phí khác nhau.

## 4. Các trường hợp kết quả

| `before` | `after` | `routeChanged` | `costDelta` | Ý nghĩa |
|---|---|---|---|---|
| finite | finite, tuyến khác | true | số | Đổi phí khiến tuyến chuyển hướng |
| finite | finite, cùng tuyến | false | khác 0 | Tuyến giữ, tổng phí đổi (cung bị đổi nằm trên tuyến) |
| finite | finite, cùng tuyến | false | 0 | Cung bị đổi không ảnh hưởng |
| finite | unbounded | true | null | Phí ròng âm tạo chu trình âm tới đích |
| unreachable | unreachable | false | null | Đích không tới được cả hai phía |

## 5. Ví dụ chung của nhóm

Mạng mẫu `Source/data/sampleGraph.json`, nguồn S, đích T, đổi e2 (B → A) từ 1 lên 5:

| | Tuyến | Tính tay | Tổng |
|---|---|---|---|
| Trước | S → B → A → T | 2 + 1 + 3 | 6 |
| Sau | S → A → T | 4 + 3 | 7 |

`routeChanged = true`, `costDelta = +1`, `usedChangedEdge = true`.

## 6. Độ phức tạp

Hai lần chạy Bellman–Ford: O(V·E) mỗi lần, tổng O(V·E). Sao chép đồ thị O(V + E).
Phần so sánh và dựng tóm tắt chỉ tốn O(độ dài tuyến + |C|).

## 7. Độ chính xác số

Hiệu phí tính theo đơn vị thập phân chung (`soThapPhan.mjs`) nên
0,3 − 0,1 = 0,2 chứ không phải 0,19999999999999998. Chênh lệch chỉ để hiển thị;
nếu hiệu thập phân không lưu đúng được trong Number thì dùng phép trừ thông thường.

## 8. Phạm vi và giới hạn

- Chỉ so hai biểu phí, chưa so nhiều kịch bản cùng lúc.
- Chưa có chức năng khóa tuyến (loại một cung khỏi mạng).
- Hàm không vẽ gì. Giao diện nhận `before.edgeIds` và `after.edgeIds` để tô hai
  tuyến bằng `data-edge-id`, `changedEdges` để đánh dấu cung bị đổi phí.
