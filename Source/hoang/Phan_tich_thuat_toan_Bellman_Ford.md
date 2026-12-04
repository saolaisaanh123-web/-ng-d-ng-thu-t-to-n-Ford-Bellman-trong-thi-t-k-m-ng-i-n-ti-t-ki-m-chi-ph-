# PHÂN TÍCH THUẬT TOÁN BELLMAN–FORD
## Dự án: Ứng dụng thuật toán Ford–Bellman trong thiết kế mạng điện tiết kiệm chi phí

> Tài liệu này tập trung phân tích thuật toán: bài toán, nguyên lý, giả mã, tính đúng đắn, độ phức tạp, truy vết đường đi và các trường hợp cần kiểm thử. Nội dung mô tả thuật toán Bellman–Ford tổng quát; tên biến và cách tổ chức cụ thể có thể khác với mã nguồn triển khai.

---

## 1. Phát biểu bài toán

Cho đồ thị có trọng số có hướng \(G=(V,E)\), trong đó:

- \(V\) là tập đỉnh.
- \(E\) là tập cạnh.
- Mỗi cạnh \((u,v)\) có trọng số \(w(u,v)\).
- \(s\) là đỉnh nguồn.

Yêu cầu tìm chi phí nhỏ nhất từ \(s\) đến từng đỉnh có thể đi tới. Nếu chọn thêm đỉnh đích \(t\), có thể truy vết đường đi từ \(s\) đến \(t\).

Trong mô hình mạng điện của dự án:

- Đỉnh biểu diễn trạm điện hoặc nút mạng.
- Cạnh biểu diễn tuyến kết nối giữa hai nút.
- Trọng số biểu diễn chi phí được quy ước cho tuyến kết nối.

Thuật toán tối ưu tổng trọng số của đường đi. Nó không tự giải quyết toàn bộ bài toán thiết kế mạng điện thực tế như phân bố công suất, sụt áp, tổn thất điện năng hay giới hạn dòng điện.

## 2. Vì sao chọn Bellman–Ford?

Bellman–Ford là thuật toán tìm đường đi ngắn nhất từ một nguồn, có thể xử lý cạnh mang trọng số âm và phát hiện chu trình âm có thể đi tới từ nguồn.

Đây là điểm khác biệt quan trọng so với Dijkstra: Dijkstra tiêu chuẩn yêu cầu trọng số cạnh không âm, trong khi Bellman–Ford không có yêu cầu đó.

Nếu tất cả trọng số trong mạng điện đều không âm, Dijkstra thường có hiệu năng tốt hơn. Bellman–Ford vẫn hữu ích trong dự án khi cần minh họa thuật toán tổng quát, kiểm tra trọng số âm hoặc phát hiện chu trình âm.

## 3. Cơ sở toán học

### 3.1. Đường đi và khoảng cách

Với một đường đi \(P\) từ \(s\) đến \(v\), tổng trọng số là:

\[
W(P)=\sum_{(u,x)\in P}w(u,x)
\]

Khoảng cách ngắn nhất từ \(s\) đến \(v\) được định nghĩa:

\[
\delta(s,v)=\min_{P:s\leadsto v} W(P)
\]

Nếu không có đường đi từ \(s\) đến \(v\), ta quy ước khoảng cách là \(+\infty\).

Nếu có chu trình âm đi tới được từ \(s\) và từ chu trình đó có thể đi tới \(v\), không tồn tại giá trị nhỏ nhất hữu hạn cho khoảng cách đến \(v\): có thể đi vòng chu trình âm thêm nhiều lần để giảm tổng trọng số mãi.

### 3.2. Vì sao cần tối đa \(|V|-1\) lượt?

Nếu không có chu trình âm ảnh hưởng đến đường đi, một đường đi ngắn nhất có thể chọn sao cho không lặp đỉnh. Một đường đi không lặp đỉnh trong đồ thị có \(|V|\) đỉnh chứa nhiều nhất \(|V|-1\) cạnh.

