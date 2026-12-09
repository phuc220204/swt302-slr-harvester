# SWT302 SLR Harvester

Extension Chrome giúp nhóm thu thập bản ghi tài liệu cho bước **RBL-1 (Tuần 6)** và xuất `01_all_records.csv` đúng **13 cột chuẩn**:

`record_id, database, source, title, authors, year, venue, doi, abstract, url, query, retrieved_date, seed`

Công cụ làm theo đúng hướng dẫn của môn:

- Tự động hóa **chỉ qua API** (OpenAlex, Semantic Scholar, IEEE Xplore, arXiv).
- **Google Scholar và ACM DL không bị truy vấn tự động.** Bạn tự tìm trên web rồi nhập file BibTeX/CSV xuất ra, hoặc bấm "Đọc trang đang xem". Nút này chỉ đọc trang đang mở: không tự chuyển trang, không vượt captcha.
- Mỗi lượt ghi **đúng chuỗi đã gửi**, ngày, số khối (3/4/2), trường tìm + bộ lọc năm, số kết quả nguồn báo, số lấy về và **lý do chỉnh**.
- `record_id` đánh khi gộp, **trước** bỏ trùng (đúng Bước 4). Bỏ trùng theo DOI, rồi theo tiêu đề + tác giả + năm (không có DOI: tiêu đề + năm), có số trước/sau.
- Đếm ô trống ở `doi`/`abstract`/`year` và bổ sung abstract theo DOI.
- Snowballing một lượt (lùi + tiến).
- Xuất `01_all_records.csv` (UTF-8 có BOM), khung `02_after_screening_v1.csv`, và đoạn Markdown để dán vào `search-log.md`.
- Nhập file CSV / BibTeX / **Excel .xlsx** (đọc mọi sheet); cảnh báo khi chuỗi trong file không khớp thẻ RQ hoặc có bài trước IC-Y.
- Xóa từng lượt (kèm bản ghi của lượt) hoặc xóa cả phiên: bấm 2 lần.

**Hướng dẫn từng bước có hình: [docs/HUONG_DAN.md](docs/HUONG_DAN.md)**

## Có gì mới ở v0.3.0 (đề SP27-W3-01)

- **Chuyển sang đề W3-01** (SpotBugs + Find Security Bugs so với Semgrep trên OWASP Benchmark). Mọi thông tin của đề (String A, tên dataset, IC-Y, DOI bài nền) gom vào `src/core/rq.ts`; đổi đề sau này chỉ sửa file đó.
- **IC-Y mặc định = 2018** (đã chốt trong `team-synthesis/ie_criteria.md`). Máy đã cài v0.2.x tự đổi chuỗi và IC-Y của đề cũ sang đề mới khi mở panel; họ tên, nguồn và API key được giữ. Chuỗi hoặc năm bạn đã tự chỉnh thì không bị đổi.
- **> 500 kết quả:** gợi ý thêm `AND "OWASP Benchmark"` (tên dataset) và có nút **dùng chuỗi này**.
- **Tab 5. Full-text (Bước 5):** nạp `02_after_screening_v1.csv`, chỉ xét dòng INCLUDE / Unsure, tìm bản mở hợp pháp qua OpenAlex, Unpaywall (điền email ở tab Thiết lập) và arXiv; hiện tên file gợi ý `Author_Year_Keyword.pdf`; chép dòng log `DOI | các cách đã thử | ngày` cho bài chưa có bản mở. Tab Snowball chuyển thành số 6.
- Tab Thiết lập hiện mã đề. Tab Làm sạch có nút **Nạp 19 DOI bài nền của thẻ SP27-W3-01** (bài thứ 20 chỉ có link Semantic Scholar, thêm tay nếu cần).

## Có gì mới ở v0.2.1

- Thêm [hướng dẫn có hình](docs/HUONG_DAN.md).
- Sửa chữ: Google Scholar là ô n4 trong PRISMA nhóm (mẫu của cô); Semantic Scholar là nguồn bổ sung. Bản trước ghi nhầm hai nguồn này "không tính vào PRISMA".

## Có gì mới ở v0.2.0

