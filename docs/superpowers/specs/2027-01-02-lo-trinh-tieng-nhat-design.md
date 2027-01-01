# Lộ trình học tiếng Nhật

Trạng thái: chủ dự án đã xem bản mẫu (`docs/superpowers/mockups/lo-trinh/`) và nói "làm đi" ngày 02/01/2027. Đã dựng.

## Vì sao

Giáo trình bốn cấp nằm trong Thư viện, còn màn chính chỉ chọn bài theo điểm yếu, nên người học không thấy mình
đang ở đâu. Chủ dự án chọn: làm tiếng Nhật trước, không khoá bài.

## Cách chạy

- Màn chính của tiếng Nhật là lộ trình 16 bài. Tiếng Trung và tiếng Anh giữ màn Hôm nay.
- Mỗi bài năm bước: hiểu cách đọc, nghe phân biệt, nói từ, nói câu, kiểm tra. Kiểm tra lấy tối đa 10 mục, đạt từ 80%.
- Một mục được tính là đã qua khi nói đúng, hoặc đã thử hai lần, để bộ chấm sai không giữ người học lại.
- Mỗi ngày: ôn mục đến hạn (tối đa 8), bước kế tiếp của bài, và một điểm yếu (tối đa 3 mục đã từng tập).
- Chỗ bắt đầu lấy từ bài đo (`place` trong `src/path.js`), hoặc từ tiến độ cũ: bài đã nói đúng 80% số mục được
  tính là xong. Chưa bật chấm từng âm thì bài đo không đủ để xếp, app nói rõ và chọn bài đầu cấp Cơ bản.
- Trong lộ trình, khi đã bật chấm từng âm thì app tự chấm cả các mục trước đây phải tự đánh giá; một phần mười số âm
  được phép lệch. Người học sửa được kết quả, trừ trong bài kiểm tra.

## Chưa kiểm chứng

- 73 câu luyện trong `src/data/path-ja.js` do người viết app soạn, chưa có người Nhật đọc lại, và dùng giọng máy.
- Các mốc xếp chỗ bắt đầu và mức cho phép lệch là ước lượng, chưa thử với người học Việt.