Do đó, chỉ cần tối đa \(|V|-1\) lượt nới lỏng toàn bộ cạnh để bảo đảm các đường đi ngắn nhất có thể được phát hiện.

### 3.3. Phép nới lỏng cạnh

Với cạnh \(u\rightarrow v\) có trọng số \(w(u,v)\), nếu đã biết đường đi từ nguồn đến \(u\), ta thử đi tiếp từ \(u\) đến \(v\):

\[
candidate=dist[u]+w(u,v)
\]

Nếu:

\[
candidate<dist[v]
\]

thì cập nhật:

\[
dist[v]\leftarrow candidate
\]

\[
predecessor[v]\leftarrow u
\]

`dist[v]` lưu chi phí tốt nhất đang biết từ nguồn đến \(v\). `predecessor[v]` lưu đỉnh đứng trước \(v\) trên đường đi tương ứng.

Phải kiểm tra `dist[u]` khác vô cùng trước khi cộng trọng số. Nếu \(u\) chưa thể đi tới từ nguồn, cạnh xuất phát từ \(u\) không thể tạo ra một đường đi hợp lệ từ nguồn.

## 4. Các bước của thuật toán

### Bước 1. Khởi tạo

Với mọi đỉnh \(v\):

\[
dist[v]=+\infty
\]

\[
predecessor[v]=null
\]

Riêng đỉnh nguồn:

\[
dist[s]=0
\]

Chi phí từ nguồn đến chính nó bằng 0.

### Bước 2. Lặp nới lỏng cạnh

Thực hiện tối đa \(|V|-1\) lượt. Trong mỗi lượt, duyệt tất cả cạnh:

1. Lấy cạnh \((u,v,w)\).
2. Kiểm tra \(dist[u]\) có hữu hạn hay không.
3. Tính \(candidate=dist[u]+w\).
4. Nếu `candidate` nhỏ hơn `dist[v]`, cập nhật khoảng cách và đỉnh tiền nhiệm.
5. Ghi nhận rằng lượt này đã có thay đổi.

### Bước 3. Dừng sớm

Nếu một lượt không có bất kỳ cập nhật nào, dừng thuật toán.

Khi không có khoảng cách nào được cải thiện sau khi đã xét toàn bộ cạnh, các lượt tiếp theo cũng không tạo ra kết quả tốt hơn. Dừng sớm giúp tiết kiệm thời gian trên những đồ thị hội tụ nhanh.

### Bước 4. Kiểm tra chu trình âm

Duyệt lại các cạnh. Nếu tồn tại cạnh \((u,v,w)\) sao cho:

\[
dist[u]\ne+\infty
\]

và:

\[
dist[u]+w<dist[v]
\]

thì vẫn có thể cải thiện khoảng cách sau \(|V|-1\) lượt. Điều này chứng tỏ tồn tại chu trình âm có thể đi tới từ nguồn.

Chỉ kiểm tra các cạnh có đầu \(u\) đi tới được từ nguồn. Chu trình âm nằm hoàn toàn trong vùng không thể đi tới từ nguồn không ảnh hưởng đến kết quả của lần chạy này.

### Bước 5. Xác định vùng bị ảnh hưởng

Nếu cần xác định chính xác các đỉnh không có khoảng cách ngắn nhất hữu hạn:

1. Đánh dấu các đỉnh có thể được cải thiện trong lượt kiểm tra chu trình âm.
2. Từ các đỉnh này, duyệt theo các cạnh đi ra.
3. Đánh dấu tất cả đỉnh có thể đi tới từ chúng.
4. Các đỉnh được đánh dấu là vùng bị ảnh hưởng bởi chu trình âm.

Không nên kết luận mọi đỉnh trong đồ thị đều bị ảnh hưởng chỉ vì phát hiện một chu trình âm.

## 5. Giả mã