- **Xóa được:** nút × ở mỗi lượt trong tab Thu thập xóa lượt đó và các bản ghi của nó. Nút **Xóa phiên làm việc** có ở tab Thu thập và tab Xuất. Bấm lần 1 nút đổi chữ thành "Bấm lần nữa…", bấm lần 2 mới xóa (side panel không hiện hộp thoại xác nhận nên bản cũ bấm không có tác dụng).
- **Đúng định dạng của cô (RBL-1 Bước 3–4):**
  - `record_id` đánh trước bỏ trùng, nên 01 có thể nhảy số (R001, R003…). Giữ nguyên id này ở 02, 03.
  - Bỏ trùng: cùng DOI, hoặc cùng tên + tác giả + năm. Bản hội nghị / bản tạp chí mở rộng không tự gộp: đánh EC-D ở vòng 1.
  - `url` = `https://doi.org/<DOI>` khi có DOI.
  - search-log có cột Nguồn, Số khối, Trường tìm + bộ lọc, Lý do chỉnh; ghi số bản ghi không có DOI.
  - Thêm nút tải khung `02_after_screening_v1.csv` (01 + `v1_decision`, `v1_reason` để trống).
- **Nhập .xlsx:** đọc file Excel của công cụ khác (cột Title, Authors, Year, Venue, DOI, Source, Search Query, Retrieved At…), giữ chuỗi tìm và ngày lấy của từng dòng. Mỗi chuỗi tìm trong file thành một lượt trong log.

## Cài đặt (2 phút, không cần Node)

> **Quy tắc duy nhất cần nhớ:** khi bấm Load unpacked, phải chọn **đúng thư mục có file `manifest.json` nằm ngay bên trong**. Chọn sai thư mục sẽ báo lỗi "Manifest file is missing or unreadable" (tiếng Việt: "Tệp kê khai bị thiếu hoặc không thể đọc được").

**Cách A: dùng bản zip (khuyên dùng cho cả nhóm)**

1. Vào [Releases](../../releases/latest) và tải `swt302-slr-harvester-v0.3.0.zip` (ở mục **Assets**, **không** tải "Source code").
2. Chuột phải vào file zip → **Extract All…** → **Extract**. Windows tạo 2 lớp thư mục:

   ```
   swt302-slr-harvester-v0.3.0\          <- lớp ngoài, KHÔNG chọn thư mục này
   └─ swt302-slr-harvester\              <- CHỌN thư mục này
      ├─ manifest.json
      ├─ sidepanel.html
      ├─ background.js
      ├─ assets\
      └─ icons\
   ```

3. Mở trang quản lý tiện ích:
   - Chrome / Cốc Cốc: gõ `chrome://extensions` vào thanh địa chỉ.
   - Edge: gõ `edge://extensions`.
4. Bật **Developer mode** (Edge tiếng Việt: **Chế độ dành cho nhà phát triển**, ở cột trái hoặc góc trên bên phải).
5. Bấm **Load unpacked** (Edge tiếng Việt: **Tải mục đã giải nén**). Đi vào lớp ngoài, chọn thư mục **bên trong** `swt302-slr-harvester` (thư mục có `manifest.json`), rồi bấm **Select Folder**.
6. Ghim icon kính lúp lên thanh công cụ (nút hình mảnh ghép → ghim). Bấm icon để mở **side panel** bên phải. Panel không tự đóng khi bạn bấm sang trang khác.

**Cách B: dùng mã nguồn (người sửa code, hoặc đã clone repo)**

Thư mục gốc của repo **không** có `manifest.json` (file này nằm trong `public/` và chỉ đầy đủ sau khi build). Phải build rồi chọn thư mục **`dist`**:

```powershell
npm install
npm run build
```

Sau đó Load unpacked và chọn `<thư mục repo>\dist`. **Không** chọn thư mục gốc của repo, cũng **không** chọn `public` (thiếu mã đã build).

**Cập nhật bản mới:** tải zip mới, giải nén đè lên thư mục cũ (cùng đường dẫn), rồi bấm nút ↻ của extension trong trang quản lý tiện ích. Dữ liệu phiên và API key vẫn được giữ. Nếu giải nén ra chỗ khác thì phải Load unpacked lại, và dữ liệu phiên cũ sẽ không đi theo.

