# SWT302 SLR Harvester

Extension Chrome giúp nhóm thu thập bản ghi tài liệu cho bước **RBL-1 (Tuần 6)** và xuất `01_all_records.csv` đúng **13 cột chuẩn**:

`record_id, database, source, title, authors, year, venue, doi, abstract, url, query, retrieved_date, seed`

Công cụ làm theo đúng hướng dẫn của môn:

- Tự động hóa **chỉ qua API** (OpenAlex, Semantic Scholar, IEEE Xplore, arXiv).
- **Google Scholar và ACM DL không bị truy vấn tự động.** Bạn tự tìm trên web rồi nhập file BibTeX/CSV xuất ra, hoặc bấm "Đọc trang đang xem". Nút này chỉ đọc trang đang mở: không tự chuyển trang, không vượt captcha.
- Mỗi lượt ghi **đúng chuỗi đã gửi**, ngày, số kết quả nguồn báo và số lấy về.
- Bỏ trùng theo DOI rồi theo tiêu đề chuẩn hóa, có số trước/sau.
- Đếm ô trống ở `doi`/`abstract`/`year` và bổ sung abstract theo DOI.
- Snowballing một lượt (lùi + tiến).
- Xuất CSV UTF-8 có BOM, kèm đoạn Markdown để dán vào `search-log.md`.

## Cài đặt (2 phút, không cần Node)

1. Vào [Releases](../../releases/latest) và tải `swt302-slr-harvester-v0.1.0.zip`.
2. Giải nén. Bạn sẽ có thư mục `swt302-slr-harvester` (bên trong có `manifest.json`).
3. Mở Chrome (hoặc Edge, Cốc Cốc) và vào `chrome://extensions`.
4. Bật **Developer mode** (góc trên bên phải).
5. Bấm **Load unpacked** và chọn thư mục `swt302-slr-harvester` vừa giải nén.
6. Ghim icon kính lúp lên thanh công cụ. Bấm icon để mở **side panel** bên phải. Panel không tự đóng khi bạn bấm sang trang khác.

Cập nhật bản mới: tải zip mới, giải nén đè lên thư mục cũ, rồi bấm nút ↻ của extension trong `chrome://extensions`. Dữ liệu phiên và API key vẫn được giữ.

## API key (miễn phí, không bắt buộc)

| Nguồn | Có cần key? | Lấy ở đâu |
|---|---|---|
| OpenAlex | Không bắt buộc. Không có key thì dùng chung hạn mức miễn phí theo IP, nên có key thì ổn định hơn | https://openalex.org/settings/api |
| IEEE Xplore | Chỉ cần nếu muốn chạy API; không có thì dùng Export CSV | https://developer.ieee.org |
| Semantic Scholar | Không bắt buộc. Không có key hay bị báo 429; công cụ tự chờ rồi thử lại (tối đa ~5 phút) | https://www.semanticscholar.org/product/api |

Dán key ở tab **1. Thiết lập** (ô mật khẩu). Key chỉ lưu trong trình duyệt của bạn (`chrome.storage.local`). **Không** dán key vào repo, báo cáo, prompt AI hay ảnh chụp màn hình.

## Quy trình chung (ai cũng làm)

1. **Thiết lập:** điền họ tên, chọn nguồn phụ trách, IC-Y (năm tối thiểu, mặc định 2023). Search string mặc định là String A của thẻ RQ.
2. **Thu thập:** chạy theo hướng dẫn riêng của nguồn bạn (bên dưới).
   - Nguồn báo **> 500** kết quả: thêm `AND "AIDev"`.
   - Nguồn báo **< 20** kết quả: bỏ khối O. Công cụ hiện chuỗi gợi ý, bấm **dùng chuỗi này** rồi chạy lại.
3. **Làm sạch:**
   - Xem số trước/sau bỏ trùng và số ô trống.
   - Abstract trống quá nửa thì bấm **Bổ sung abstract theo DOI**.
   - Dán DOI của 20 bài trên thẻ RQ vào ô **Thêm bài theo DOI**. Các bài này là record ứng viên, vẫn phải screening.
4. **Kiểm chứng (3 phép kiểm của cô):**
   - Số "Lấy về" khớp số "Nguồn báo" và khớp số trang web hiển thị.
   - Bấm **Chọn ngẫu nhiên 5 bản ghi**, mở từng bài đối chiếu tiêu đề/năm/DOI.
   - Tick **Chỉ đếm, không thêm dòng** rồi chạy lại: phải ra cùng số.
5. **Snowball** (sau screening vòng 2):
   - Nhập DOI seed, bấm Lùi, lướt tiêu đề, tick bài liên quan, bấm Thêm. Làm tương tự với Tiến.
   - Bài trước IC-Y và bài đã có trong bảng bị loại tự động.
6. **Xuất:**
   - Tải `01_all_records.csv` và chép vào `<ten>/SLR/`.
   - Bấm **Chép đoạn search-log** rồi dán vào `<ten>/SLR/search-log.md`.
   - Commit theo quy ước của nhóm.

## Hướng dẫn theo người