```text
BELLMAN_FORD(G, s):
    for each vertex v in V:
        dist[v] = INFINITY
        predecessor[v] = null

    dist[s] = 0

    for i = 1 to |V| - 1:
        changed = false

        for each edge (u, v, w) in E:
            if dist[u] != INFINITY:
                candidate = dist[u] + w

                if candidate < dist[v]:
                    dist[v] = candidate
                    predecessor[v] = u
                    changed = true

        if changed == false:
            break

    negativeCycleSeeds = empty set

    for each edge (u, v, w) in E:
        if dist[u] != INFINITY
           and dist[u] + w < dist[v]:
            add v to negativeCycleSeeds

    affected = all vertices reachable from negativeCycleSeeds

    return dist, predecessor, affected
```

`negativeCycleSeeds` là các đỉnh có thể được cải thiện thêm. `affected` là các đỉnh có thể đi tới từ những đỉnh đó. Khi không có chu trình âm có thể tiếp cận, tập `affected` rỗng.

## 6. Ví dụ tính toán

Xét đồ thị gồm các đỉnh \(A,B,C,D,E\), nguồn \(A\):

| Cạnh | Trọng số |
|---|---:|
| A → B | 6 |
| A → C | 7 |
| B → C | 8 |
| B → D | 5 |
| B → E | -4 |
| C → D | -3 |
| C → E | 9 |
| D → B | -2 |
| E → D | 7 |

Đây là dữ liệu minh họa cho thuật toán, không phải thông số của mạng điện thực tế.

### 6.1. Khởi tạo

| Đỉnh | A | B | C | D | E |
|---|---:|---:|---:|---:|---:|
| `dist` ban đầu | 0 | ∞ | ∞ | ∞ | ∞ |

### 6.2. Kết quả sau khi hội tụ

| Đỉnh | A | B | C | D | E |
|---|---:|---:|---:|---:|---:|
| `dist` | 0 | 2 | 7 | 4 | -2 |

Giải thích các kết quả:

- Đến A: chi phí 0.
- Đến C: đường A → C, chi phí 7.
- Đến D: đường A → C → D, chi phí \(7+(-3)=4\).
- Đến B: đường A → C → D → B, chi phí \(7-3-2=2\).
- Đến E: đường A → C → D → B → E, chi phí \(7-3-2-4=-2\).

Chu trình B → E → D → B có tổng trọng số:

\[
-4+7-2=1
\]

Vì tổng trọng số dương nên chu trình này không phải chu trình âm. Sau bước kiểm tra, không phát hiện chu trình âm có thể tiếp cận từ A.

## 7. Truy vết đường đi

Mảng `predecessor` cho phép khôi phục đường đi sau khi thuật toán hoàn tất.

Để truy vết từ nguồn \(s\) đến đích \(t\):

1. Bắt đầu từ \(t\).
2. Lấy `predecessor[t]`.
3. Tiếp tục lần ngược qua các đỉnh tiền nhiệm.
4. Dừng khi gặp \(s\).
5. Đảo ngược danh sách để nhận thứ tự từ nguồn đến đích.

Ví dụ, nếu:

```text
predecessor[E] = B
predecessor[B] = D
predecessor[D] = C
predecessor[C] = A
```

thì lần ngược từ E thu được:

```text
E <- B <- D <- C <- A
```

Đảo ngược lại:

```text
A -> C -> D -> B -> E
```

Tổng trọng số đường đi:

\[
7+(-3)+(-2)+(-4)=-2
\]

Các trường hợp cần xử lý riêng:

- \(s=t\): đường đi chỉ gồm đỉnh nguồn, chi phí bằng 0.
- Không có đường đi: thông báo đích không thể đi tới.
- Đích bị ảnh hưởng bởi chu trình âm: không hiển thị một đường đi ngắn nhất hữu hạn.
- Khi truy vết, cần giới hạn số lần lần ngược hoặc phát hiện lặp để tránh vòng lặp vô hạn nếu dữ liệu tiền nhiệm không hợp lệ.

## 8. Chứng minh tính đúng đắn

Có thể giải thích tính đúng đắn dựa trên số cạnh tối đa của đường đi ngắn nhất.

