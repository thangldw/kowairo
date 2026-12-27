# Kowairo đợt 1: đo giọng, hồ sơ giọng, giao diện mới

Trạng thái: chủ dự án đã duyệt ngày 27/12/2026, cùng bản mẫu ở `docs/superpowers/mockups/dot-1/`. Mục ghi **(đề xuất)** là lựa chọn của người viết, chưa phải điều chủ dự án đã nói.

## Vì sao

Mục tiêu của chủ dự án: giúp một người nói hay lên rõ rệt, hướng tới như người bản xứ. App phải tự đo
trình độ người dùng khi họ bắt đầu dùng. Hiện bài kiểm tra nằm khuất ở trang chính, chủ yếu đo từ rời, và
kết quả ít ảnh hưởng đến thứ người học thấy tiếp theo.

Ba đợt, mỗi đợt có thiết kế riêng: (1) tài liệu này; (2) vòng luyện câu, sâu cho tiếng Anh trước;
(3) đo lại sau 30 và 90 ngày, thêm giọng bản xứ.

## Mục tiêu đợt 1

- Người mới đi từ lần mở đầu tiên đến hồ sơ giọng trong khoảng 4 phút, không cần tài khoản hay tải model.
- Hồ sơ nói rõ **một** điều cần sửa trước, và nút tiếp theo dẫn thẳng tới bài luyện điều đó.
- Bản thu lần đầu được giữ làm mốc để đợt 3 so sánh.
- Trang chính, màn luyện, màn chào có diện mạo mới; tiêu đề tiếng Việt hiển thị đúng dấu, cùng một font.

**Không làm trong đợt này:** vòng luyện câu mới, màn so sánh trước/sau, thêm giọng bản xứ, app iPhone, tính
năng AI mới, viết lại bộ chấm.

**Coi là thất bại nếu:** app đưa ra kết luận mà nó không đo được; người mới bị kẹt vì phải tải model;
tiến độ cũ bị mất; bản thu rời khỏi máy.

## Các cách đã cân nhắc

- **A. Thêm bài đo vào app hiện tại.** Nhanh, ít rủi ro, nhưng đo xong vẫn quay về danh sách bài dài.
- **B. Dựng lại luồng chính quanh kết quả đo.** Tốn công hơn, nhưng kết quả đo quyết định việc luyện.
  **Chủ dự án đã chọn B.**
- Đã loại: viết lại từ đầu, và chấm trên máy chủ (bỏ phí bộ chấm sẵn có, phá cam kết riêng tư).

## 1. Luồng lần đầu

Chọn tiếng → thử micro (nói một câu bất kỳ, dùng `checkQuality`) → bài đo → hồ sơ → bài đầu tiên.

Bài đo dùng bộ mục **cố định, có phiên bản** (`probe v1`) cho từng tiếng, để lần đo sau so được với lần
trước. Bài "Kiểm tra nhanh" cũ được thay bằng bài này.

| Phần | Nội dung | Cách chấm |
| --- | --- | --- |
| Nghe | 4 lượt chọn mẫu cao độ, bằng giai điệu app tự phát | đúng/sai; không dùng giọng máy |
| Từ | 8 từ, trải đều các kiểu cao độ, thanh điệu hoặc trọng âm | bộ chấm hiện có |
| Câu | nói theo 2 câu bản xứ | `compareShadow`: hình dáng, độ lên xuống, tốc độ, chỗ ngắt |
| Nói tự do | 30 giây trả lời "Hãy tự giới thiệu", có thể bỏ qua | `voiceReport` |

- Câu dùng trong bài đo (đề xuất, chọn câu ngắn và ít tên riêng): `en/01`, `en/04` (thay `en/03`, vì câu đó nói về thi thể), `ja/01`, `ja/04`, `zh/03`,
  `zh/04`. Kho câu là tin tức nên khó với người mới: cho nghe lại không giới hạn, và có nút bỏ qua.
- Nút "Tôi mới bắt đầu" có ở mọi bước: dừng đo, lưu phần đã đo, vào Nhập môn.
- Bản thu không đạt chất lượng thì mời thu lại, không tính là sai. Hỏng hai lần thì bỏ qua mục đó.
- Người từ chối micro vẫn làm được phần Nghe và được vào app.
- Thoát giữa chừng: lần sau được mời làm tiếp trong ngày; qua ngày khác thì làm lại từ đầu.