### Lỗi thường gặp khi cài

| Báo lỗi | Nguyên nhân | Cách sửa |
|---|---|---|
| Manifest file is missing or unreadable / Tệp kê khai bị thiếu hoặc không thể đọc được | Chọn sai thư mục: lớp ngoài của zip, thư mục gốc repo, hoặc tải nhầm "Source code" | Chọn thư mục có `manifest.json` ngay bên trong: `swt302-slr-harvester` lớp trong (cách A) hoặc `dist` (cách B) |
| Không thấy nút Load unpacked | Chưa bật Developer mode | Bật Developer mode / Chế độ dành cho nhà phát triển |
| Extension biến mất hoặc báo lỗi sau khi xóa/di chuyển thư mục | Chrome đọc trực tiếp từ thư mục đã chọn | Để thư mục giải nén cố định (vd `Documents\swt302-slr-harvester`), đừng xóa |
| Bấm icon không thấy panel | Trình duyệt quá cũ (side panel cần Chrome/Edge 114 trở lên) | Cập nhật trình duyệt |

## API key (miễn phí, không bắt buộc)

| Nguồn | Có cần key? | Lấy ở đâu |
|---|---|---|
| OpenAlex | Không bắt buộc. Không có key thì dùng chung hạn mức miễn phí theo IP, nên có key thì ổn định hơn | https://openalex.org/settings/api |
| IEEE Xplore | Chỉ cần nếu muốn chạy API; không có thì dùng Export CSV | https://developer.ieee.org |
| Semantic Scholar | Không bắt buộc. Không có key hay bị báo 429; công cụ tự chờ rồi thử lại (tối đa ~5 phút) | https://www.semanticscholar.org/product/api |

Dán key ở tab **1. Thiết lập** (ô mật khẩu). Key chỉ lưu trong trình duyệt của bạn (`chrome.storage.local`). **Không** dán key vào repo, báo cáo, prompt AI hay ảnh chụp màn hình.

## Quy trình chung (ai cũng làm)

1. **Thiết lập:** điền họ tên, chọn nguồn phụ trách, IC-Y (năm tối thiểu, mặc định 2018). Search string mặc định là String A của thẻ RQ.
2. **Thu thập:** chạy theo hướng dẫn riêng của nguồn bạn (bên dưới).
   - Nguồn báo **> 500** kết quả: thêm `AND "OWASP Benchmark"` (bấm **dùng chuỗi này** trong cảnh báo).
   - Nguồn báo **< 20** kết quả: bỏ khối O. Công cụ hiện chuỗi gợi ý, bấm **dùng chuỗi này** rồi chạy lại.
3. **Làm sạch:**
   - Xem số trước/sau bỏ trùng và số ô trống.
   - Abstract trống quá nửa thì bấm **Bổ sung abstract theo DOI**.
   - Bấm **Nạp 19 DOI bài nền của thẻ SP27-W3-01** rồi **Thêm vào bảng** (bài thứ 20 chỉ có link Semantic Scholar, thêm tay nếu tìm được DOI). Các bài này là record ứng viên, vẫn phải screening.
4. **Kiểm chứng (3 phép kiểm của cô):**
   - Số "Lấy về" khớp số "Nguồn báo" và khớp số trang web hiển thị.
   - Bấm **Chọn ngẫu nhiên 5 bản ghi**, mở từng bài đối chiếu tiêu đề/năm/DOI.
   - Tick **Chỉ đếm, không thêm dòng** rồi chạy lại: phải ra cùng số.
5. **Snowball** (sau screening vòng 2):
   - Nhập DOI seed, bấm Lùi, lướt tiêu đề, tick bài liên quan, bấm Thêm. Làm tương tự với Tiến.
   - Bài trước IC-Y và bài đã có trong bảng bị loại tự động.
6. **Xuất:**
   - Tải `01_all_records.csv` và chép vào `<ten>/SLR/`.
   - Tải khung `02_after_screening_v1.csv` để điền vòng 1 (INCLUDE / EXCLUDE / Unsure + mã IC/EC). Không sửa 13 cột cũ.
   - Bấm **Chép đoạn search-log** rồi dán vào `<ten>/SLR/search-log.md`.
   - Commit theo quy ước của nhóm.