**Bất biến:** Sau \(k\) lượt nới lỏng toàn bộ cạnh, khoảng cách của mọi đỉnh có đường đi từ nguồn gồm không quá \(k\) cạnh đã được tính đúng hoặc đã có giá trị không lớn hơn chi phí của đường đi đó.

- **Cơ sở:** Trước khi lặp, `dist[s] = 0` là đúng cho đường đi gồm 0 cạnh. Các đỉnh khác chưa có đường đi nào được ghi nhận nên có giá trị vô cùng.
- **Bước quy nạp:** Giả sử sau \(k-1\) lượt, các đường đi có tối đa \(k-1\) cạnh đã được xét. Với đường đi gồm \(k\) cạnh kết thúc tại \(v\), gọi \(u\) là đỉnh ngay trước \(v\). Khi xét cạnh \((u,v)\), thuật toán thử `dist[u] + w(u,v)` và cập nhật `dist[v]` nếu giá trị này tốt hơn. Vì vậy, đường đi thêm một cạnh được xem xét.
- **Kết luận:** Một đường đi ngắn nhất không có chu trình lặp có tối đa \(|V|-1\) cạnh. Do đó, sau tối đa \(|V|-1\) lượt, các khoảng cách ngắn nhất hữu hạn đã được tìm thấy nếu không có chu trình âm ảnh hưởng.

Nếu sau đó vẫn có cạnh giúp giảm khoảng cách, đường đi có thể tiếp tục được cải thiện sau \(|V|-1\) cạnh. Điều này chỉ có thể xảy ra khi tồn tại chu trình âm có thể đi tới từ nguồn. Vì vậy, lượt kiểm tra cuối dùng để phát hiện chu trình âm.

## 9. Phân tích độ phức tạp

Ký hiệu:

- \(V=|V|\): số đỉnh.
- \(E=|E|\): số cạnh.

### 9.1. Độ phức tạp thời gian

Mỗi lượt chính duyệt tối đa \(E\) cạnh. Có tối đa \(V-1\) lượt:

\[
O((V-1)E)=O(VE)
\]

Lượt kiểm tra chu trình âm duyệt thêm \(E\) cạnh, vẫn không làm thay đổi bậc độ phức tạp.

Nếu cần lan truyền đánh dấu các đỉnh bị ảnh hưởng bằng BFS/DFS trên danh sách kề, phần này tốn \(O(V+E)\).

Vì vậy, tổng độ phức tạp thời gian trường hợp xấu nhất vẫn là:

\[
\boxed{O(VE)}
\]

Dừng sớm có thể giảm thời gian thực tế, nhưng không thay đổi độ phức tạp trường hợp xấu nhất.

### 9.2. Độ phức tạp bộ nhớ

Với danh sách cạnh:

- Danh sách cạnh: \(O(E)\).
- Mảng khoảng cách: \(O(V)\).
- Mảng tiền nhiệm: \(O(V)\).
- Tập đánh dấu đỉnh bị ảnh hưởng: \(O(V)\).

Bộ nhớ phụ trợ và lưu trữ đồ thị có bậc:

\[
\boxed{O(V+E)}
\]

Nếu chương trình lưu toàn bộ lịch sử các bước để mô phỏng, bộ nhớ thực tế tăng thêm theo số trạng thái được lưu.

## 10. Phân tích các trường hợp đặc biệt

| Trường hợp | Cách xử lý / kết quả mong đợi |
|---|---|
| Một đỉnh, không có cạnh | Khoảng cách nguồn bằng 0 |
| Không có đường đến đích | Khoảng cách vô cùng, báo không có đường đi |
| Cạnh trọng số 0 | Xử lý như cạnh bình thường |
| Cạnh trọng số âm, không có chu trình âm | Vẫn tìm được đường đi ngắn nhất |
| Chu trình âm không thể tới từ nguồn | Không ảnh hưởng lần chạy từ nguồn |
| Chu trình âm tới được từ nguồn | Phát hiện chu trình âm |
| Đích nằm ngoài vùng ảnh hưởng chu trình âm | Khoảng cách đến đích vẫn có thể hữu hạn |
| Đích nằm trong vùng ảnh hưởng chu trình âm | Không có khoảng cách ngắn nhất hữu hạn |
| Nhiều đường đi cùng chi phí | Có thể trả về một trong các đường đi tối ưu |
| Trọng số lớn | Cần kiểm soát tràn số khi cộng |