## 2. Hồ sơ giọng

```
GIỌNG CỦA BẠN · 27/12          [▶ nghe lại]
 Cao độ từ       ●●○  đang lên
 Ngữ điệu câu    ●○○  cần tập   ← sửa trước
 Nhịp và ngắt    ●●○  đang lên
 Tai nghe        ●●●  tốt
 Từng âm         chưa đo · Bật (tải 197 MB)
 [ Bắt đầu: tập ngữ điệu câu ]
```

- Ba mức: cần tập, đang lên, tốt. Không hiện phần trăm hay "giống người bản xứ X%", vì vài lượt thu không đủ
  chính xác đến vậy. Bấm vào một dòng thì thấy số đo thật và một câu giải thích.
- **Cao độ từ, Tai nghe, Từng âm:** mức theo tỉ lệ đúng, dưới 50%, 50 đến 79%, từ 80%. "Không chắc" không tính vào mẫu số.
- **Ngữ điệu câu:** theo độ lên xuống (nửa cung) so với người bản xứ đọc cùng câu, xem `RANGE` trong
  `src/scoring/intonation.js`. Chỉ giọng phẳng mới bị "cần tập"; không theo sát mẫu chỉ là lời khuyên. Không dùng
  điểm hình dáng của shadowing vì điểm đó chấm giọng phẳng cao hơn người bản xứ.
- **Nhịp và ngắt:** tốt khi chậm hơn mẫu không quá 30%, cần tập khi chậm hơn 60%. Số chỗ ngắt thừa cho phép: Anh
  và Trung 1 (cần tập từ 3), Nhật 2 (cần tập từ 5).
- **Từng âm** chỉ được đo khi model đã có trên máy. Model tải nền sau khi người dùng bấm Bật; tải xong thì chấm bản
  thu 8 từ đã lưu, không bắt đọc lại. Bản không kèm model tiếng Trung thì ghi rõ "chưa đo được".
- Phần nói tự do hiện riêng thành nhận xét (tốc độ, ngắt, âm lượng), không cộng vào mức.
- Trục có dưới 2 kết quả hợp lệ thì ghi "chưa đo", không đoán.
- **Chọn điều sửa trước:** trục có mức thấp nhất. Nếu bằng nhau thì theo thứ tự (đề xuất): ngữ điệu câu, nhịp,
  cao độ từ, từng âm, tai nghe.

Các mốc trên là khởi điểm hợp lý, **chưa được người bản xứ kiểm chứng**; màn hồ sơ nói rõ đây là ước lượng ban đầu.

## 3. Khung app mới

Ba mục điều hướng: thanh dưới trên điện thoại, cột trái trên màn rộng.

- **Hôm nay:** một thẻ lớn "Bài hôm nay", nêu lý do chọn ("vì ngữ điệu câu đang yếu nhất"); chuỗi ngày và vòng
  tiến độ; "Sửa lỗi nhanh" khi có. Kowa giữ lại, nhỏ hơn.
- **Giọng của bạn:** hồ sơ ở mục 2, biểu đồ tuần, âm hay sai, huy hiệu, mục tiêu.
- **Thư viện:** toàn bộ giáo trình bốn cấp, shadowing, nghe chép, truyện, hội thoại, câu của tôi, số đếm...

Không bỏ tính năng nào; mọi đường dẫn cũ vẫn chạy. Cài đặt là biểu tượng ở góc trên.

"Bài hôm nay" theo điều cần sửa trước, đợt này dùng các màn sẵn có:

| Sửa trước | Bài |
| --- | --- |
| Cao độ từ | buổi hôm nay, ưu tiên kiểu yếu nhất |
| Từng âm | bài luyện âm yếu nhất |
| Ngữ điệu câu, Nhịp | một câu shadowing, rồi buổi hôm nay |
| Tai nghe | luyện tai trên các mục của buổi hôm nay |

Người dùng cũ giữ nguyên tiến độ và thấy một thẻ mời đo giọng, có thể đóng.

## 4. Giao diện

- Giữ xanh `#3f57d1`, nền kem và Kowa, vì đây là nhận diện dùng chung với thangldw.github.io.
- Chữ tiếng Việt, gồm cả tiêu đề, dùng Be Vietnam Pro (giấy phép OFL), đặt trong `vendor/` để chạy khi không có
  mạng (đề xuất). Font Mincho/Songti chỉ dùng cho chữ của tiếng đang học.
