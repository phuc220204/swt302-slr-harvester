# Hướng dẫn dùng SWT302 SLR Harvester, từng bước có hình

Dành cho thành viên nhóm N1 làm RBL-1 (Tuần 6). Quy trình 12 bước của môn (cái gì làm trước, ra file nào) nằm trong issue phân công của bạn ở repo nhóm `RT-SWT302-W3-01-nhom1`; file này chỉ nói **bấm gì trong extension**.

Ảnh chụp từ bản v0.2.1 khi nhóm còn làm đề trước, nên chuỗi và số liệu trong ảnh khác đề W3-01; các nút và vị trí không đổi ở v0.3.0. Số liệu ví dụ trong chữ là của đề W3-01, lấy ngày 09/12/2026.

## Mục lục

1. [Cài đặt](#1-cài-đặt-5-phút)
2. [Thiết lập](#2-tab-1-thiết-lập)
3. [Thu thập theo từng nguồn](#3-tab-2-thu-thập)
4. [Bảng các lượt: lý do chỉnh, xóa lượt](#4-bảng-các-lượt-đã-chạy)
5. [Làm sạch: bỏ trùng, ô trống, thêm bài nền của thẻ RQ](#5-tab-3-làm-sạch)
6. [Snowball](#6-tab-4-snowball)
7. [Xuất 01, khung 02, search-log](#7-tab-5-xuất)
8. [Gộp nhóm (PL)](#8-tab-gộp-nhóm-pl)
9. [Xóa dữ liệu, cập nhật bản mới, lỗi hay gặp](#9-xóa-dữ-liệu-cập-nhật-lỗi-hay-gặp)

---

## 1. Cài đặt (5 phút)

1. Vào [Releases](https://github.com/phuc220204/swt302-slr-harvester/releases/latest), ở mục **Assets** tải file `swt302-slr-harvester-v<phiên bản>.zip`. **Không** tải "Source code".
2. Chuột phải file zip → **Extract All…** → **Extract**. Windows tạo 2 lớp thư mục:

   ```
   swt302-slr-harvester-v0.3.0\        <- lớp ngoài, KHÔNG chọn
   └─ swt302-slr-harvester\            <- CHỌN thư mục này (có manifest.json bên trong)
      ├─ manifest.json
      ├─ sidepanel.html  background.js
      ├─ assets\
      └─ icons\
   ```

   Nên để thư mục ở chỗ cố định (vd `Documents\swt302-slr-harvester`): Chrome đọc trực tiếp từ đó, xóa đi là extension hỏng.
3. Gõ `chrome://extensions` (Chrome, Cốc Cốc) hoặc `edge://extensions` (Edge) vào thanh địa chỉ.
4. Bật **Developer mode** (Edge tiếng Việt: *Chế độ dành cho nhà phát triển*).
5. Bấm **Load unpacked** (*Tải mục đã giải nén*) → đi vào lớp ngoài → chọn thư mục **bên trong** `swt302-slr-harvester` → **Select Folder**.
6. Bấm nút mảnh ghép trên thanh công cụ → ghim **SWT302 SLR Harvester**. Bấm icon kính lúp để mở **side panel** bên phải. Panel giữ nguyên khi bạn chuyển tab.

Báo "Manifest file is missing" / "Tệp kê khai bị thiếu" nghĩa là chọn sai thư mục (lớp ngoài, hoặc tải nhầm Source code).

## 2. Tab 1. Thiết lập

![Tab Thiết lập](img/01-thiet-lap.jpg)

1. **Họ tên**: ghi vào đầu đoạn search-log.
2. **Nguồn phụ trách**: chọn dòng có tên mình (IEEE Xplore — Yến Nhi, ACM DL — Phương, OpenAlex — Tùng, Semantic Scholar — Khoa, Google Scholar — Phúc).
3. **IC-Y: năm xuất bản từ** = `2018` (đã chốt trong `team-synthesis/ie_criteria.md`). Công cụ lọc năm khi gọi API và cảnh báo khi file nhập có bài trước năm này.
4. **Search string**: phải là **String A** của thẻ RQ (3 khối P · I · O). Lỡ sửa thì bấm *Khôi phục search string gốc của thẻ RQ*.
5. **API key** (không bắt buộc): dán vào ô tương ứng. Key chỉ lưu trong trình duyệt của bạn. **Không** dán key vào repo, báo cáo, prompt AI, và che key khi chụp màn hình.

## 3. Tab 2. Thu thập

Nội dung tab đổi theo nguồn bạn chọn ở tab Thiết lập.

### OpenAlex (Tùng) và Semantic Scholar (Khoa): chạy API

![Tab Thu thập, nguồn OpenAlex](img/02-thu-thap-openalex.jpg)

1. Ô **Chuỗi gửi tới OpenAlex** đã chuyển sẵn cú pháp. Chuỗi trong ô này được ghi **nguyên văn** vào log.
2. OpenAlex: chọn **Tìm trong → Tiêu đề + abstract** (theo cô: dán String A vào ô tìm Title & abstract).
3. Bấm **Chạy API OpenAlex**. Thanh xanh báo "nguồn báo X kết quả, lấy về Y".
4. Semantic Scholar: bấm **+ Thêm … chuỗi rút gọn** để có thêm các lượt rút gọn (mỗi dòng một lượt), rồi **Chạy API Semantic Scholar**. Báo 429 thì để công cụ tự chờ và thử lại; muốn dừng bấm **Dừng**.

**Khi kết quả quá ít hoặc quá nhiều**, công cụ hiện gợi ý theo bảng của cô:

![Cảnh báo dưới 20 kết quả](img/03-duoi-20-ket-qua.jpg)

Ví dụ thật ngày 09/12: String A trên OpenAlex (tiêu đề + abstract, năm ≥ 2018) ra **56** kết quả, nằm trong khoảng 20–500 nên giữ nguyên chuỗi. Dưới 20 thì công cụ gợi ý bỏ khối O (bỏ khối O ra 106). Trên 500 thì công cụ gợi ý thêm `AND "OWASP Benchmark"`; bấm **dùng chuỗi này** rồi chạy lại.

### IEEE Xplore (Nhi): xuất CSV rồi nhập

![Tab Thu thập, nguồn IEEE Xplore](img/09-ieee.jpg)

1. Chép chuỗi trong ô **Chuỗi gửi tới IEEE Xplore**.
2. Trên ieeexplore.ieee.org: **Advanced Search → Command Search** → dán chuỗi → Search → lọc năm 2018 trở đi ở cột trái.
3. Ghi lại số kết quả trang báo. Bấm **Export → Search Results → CSV** (tối đa 2.000 dòng/lần).
4. Về extension, khung **Nhập file xuất từ trang web**:
   - **Số kết quả trang web hiển thị**: số ở bước 3.
   - **Trường tìm + bộ lọc**: vd `Command Search, All Metadata; năm 2018–2026`.
   - **Choose Files** → chọn file CSV vừa tải.
5. Có IEEE API key thì bấm **Chạy API IEEE Xplore** thay cho bước 2–4.

### ACM DL (Phương): đọc trang hoặc nhập BibTeX

1. Trên dl.acm.org: **Advanced Search** → dán String A, chọn trường **Title / Abstract / Keyword**, lọc năm 2018 trở đi.
2. Cách 1: ở **mỗi trang kết quả**, bấm **Đọc trang đang xem** trong extension, rồi tự sang trang sau và bấm tiếp.
3. Cách 2: ở mỗi trang, chọn tất cả → **Export Citations → BibTeX** → tải file .bib → nhập vào khung **Nhập file xuất từ trang web**.
4. Điền ô **Trường tìm + bộ lọc**, vd `Title/Abstract/Keyword; năm 2018–2026`.

### Google Scholar (Phúc): đọc trang đang xem

![Tab Thu thập, nguồn Google Scholar](img/08-scholar.jpg)

1. Scholar không chạy được chuỗi dài. Công cụ tách String A thành 2 nhóm chuỗi rút gọn (mỗi khối một từ khóa): **Đủ các khối** và **Bỏ khối O**.
2. Bấm **mở** cạnh một chuỗi: Scholar mở với bộ lọc năm ≥ IC-Y.
3. Ở mỗi trang kết quả, bấm **Đọc trang đang xem**. Tự chuyển trang, rồi bấm tiếp. Chuỗi ra 0 kết quả vẫn bấm đọc để ghi lượt vào log.
4. Công cụ **không** tự mở trang hay chuyển trang, và không vượt captcha (Scholar cấm truy vấn tự động). Gặp captcha thì tự xác minh rồi mới bấm đọc.
5. Bản ghi Scholar thường thiếu DOI và abstract: sang tab Làm sạch bấm **Tìm DOI theo tiêu đề** rồi **Bổ sung abstract theo DOI**.

### Nhập file làm tay từ trước (.xlsx, .csv)

Khung **Nhập file xuất từ trang web** nhận CSV (IEEE, OpenAlex, Scopus), BibTeX (ACM, Scholar), Excel `.xlsx` (đọc mọi sheet) và `01_all_records.csv` đã xuất. Cột Search Query / Retrieved At trong file được giữ nguyên. Chuỗi trong file thiếu khối của thẻ RQ thì lượt đó bị đánh dấu "KHÔNG khớp thẻ RQ": ghi lý do, hoặc xóa lượt và chạy lại bằng String A.

## 4. Bảng các lượt đã chạy

![Bảng các lượt đã chạy](img/04-cac-luot-da-chay.jpg)

Mỗi lượt là một dòng trong search-log:

| Cột | Ý nghĩa |
|---|---|
| Nguồn · Cách | nguồn và cách lấy (API, Nhập file, Đọc trang đang xem, Thêm theo DOI) |
| Khối | số khối của chuỗi đã gửi so với thẻ RQ: `3 khối (P·I·O)`, `2 khối (bỏ khối O)`, `4 khối (thêm: OWASP Benchmark)`; thiếu khối P thì ghi "KHÔNG khớp thẻ RQ" |
| Báo · Lấy · Thêm | số kết quả nguồn báo · số lấy về · số dòng thêm vào bảng |
| Dòng dưới | chuỗi đã gửi nguyên văn, trường tìm + bộ lọc |
| Ô "Lý do chỉnh / ghi chú" | **bắt buộc điền khi chỉnh chuỗi**, vd "String A ra 1 kết quả (< 20): bỏ khối O theo luật của cô" |
| × | xóa lượt đó và các bản ghi của nó. Bấm 1 lần nút đổi chữ, bấm lần 2 trong 5 giây mới xóa |

Lượt chạy thử, chạy sai chuỗi: xóa bằng × để log sạch.

## 5. Tab 3. Làm sạch

![Tab Làm sạch](img/05-lam-sach.jpg)

1. Dòng đầu: số bản ghi lấy về → số sau bỏ trùng (trùng DOI bao nhiêu, trùng tên + tác giả + năm bao nhiêu).
2. **Trống: doi · abstract · year**: đây là "Kiểm 1 phút" của cô. Abstract trống quá nửa thì bấm **Bổ sung abstract theo DOI**.
3. **Tìm DOI theo tiêu đề**: cho bản ghi thiếu DOI (Scholar, ACM đọc trang). Chỉ nhận khi tiêu đề khớp hoàn toàn.
4. **Chọn ngẫu nhiên 5 bản ghi để đối chiếu**: mở từng link, so tiêu đề, năm, DOI với trang gốc (phép kiểm 2 của cô).
5. **Thêm bài theo DOI**: bấm **Nạp 19 DOI bài nền của thẻ SP27-W3-01** (hoặc dán DOI / link, mỗi dòng một bài) → **Thêm vào bảng**. Chúng có `database = Thẻ RQ` và vẫn phải qua 2 vòng lọc.
6. Danh sách bên dưới: nút × xóa một bài khỏi bảng (vd bài rõ ràng là rác do lỗi đọc trang).

Chú ý trong ảnh: "Toward Instructions-as-Code…" xuất hiện 2 lần, năm 2026 và 2025 (bản preprint và bản đăng). Công cụ **không** tự gộp vì khác năm. Khi lọc vòng 1, giữ bản đã đăng, bản kia ghi `EC-D`.

## 6. Tab 4. Snowball

![Tab Snowball](img/06-snowball.jpg)

Chỉ làm sau khi lọc vòng 2 xong và đã chọn seed (INCLUDE vòng 2, `near_rq` ≥ 3/4, citation 10–200).

1. Dán **DOI seed**. **Lấy qua**: Semantic Scholar (theo hướng dẫn của cô); báo 429 mãi thì chọn OpenAlex.
2. Bấm **Lùi (References)**. Công cụ loại sẵn bài trước 2018 (IC-Y) và bài đã có trong bảng (EC-D), báo "Còn N bài để lướt tiêu đề".
3. Lướt tiêu đề, tick bài có vẻ liên quan, bấm **Thêm … bài vào bảng**. Không có bài nào liên quan thì vẫn bấm **Thêm 0 bài vào bảng** để lượt được ghi vào bảng snowballing (số đã lướt, thêm 0). **Hủy** bỏ lượt, không ghi gì.
4. Làm tương tự với **Tiến (Citations)**.
5. Dòng thêm vào có `source = snowball-back` / `snowball-fwd`, `seed = DOI seed`. **Bảng snowballing** bên dưới (Seed DOI · Vòng · Hướng · Đã lướt · Thêm vào 01 · Include cuối) đi vào search-log. Cột *Include cuối* điền sau khi lọc xong 2 vòng.
6. Chỉ một lượt: không snowball tiếp từ bài mới tìm được.

## 7. Tab 5. Xuất

![Tab Xuất](img/07-xuat.jpg)

1. **Tải 01_all_records.csv**: 13 cột chuẩn, UTF-8 có BOM (mở bằng Excel không lỗi dấu), `url = https://doi.org/<DOI>`. Chép vào `<ten>/SLR/01_all_records.csv`.
2. `record_id` đánh khi gộp, **trước** bỏ trùng, nên 01 có thể nhảy số (R001, R003…). Giữ nguyên id ở 02 và 03.
3. **Tải khung 02_after_screening_v1.csv**: các dòng 01 + 2 cột trống `v1_decision`, `v1_reason`. Điền INCLUDE / EXCLUDE / Unsure và mã IC/EC. Không sửa 13 cột cũ.
4. **Chép đoạn search-log** (hoặc **Tải đoạn search-log (.md)**) → dán vào `<ten>/SLR/search-log.md`. Đọc lại phần **Xem trước search-log**: cột *Trường tìm + bộ lọc* và *Lý do chỉnh* phải đủ.
5. Commit: `[RBL-1A] add search-log + 01 - <ten-khong-dau>`.

## 8. Tab Gộp nhóm (PL)

Bước 11: PL chọn file `03_final_included.csv` (hoặc 01) của mọi thành viên. Công cụ bỏ trùng giữa các nguồn (DOI rồi tiêu đề), cột `database` của bài trùng ghi tất cả nguồn tìm thấy, và tính số liệu cho `prisma-team.md` (**Chép số liệu PRISMA nhóm**).

## 9. Xóa dữ liệu, cập nhật, lỗi hay gặp

- **Xóa phiên làm việc** (cuối tab Thu thập và tab Xuất): xóa mọi lượt, bản ghi, snowballing. Bấm 2 lần. Nên tải CSV trước.
- **Cập nhật bản mới**: tải zip mới, giải nén **đè** lên thư mục cũ, vào `chrome://extensions` bấm ↻ ở thẻ extension. Dữ liệu phiên và API key được giữ.

| Hiện tượng | Cách xử lý |
|---|---|
| Bấm × hoặc Xóa phiên không thấy gì | Bấm lần 2 trong 5 giây (nút đã đổi chữ). Bản trước v0.2.0 bị lỗi này: cập nhật bản mới |
| Lượt ghi "KHÔNG khớp thẻ RQ" | Chuỗi thiếu khối P/I. Xóa lượt, khôi phục String A ở tab Thiết lập, chạy lại; hoặc ghi lý do nếu cố ý |
| Semantic Scholar báo 429 | Bình thường khi không có key. Để công cụ tự chờ; hoặc xin key miễn phí |
| Đọc trang Scholar ra 0 bản ghi | Trang đang hiện captcha hoặc không phải trang kết quả. Tự xác minh captcha, tải lại trang rồi bấm đọc |
| Excel mở 01 bị lỗi dấu | Mở bằng Data → From Text/CSV, chọn UTF-8; hoặc mở bằng Google Sheets |
| Số "Lấy" < số "Báo" | Nguồn giới hạn (Scholar 1.000, IEEE 2.000/lần) hoặc đạt Giới hạn bản ghi/lượt ở tab Thiết lập. Ghi giải thích vào lý do |

Gửi ảnh chụp lỗi cho Phúc (che API key).