## 11. Đánh giá ưu điểm và hạn chế

### Ưu điểm

- Xử lý được cạnh có trọng số âm.
- Phát hiện chu trình âm có thể tiếp cận từ nguồn.
- Tìm khoảng cách từ một nguồn đến tất cả đỉnh có thể đi tới.
- Có thể khôi phục đường đi bằng mảng tiền nhiệm.
- Quy trình lặp và nới lỏng cạnh dễ mô phỏng, phù hợp mục tiêu học tập.

### Hạn chế

- Thời gian chạy \(O(VE)\), có thể chậm với đồ thị lớn.
- Nếu mọi trọng số đều không âm, Dijkstra thường là lựa chọn hiệu quả hơn.
- Chu trình âm làm mất ý nghĩa khoảng cách ngắn nhất hữu hạn đối với vùng đỉnh bị ảnh hưởng.
- Chất lượng kết quả phụ thuộc vào việc mô hình hóa đồ thị và trọng số chính xác.

## 12. Liên hệ với mã nguồn dự án

Trong mã nguồn, cần đối chiếu các thành phần sau với cách đặt tên thực tế:

| Thành phần thuật toán | Vai trò trong chương trình |
|---|---|
| Tập đỉnh | Lưu các nút/trạm điện |
| Tập cạnh | Lưu đỉnh đầu, đỉnh cuối và trọng số |
| Mảng khoảng cách | Lưu chi phí tốt nhất từ nguồn |
| Mảng tiền nhiệm | Dùng để truy vết đường đi |
| Vòng lặp nới lỏng | Cập nhật khoảng cách qua các cạnh |
| Cờ thay đổi | Hỗ trợ dừng sớm |
| Lượt kiểm tra cuối | Phát hiện chu trình âm |
| Dữ liệu bước chạy | Phục vụ hiển thị hoặc mô phỏng nếu được triển khai |
| Thống kê hiệu năng | Ghi nhận số lượt quét, số cạnh xét, số lần cập nhật hoặc thời gian chạy theo cách chương trình định nghĩa |

Khi viết báo cáo, nên kiểm tra trực tiếp `Source/hoang/bellmanFord.mjs` để ghi đúng tên hàm, tên biến và cách đếm thống kê. Không nên khẳng định chương trình có một chức năng nếu mã nguồn hiện tại chưa triển khai chức năng đó.

## 13. Kết luận

Bellman–Ford giải bài toán đường đi ngắn nhất từ một đỉnh nguồn bằng cách khởi tạo khoảng cách, nới lỏng toàn bộ cạnh tối đa \(|V|-1\) lượt và kiểm tra chu trình âm ở lượt cuối. Thuật toán có độ phức tạp thời gian \(O(VE)\) và có thể xử lý trọng số âm.

Trong dự án, thuật toán được áp dụng bằng cách mô hình hóa các trạm điện thành đỉnh, các tuyến kết nối thành cạnh và chi phí thành trọng số. Kết quả tìm được là tuyến có tổng trọng số nhỏ nhất theo dữ liệu đầu vào. Đây là kết quả tối ưu trên mô hình đồ thị, không thay thế quá trình tính toán và thẩm định kỹ thuật điện thực tế.

## 14. Tài liệu tham khảo

1. Bellman, R. (1958). On a routing problem. *Quarterly of Applied Mathematics, 16*(1), 87–90.
2. Ford, L. R. (1956). *Network Flow Theory*. RAND Corporation.
3. Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). *Introduction to Algorithms* (4th ed.). MIT Press.
4. Mã nguồn dự án: `Source/hoang/bellmanFord.mjs`.
5. Bộ kiểm thử dự án: `Source/tests/bellmanFord.test.mjs`.