- **Màn luyện:** từ và đường cao độ chiếm phần lớn màn hình; đường giọng của bạn vẽ theo lúc đang nói. Sau khi
  thu chỉ hiện một lỗi quan trọng nhất và nút làm lại; chi tiết nằm sau "Xem thêm".
- **Màn chào:** một câu nói app làm gì, ba lựa chọn ngôn ngữ, và cam kết bản thu không rời máy.
- Giữ các chuẩn hiện có: tương phản WCAG AA, vùng chạm từ 44px, giảm chuyển động, sáng/tối, ba cỡ chữ.
- **Việc đầu tiên khi làm là bản mẫu bấm được của ba màn: hồ sơ giọng, Hôm nay, luyện tập.** Chủ dự án duyệt
  diện mạo xong mới áp vào app.

### Chữ trên giai điệu (bổ sung sau bản mẫu)

- Mỗi câu mẫu vẽ chữ ngay trên đường cao độ: đứng cao là lên giọng, to là nói mạnh. Câu dài xuống nhiều dòng.
- Thời điểm bắt đầu và kết thúc của từng chữ được căn sẵn một lần bằng model nhận âm (`tools/melody-align.py`,
  `tools/melody-build.mjs`) và lưu trong `src/data/melody.js`; máy người dùng không phải tính.
- Câu nào căn không đủ tin cậy thì không có trong dữ liệu, và không được chọn làm câu tập.
- Màn luyện câu (`#/sentence/<n>`) dùng câu ngoài bộ câu đo, để lần đo sau không bị quen bài.

## 5. Kỹ thuật

- Giữ JavaScript thuần, không bước build, không thêm thư viện npm.
- `src/data/probe.js`: bộ mục đo có phiên bản. `src/scoring/profile.js`: hàm thuần đổi kết quả thành mức và điều
  sửa trước. `src/ui/measure-screen.js`, `voice-screen.js`, `today-screen.js`, `library-screen.js`, `nav.js`.
- `renderHome` và các thẻ của nó chuyển khỏi `src/app.js` (1.833 dòng) vào các file trên. Phần khác để nguyên.
- `store.js` thêm `voice[lang]`: danh sách `{ probe, day, results, levels, first }`. Dữ liệu cũ không đổi, nên
  sao lưu, đồng bộ và hồ sơ gia đình tiếp tục chạy.
- `takes.js` thêm lưu bản thu bài đo theo người, tiếng, ngày và mục. Bản thu không nằm trong file sao lưu; màn
  hồ sơ nói rõ điều này. Xoá hồ sơ người dùng thì xoá luôn bản thu của họ.
- Đường cao độ trực tiếp cần recorder gửi mẫu âm trong lúc thu. Nếu máy yếu không kịp, quay về vẽ sau khi thu.

## 6. Kiểm tra

- Unit test cho `profile.js` (mốc, thiếu dữ liệu, bằng điểm), bộ mục đo (mã tồn tại, có file âm thanh), và
  dữ liệu cũ nâng lên bản mới. 82 test hiện có vẫn qua.
- `tools/e2e.py` thêm luồng: mở lần đầu → đo → hồ sơ → bài đầu; từ chối micro; không có model; người dùng cũ.
- Chụp ba màn chính ở 390px và 1440px, sáng và tối.
- Chủ dự án tự làm bài đo bằng giọng thật và đánh giá "điều sửa trước" có đúng không. Test tự động không thay
  được bước này.

## Để người làm quyết định

Tên hàm, hiệu ứng, câu chữ nhỏ, 8 từ cụ thể trong bài đo (miễn là phủ các kiểu và có cả từ dễ lẫn khó).

## Khác với bản duyệt (cập nhật khi dựng xong đợt 1)

- Tám từ chỉ đọc khi đã bật "Chấm từng âm". Không có model, chấm từ chỉ đúng khoảng một nửa trên giọng bản xứ, nên hai
  mặt Từ và Từng âm ghi "chưa đo". Tải model xong thì đọc tám từ, thay cho việc thu trước rồi chấm sau.
- Khi app không chắc người dùng nói đúng câu mẫu, app xin nói lại một lần rồi nhận.
