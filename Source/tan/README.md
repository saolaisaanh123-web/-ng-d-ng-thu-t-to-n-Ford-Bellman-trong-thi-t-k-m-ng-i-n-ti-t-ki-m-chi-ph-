# Phần của Trần Chí Minh Tân

Toàn bộ code của Tân nằm trong thư mục này. Không tệp nào của thành viên khác bị sửa.
Phụ thuộc duy nhất ra ngoài là `../hoang/bellmanFord.mjs` (qua `lienKet.mjs`) và
`../data/sampleGraph.json` (chỉ trong test).

| Tệp | Nội dung |
|---|---|
| `lienKet.mjs` | Điểm nối duy nhất tới `hoang/`. Nếu Hoàng đổi tên hoặc chuyển `bellmanFord.mjs`, chỉ sửa tệp này. |
| `soThapPhan.mjs` | `addExact`, `subtractExact`: cộng/trừ thập phân chính xác (0,1 + 0,2 = 0,3). |
| `dijkstra.mjs` | `runDijkstra(graph, sourceId, {trace})`, thuật toán đối chứng cho phí không âm. Kết quả cùng dạng `runBellmanFord` (có cả `stats`) nên dùng chung `reconstructPath` và `mountPanel`. Phí âm ném `NEGATIVE_COST_NOT_SUPPORTED`. |
| `soSanhPhi.mjs` | `compareCostChange(graph, sourceId, targetId, changes)`: so sánh tuyến rẻ nhất trước và sau khi đổi phí. Mô tả thuật toán ở `SO-SANH-PHI.md`. |
| `SO-SANH-PHI.md` | Phát biểu bài toán, giả mã, bảng trường hợp, độ phức tạp của phần so sánh. |
| `*.test.mjs` | 25 ca kiểm thử. `lienKet.test.mjs` là kiểm thử hợp đồng với code của Hoàng. |

Ví dụ chung: `compareCostChange(graph, "S", "T", {edgeId: "e2", cost: 5})` cho
S → B → A → T (6) đổi thành S → A → T (7), chênh lệch +1.

Chạy kiểm thử từ gốc repo: `node --test Source/tan/*.test.mjs`
(không dùng `node --test Source/tan/` vì Node 22 xem thư mục là một tệp).

## Khi merge

1. Chép thư mục `Source/tan/` vào repo. Đường dẫn này không trùng tệp nào đang có trên `main`.
2. Chạy `node --test Source/tan/*.test.mjs`. Ca L01–L03 báo ngay nếu API của Hoàng đã đổi.
3. Chạy thêm `node --test Source/tests/bellmanFord.test.mjs` để chắc phần của Hoàng vẫn đạt.
