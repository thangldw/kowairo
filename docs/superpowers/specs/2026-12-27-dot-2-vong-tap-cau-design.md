# Kowairo đợt 2: vòng tập câu

Trạng thái: đã dựng ngày 27/12/2026 sau khi chủ dự án nói "làm tiếp đi". Các chi tiết dưới đây do người viết chọn, chủ dự án chưa duyệt từng mục.

## Vòng tập

1. Nghe và nói cả câu.
2. App chọn tối đa ba cụm yếu nhất. Tập từng cụm: nghe, nghe chậm, nói, một góp ý. Lúc nào cũng sang cụm sau được.
3. Nói lại cả câu, rồi nghe lượt đầu và lượt vừa rồi cạnh nhau.
4. Câu quay lại sau 2, 6, 18... ngày nếu nói tốt, sau 1 ngày nếu chưa.

Nói tốt ngay từ đầu thì xong luôn. Câu đến hạn ôn đứng trước câu mới ở màn Hôm nay.

## Chấm

- Theo cụm vì cụm ngắn nhận ra nói sai chữ tốt hơn cả câu. Số đo: `tools/phrase-bench.mjs`.
- Sao shadowing tính bằng độ lên xuống và hướng đi so với mẫu, thay điểm cũ thiên vị giọng đều.
  Kỷ lục cũ được tính lại từ đầu, sao cũ vẫn tính vào huy hiệu.
- Không chấm việc nói lướt chữ phụ: người bản xứ khác nhau ngang với mức lệch của giọng đều nhịp.

## Lỗi của đợt 1 được sửa

Máy dò cao độ đọc khoảng 10% khung âm tiếng Anh và Trung thấp đi một quãng tám (đối chiếu Praat). Đường giai điệu bị rơi
giả, độ lên xuống bị thổi phồng. Đã thay bằng `trackSentencePitch`, vẽ lại 65 câu, tính lại mốc `RANGE`. Bộ câu đo tăng lên
phiên bản 2; kết quả đo trước đó không so được. Phần chấm từ vẫn dùng cách dò cũ vì mốc của nó dựa trên cách đó.