| Người | Nguồn | Cách lấy |
|---|---|---|
| **Yến Nhi** | IEEE Xplore | 1. Trên ieeexplore.ieee.org vào **Advanced Search → Command Search**, dán chuỗi trong ô "Chuỗi gửi tới IEEE Xplore" và lọc năm ≥ IC-Y.<br>2. Ghi lại số kết quả trang web báo, rồi **Export → CSV** (tối đa 2.000 dòng/lần).<br>3. Trong extension, nhập số kết quả vào ô "Số kết quả trang web hiển thị", rồi chọn file CSV.<br>Có IEEE API key thì bấm **Chạy API IEEE Xplore** để đối chiếu. |
| **Phương** | ACM DL | 1. Trên dl.acm.org vào **Advanced Search**, dán chuỗi (Search within: Abstract/Title) và lọc năm.<br>2. Ở mỗi trang kết quả, tick chọn tất cả → **Export Citations → BibTeX → Download**.<br>3. Trong extension, chọn tất cả file `.bib` một lần.<br>Cách nhanh hơn: ở mỗi trang kết quả bấm **Đọc trang đang xem**. File BibTeX đầy đủ abstract hơn. |
| **Tùng** | OpenAlex | 1. Dán OpenAlex key, rồi bấm **Chạy API OpenAlex**. Mặc định tìm trong tiêu đề + abstract.<br>2. Đối chiếu bằng cách dán cùng chuỗi lên openalex.org. |
| **Khoa** | Semantic Scholar | 1. Bấm **Chạy API Semantic Scholar** với chuỗi đã chuyển cú pháp (`+` là AND, `\|` là OR).<br>2. Bấm **+ Thêm chuỗi rút gọn** để chạy thêm 4–5 lượt, mỗi khối một từ khóa.<br>3. Mỗi lượt được ghi riêng. Bị 429 thì cứ để công cụ tự chờ.<br>S2 **không tính vào PRISMA**, chủ yếu để tìm seed và snowballing. |
| **Phúc** | Google Scholar | 1. Tab Thu thập hiện 4 chuỗi rút gọn (mỗi khối một từ khóa, không ngoặc). Bấm **mở** để tìm trên Scholar.<br>2. Ở mỗi trang kết quả, bấm **Đọc trang đang xem**, rồi tự chuyển sang trang sau và bấm tiếp.<br>3. Hoặc lưu bài vào My library → Export BibTeX rồi nhập file.<br>4. Bản ghi Scholar thường thiếu DOI: vào tab Làm sạch bấm **Tìm DOI theo tiêu đề** (chỉ nhận khi tiêu đề khớp hoàn toàn).<br>Scholar **không tính vào PRISMA**. |
| (tùy chọn) | arXiv | Bấm **Chạy API arXiv**. Công cụ tự nghỉ 3 giây giữa các trang. Venue ghi `arXiv preprint`, DOI dạng `10.48550/arxiv.<id>`. |

Gặp captcha trên Google Scholar: tự xác minh trên trang, đợi một lúc rồi đọc tiếp. **Không** dùng công cụ nào để vượt captcha.

## Tab Gộp nhóm (bước 11)

PL nạp các file `01_all_records.csv` hoặc `03_final_included.csv` của mọi người. Công cụ bỏ trùng giữa các nguồn và ghi mọi nguồn đã tìm thấy bài đó vào cột `database` (vd `IEEE Xplore; ACM DL`). Sau đó tải `team-merged.csv` và chép số liệu cho `prisma-team.md`.

## Lưu ý về số liệu

- **Bỏ trùng:** cùng DOI là trùng. Không có DOI hoặc khác DOI nhưng cùng tiêu đề chuẩn hóa (chữ thường, bỏ dấu câu, gộp khoảng trắng) cũng là trùng. Nếu một bản là preprint arXiv và bản kia đã đăng, công cụ giữ DOI và venue của bản đã đăng.
- **`query`:** ghi chuỗi đã gửi tới nguồn đó. Với Scholar/ACM "Đọc trang đang xem" là chuỗi trên URL trang kết quả; với bài snowball là `references of <doi>` / `citations of <doi>`.
- **Lỗi:** mọi lỗi hiện rõ và được ghi vào log (cột Ghi chú). Công cụ không bỏ qua lỗi im lặng. Timeout là 20 giây, lỗi 429/5xx được thử lại có giới hạn.

## Phát triển

```powershell
npm install
npm test          # 30 test: chuẩn hóa, CSV có BOM, BibTeX, CSV IEEE/OpenAlex, bỏ trùng, cú pháp query, đọc trang mẫu
npm run build     # ra dist/ (Load unpacked thư mục này khi phát triển)
npm run package   # build + nén release/swt302-slr-harvester-v<version>.zip
npm run smoke     # gọi thật OpenAlex/arXiv/Semantic Scholar với search string của RQ
```

Mã nguồn: `src/core` (cột chuẩn, chuẩn hóa, CSV, BibTeX, bỏ trùng, query, search-log), `src/sources` (API), `src/readers` (đọc trang đang xem), `src/sidepanel` (giao diện React).

Nhóm N1 · SWT302 FA26-BL3W. Giấy phép MIT.