### Trước khi nộp 01 (đối chiếu trang của cô)

- [ ] Đủ 13 cột chuẩn, đúng thứ tự, UTF-8 (công cụ làm sẵn).
- [ ] Chuỗi đã gửi **là String A của thẻ RQ** (cột Số khối ghi `3 khối (P·I·O)`), hoặc biến thể cho phép: `2 khối (bỏ khối O)` khi < 20 kết quả, `4 khối (thêm: OWASP Benchmark)` khi > 500 kết quả. Dòng ghi **KHÔNG khớp thẻ RQ** (màu cam trong bảng lượt) thì chạy lại bằng chuỗi của thẻ.
- [ ] Ô **Lý do chỉnh** dưới mỗi lượt đã điền cho mọi lượt có chỉnh chuỗi.
- [ ] Cột **Trường tìm + bộ lọc** có lọc năm ≥ IC-Y. Với file nhập từ web (IEEE, ACM), điền ô "Trường tìm + bộ lọc đã dùng trên web" **trước** khi chọn file.
- [ ] Số trước/sau bỏ trùng và số bản ghi không có DOI đã có trong log.
- [ ] Lượt chạy thử / lượt sai đã xóa bằng nút ×.

## Hướng dẫn theo người

| Người | Nguồn | Cách lấy |
|---|---|---|
| **Yến Nhi** | IEEE Xplore | 1. Trên ieeexplore.ieee.org vào **Advanced Search → Command Search**, dán **nguyên** chuỗi trong ô "Chuỗi gửi tới IEEE Xplore" (đủ 3 khối, không bỏ khối P) và lọc năm ≥ IC-Y.<br>2. Ghi lại số kết quả trang web báo, rồi **Export → CSV** (tối đa 2.000 dòng/lần).<br>3. Trong extension, nhập số kết quả vào ô "Số kết quả trang web hiển thị", ghi bộ lọc vào ô "Trường tìm + bộ lọc", rồi chọn file CSV.<br>Có IEEE API key thì bấm **Chạy API IEEE Xplore** để đối chiếu. |
| **Phương** | ACM DL | 1. Trên dl.acm.org vào **Advanced Search**, dán chuỗi (Search within: Abstract/Title) và lọc năm.<br>2. Ở mỗi trang kết quả, tick chọn tất cả → **Export Citations → BibTeX → Download**.<br>3. Trong extension, chọn tất cả file `.bib` một lần.<br>Cách nhanh hơn: ở mỗi trang kết quả bấm **Đọc trang đang xem**. File BibTeX đầy đủ abstract hơn. |
| **Tùng** | OpenAlex | 1. Dán OpenAlex key, rồi bấm **Chạy API OpenAlex**. Mặc định tìm trong tiêu đề + abstract.<br>2. Đối chiếu bằng cách dán cùng chuỗi lên openalex.org. |
| **Khoa** | Semantic Scholar | 1. Bấm **Chạy API Semantic Scholar** với chuỗi đã chuyển cú pháp (`+` là AND, `\|` là OR).<br>2. Bấm **+ Thêm chuỗi rút gọn** để chạy thêm 4–5 lượt, mỗi khối một từ khóa.<br>3. Mỗi lượt được ghi riêng. Bị 429 thì cứ để công cụ tự chờ.<br>S2 là nguồn bổ sung của nhóm (ô riêng cạnh n1–n4 trong PRISMA nhóm). |
| **Phúc** | Google Scholar | 1. Tab Thu thập hiện 2 nhóm chuỗi rút gọn (mỗi khối một từ khóa, không ngoặc): **Đủ các khối** và **Bỏ khối O**. Bấm **mở** để tìm trên Scholar.<br>2. Ở mỗi trang kết quả, bấm **Đọc trang đang xem**, rồi tự chuyển sang trang sau và bấm tiếp.<br>3. Chuỗi nào Scholar báo **0 kết quả** thì vẫn bấm đọc: công cụ ghi lượt đó vào log với số kết quả 0 (không phải lỗi). Nhóm Đủ các khối thường ra 0 hoặc rất ít, theo hướng dẫn (< 20) chuyển sang nhóm Bỏ khối O. Chạy cả hai nhóm, công cụ tự bỏ trùng; ghi lý do chạy thêm nhóm Bỏ khối O.<br>4. Hoặc lưu bài vào My library → Export BibTeX rồi nhập file.<br>5. Bản ghi Scholar thường thiếu DOI: vào tab Làm sạch bấm **Tìm DOI theo tiêu đề** (chỉ nhận khi tiêu đề khớp hoàn toàn).<br>Scholar là ô **n4** trong PRISMA nhóm. |
| (tùy chọn) | arXiv | Bấm **Chạy API arXiv**. Công cụ tự nghỉ 3 giây giữa các trang. Venue ghi `arXiv preprint`, DOI dạng `10.48550/arxiv.<id>`. |

