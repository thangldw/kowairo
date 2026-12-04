// Ready-made sentence packs for a goal (interview, client meeting, phone, presentation). Adding a pack
// puts its sentences into "Câu của tôi", where on-device g2p gives each one a scored target.
const P = (t, vi) => ({ t, vi });
export const PACKS = [
  { id: 'interview', title: 'Phỏng vấn', items: {
    ja: [
      P('本日はお時間をいただき、ありがとうございます。', 'Cảm ơn anh chị đã dành thời gian hôm nay.'),
      P('データエンジニアとして八年間働いてまいりました。', 'Tôi đã làm kỹ sư dữ liệu tám năm.'),
      P('前の会社では、データ基盤の設計と運用を担当しておりました。', 'Ở công ty trước tôi phụ trách thiết kế và vận hành nền tảng dữ liệu.'),
      P('御社の事業に、自分の経験をいかせると考えております。', 'Tôi nghĩ có thể vận dụng kinh nghiệm của mình vào công việc của quý công ty.'),
      P('私の強みは、課題を最後までやり抜くところです。', 'Điểm mạnh của tôi là theo vấn đề đến cùng.'),
      P('一つ質問してもよろしいでしょうか。', 'Tôi xin hỏi một câu được không ạ?'),
    ],
    zh: [
      P('非常感谢您今天抽出时间。', 'Rất cảm ơn anh chị đã dành thời gian hôm nay.'),
      P('我做了八年的数据工程师。', 'Tôi đã làm kỹ sư dữ liệu tám năm.'),
      P('在上一家公司，我负责数据平台的设计和运维。', 'Ở công ty trước tôi phụ trách thiết kế và vận hành nền tảng dữ liệu.'),
      P('我相信我的经验对贵公司会有帮助。', 'Tôi tin kinh nghiệm của mình sẽ có ích cho quý công ty.'),
      P('我的优点是遇到问题会坚持到底。', 'Ưu điểm của tôi là gặp vấn đề thì theo đến cùng.'),
      P('我可以问一个问题吗？', 'Tôi hỏi một câu được không?'),
    ],
    en: [
      P('Thank you for taking the time to meet with me today.', 'Cảm ơn anh chị đã dành thời gian gặp tôi hôm nay.'),
      P('I have worked as a data engineer for eight years.', 'Tôi đã làm kỹ sư dữ liệu tám năm.'),
      P('In my last role, I designed and ran the data platform.', 'Ở vị trí trước tôi thiết kế và vận hành nền tảng dữ liệu.'),
      P('I believe my experience is a good fit for this role.', 'Tôi tin kinh nghiệm của mình hợp với vị trí này.'),
      P('One of my strengths is seeing a problem through to the end.', 'Một điểm mạnh của tôi là theo vấn đề đến cùng.'),
      P('May I ask a question about the team?', 'Tôi hỏi một câu về nhóm được không?'),
    ] } },
  { id: 'client', title: 'Họp với khách', items: {
    ja: [
      P('本日の議題を確認させていただきます。', 'Tôi xin xác nhận nội dung họp hôm nay.'),
      P('現在の状況をご説明いたします。', 'Tôi xin trình bày tình hình hiện tại.'),
      P('その点につきましては、持ち帰って確認いたします。', 'Về điểm đó, tôi xin mang về kiểm tra lại.'),
      P('来週の金曜日までにご回答いたします。', 'Chúng tôi sẽ trả lời trước thứ Sáu tuần sau.'),
      P('認識に相違がないか、確認させてください。', 'Cho tôi xác nhận xem hai bên có hiểu khác nhau không.'),
      P('本日はありがとうございました。引き続きよろしくお願いいたします。', 'Cảm ơn anh chị hôm nay. Mong tiếp tục được hợp tác.'),
    ],
    zh: [
      P('我们先确认一下今天的议题。', 'Trước hết ta xác nhận nội dung họp hôm nay.'),
      P('我来说明一下目前的情况。', 'Tôi xin trình bày tình hình hiện tại.'),
      P('这个问题我回去确认以后再答复您。', 'Vấn đề này tôi về kiểm tra rồi trả lời anh chị.'),
      P('我们会在下周五之前给您答复。', 'Chúng tôi sẽ trả lời trước thứ Sáu tuần sau.'),
      P('我想确认一下我们的理解是否一致。', 'Tôi muốn xác nhận hai bên hiểu giống nhau chưa.'),
      P('今天辛苦了，以后也请多关照。', 'Hôm nay anh chị vất vả rồi, sau này mong được giúp đỡ.'),
    ],
    en: [
      P('Let me go over the agenda for today.', 'Tôi xin điểm qua nội dung họp hôm nay.'),
      P('I would like to walk you through where we are now.', 'Tôi xin trình bày hiện ta đang ở đâu.'),
      P('Let me check on that and get back to you.', 'Để tôi kiểm tra rồi trả lời anh chị.'),
      P('We will send you an answer by next Friday.', 'Chúng tôi sẽ gửi câu trả lời trước thứ Sáu tuần sau.'),
      P('I want to make sure we are on the same page.', 'Tôi muốn chắc là hai bên hiểu giống nhau.'),
      P('Thank you for your time today. We will follow up by email.', 'Cảm ơn anh chị hôm nay. Chúng tôi sẽ gửi email tiếp.'),
    ] } },
  { id: 'phone', title: 'Điện thoại', items: {
    ja: [
      P('お世話になっております。', 'Cảm ơn anh chị vẫn luôn giúp đỡ (câu mở đầu).'),
      P('田中様はいらっしゃいますか。', 'Anh Tanaka có ở đó không ạ?'),
      P('ただいま席を外しております。', 'Hiện anh ấy không có ở chỗ ngồi.'),
      P('折り返しお電話いただけますでしょうか。', 'Anh chị gọi lại giúp tôi được không ạ?'),
      P('恐れ入りますが、もう一度お願いできますか。', 'Xin lỗi, anh chị nói lại một lần nữa được không ạ?'),
      P('それでは、失礼いたします。', 'Vậy tôi xin phép cúp máy.'),
    ],
    zh: [
      P('您好，请问是王经理吗？', 'Xin chào, cho hỏi có phải giám đốc Vương không ạ?'),
      P('请问李先生在吗？', 'Cho hỏi anh Lý có ở đó không?'),
      P('他现在不在座位上。', 'Hiện anh ấy không có ở chỗ ngồi.'),
      P('能请他给我回个电话吗？', 'Nhờ anh ấy gọi lại cho tôi được không?'),
      P('不好意思，能再说一遍吗？', 'Xin lỗi, anh chị nói lại được không?'),
      P('好的，那先这样，再见。', 'Vâng, vậy tạm thế nhé, chào anh chị.'),
    ],
    en: [
      P('Hello, this is Thang calling from the data team.', 'Xin chào, tôi là Thắng gọi từ nhóm dữ liệu.'),
      P('Could I speak to Mister Tanaka, please?', 'Cho tôi nói chuyện với anh Tanaka được không?'),
      P('He is away from his desk right now.', 'Hiện anh ấy không có ở bàn.'),
      P('Could you ask him to call me back?', 'Nhờ anh chị nhắn anh ấy gọi lại cho tôi được không?'),
      P('Sorry, could you say that again?', 'Xin lỗi, anh chị nói lại được không?'),
      P('Thanks for your help. Talk to you soon.', 'Cảm ơn anh chị. Hẹn nói chuyện sau.'),
    ] } },
  { id: 'present', title: 'Thuyết trình', items: {
    ja: [
      P('それでは、発表を始めさせていただきます。', 'Vậy tôi xin bắt đầu phần trình bày.'),
      P('本日は三つの点についてお話しします。', 'Hôm nay tôi sẽ nói về ba điểm.'),
      P('こちらのグラフをご覧ください。', 'Xin mời xem biểu đồ này.'),
      P('結論から申し上げますと、費用を二割削減できます。', 'Nói kết luận trước: có thể giảm hai mươi phần trăm chi phí.'),
      P('次のスライドに進みます。', 'Tôi chuyển sang trang tiếp theo.'),
      P('ご質問がありましたら、お願いいたします。', 'Nếu có câu hỏi, xin mời anh chị.'),
    ],
    zh: [
      P('那我现在开始今天的介绍。', 'Vậy tôi xin bắt đầu phần giới thiệu hôm nay.'),
      P('今天我主要讲三点。', 'Hôm nay tôi chủ yếu nói ba điểm.'),
      P('请大家看这张图。', 'Mời mọi người xem biểu đồ này.'),
      P('先说结论，成本可以降低百分之二十。', 'Nói kết luận trước: chi phí có thể giảm hai mươi phần trăm.'),
      P('我们看下一页。', 'Ta xem trang tiếp theo.'),
      P('大家有什么问题吗？', 'Mọi người có câu hỏi gì không?'),
    ],
    en: [
      P('Let me start by giving you an overview.', 'Tôi xin bắt đầu bằng phần tổng quan.'),
      P('Today I am going to cover three points.', 'Hôm nay tôi sẽ nói ba điểm.'),
      P('Please take a look at this chart.', 'Xin mời xem biểu đồ này.'),
      P('The bottom line is that we can cut costs by twenty percent.', 'Kết luận là ta có thể giảm hai mươi phần trăm chi phí.'),
      P('Let us move on to the next slide.', 'Ta chuyển sang trang tiếp theo.'),
      P('I am happy to take any questions.', 'Tôi sẵn sàng trả lời câu hỏi.'),
    ] } },
];