Gặp captcha trên Google Scholar: tự xác minh trên trang, đợi một lúc rồi đọc tiếp. **Không** dùng công cụ nào để vượt captcha.

## Tab Gộp nhóm (bước 11)

PL nạp các file `01_all_records.csv` hoặc `03_final_included.csv` của mọi người. Công cụ bỏ trùng giữa các nguồn và ghi mọi nguồn đã tìm thấy bài đó vào cột `database` (vd `IEEE Xplore; ACM DL`). Sau đó tải `team-merged.csv` và chép số liệu cho `prisma-team.md`.

## Lưu ý về số liệu

- **Bỏ trùng (Bước 4):** cùng DOI là trùng. Không thì cùng tiêu đề chuẩn hóa (chữ thường, bỏ dấu câu) + họ tác giả đầu + năm là trùng; nếu một bên thiếu tác giả thì so tiêu đề + năm. Giữ bản đầy đủ hơn (bản đã đăng hơn preprint) và điền ô trống từ bản bị bỏ. Preprint và bản đã đăng khác năm không tự gộp: người lọc đánh EC-D ở vòng 1.
- **`record_id`:** đánh R001… cho mọi bản ghi theo thứ tự gộp, trước bỏ trùng. 01 giữ id của bản được giữ, nên có thể nhảy số.
- **Scholar ra 0 kết quả:** chuỗi rút gọn nhóm Đủ các khối (vd `"OWASP Benchmark" "FindSecBugs" "recall"`) có thể ra 0 hoặc rất ít. Đó là kết quả thật, không phải lỗi; vẫn bấm Đọc trang đang xem để lượt 0 có trong log.
- **`query`:** ghi chuỗi đã gửi tới nguồn đó. Với Scholar/ACM "Đọc trang đang xem" là chuỗi trên URL trang kết quả; với bài snowball là `references of <doi>` / `citations of <doi>`.
- **File cũ làm tay (.xlsx của công cụ khác):** nhập được, nhưng nếu chuỗi trong file không phải String A thì log ghi "KHÔNG khớp thẻ RQ" và số liệu PRISMA không dựa vào được. Nên chạy lại bằng String A; nếu vẫn giữ file cũ thì ghi lý do ở ô dưới lượt.
- **Lỗi:** mọi lỗi hiện rõ và được ghi vào log (cột cuối). Công cụ không bỏ qua lỗi im lặng. Timeout là 20 giây, lỗi 429/5xx được thử lại có giới hạn.

## Phát triển

```powershell
npm install
npm test          # 55 test: chuẩn hóa, CSV có BOM, BibTeX, CSV/xlsx, bỏ trùng, record_id, số khối, search-log, xóa lượt, đọc trang mẫu
npm run build     # ra dist/ (Load unpacked thư mục này khi phát triển)
npm run package   # build + nén release/swt302-slr-harvester-v<version>.zip
npm run smoke     # gọi thật OpenAlex/arXiv/Semantic Scholar với search string của RQ
```

Mã nguồn: `src/core` (cột chuẩn, chuẩn hóa, CSV, BibTeX, bỏ trùng, query, search-log), `src/sources` (API), `src/readers` (đọc trang đang xem), `src/sidepanel` (giao diện React).

Nhóm N1 · SWT302 FA26-BL3W. Giấy phép MIT.
