// Scripted conversations for practice without an API key: the partner's lines in order, each with
// a Vietnamese gloss and one model answer the learner can reveal. Keyed by scene id, then language.
const line = (t, vi, hint, hintVi) => ({ t, vi, hint, hintVi });

export const SCRIPTS = {
  meeting: {
    ja: [
      line('はじめまして。本日はよろしくお願いいたします。まず、簡単に自己紹介をお願いできますか。', 'Rất vui được gặp anh/chị. Trước hết, anh/chị giới thiệu ngắn về bản thân được không?', 'はじめまして。FPTのエンジニアです。よろしくお願いいたします。', 'Rất vui được gặp. Tôi là kỹ sư của FPT. Mong được giúp đỡ.'),
      line('ありがとうございます。これまでどのようなプロジェクトを担当されましたか。', 'Cảm ơn. Trước giờ anh/chị đã phụ trách những dự án như thế nào?', '主にデータ基盤の開発を担当してきました。', 'Tôi chủ yếu phụ trách phát triển nền tảng dữ liệu.'),
      line('日本での勤務は何年目ですか。', 'Anh/chị làm việc ở Nhật năm thứ mấy rồi?', '今年で三年目です。', 'Năm nay là năm thứ ba.'),
      line('このプロジェクトで特に貢献できると思う点は何ですか。', 'Anh/chị nghĩ mình đóng góp được gì nhất cho dự án này?', '設計から運用まで一貫して対応できる点です。', 'Tôi có thể đảm nhận xuyên suốt từ thiết kế đến vận hành.'),
      line('分かりました。何かご質問はありますか。', 'Tôi hiểu rồi. Anh/chị có câu hỏi nào không?', 'チームの体制について教えていただけますか。', 'Anh/chị cho tôi biết về cơ cấu của nhóm được không?'),
    ],
    zh: [
      line('您好，很高兴认识您。请先简单介绍一下自己。', 'Xin chào, rất vui được gặp anh/chị. Xin giới thiệu ngắn về bản thân.', '您好，我是FPT的工程师。请多关照。', 'Xin chào, tôi là kỹ sư của FPT. Mong được giúp đỡ.'),
      line('您以前负责过什么项目？', 'Trước đây anh/chị đã phụ trách dự án nào?', '我主要负责数据平台的开发。', 'Tôi chủ yếu phụ trách phát triển nền tảng dữ liệu.'),
      line('您在日本工作几年了？', 'Anh/chị làm việc ở Nhật mấy năm rồi?', '今年是第三年。', 'Năm nay là năm thứ ba.'),
      line('您觉得自己能为这个项目做什么？', 'Anh/chị nghĩ mình làm được gì cho dự án này?', '我可以负责从设计到运维的工作。', 'Tôi có thể đảm nhận từ thiết kế đến vận hành.'),
      line('好的。您有什么问题吗？', 'Được rồi. Anh/chị có câu hỏi nào không?', '请问团队有多少人？', 'Xin hỏi nhóm có bao nhiêu người?'),
    ],
    en: [
      line('Nice to meet you. Could you start by briefly introducing yourself?', 'Rất vui được gặp. Anh/chị giới thiệu ngắn về bản thân trước nhé?', "Nice to meet you. I'm a data engineer at FPT.", 'Rất vui được gặp. Tôi là kỹ sư dữ liệu ở FPT.'),
      line('What kind of projects have you worked on so far?', 'Trước giờ anh/chị đã làm những dự án nào?', "I've mainly worked on data platforms.", 'Tôi chủ yếu làm nền tảng dữ liệu.'),
      line('How long have you been working in Japan?', 'Anh/chị làm việc ở Nhật bao lâu rồi?', 'This is my third year.', 'Đây là năm thứ ba của tôi.'),
      line('What do you think you can contribute to this project?', 'Anh/chị nghĩ mình đóng góp được gì cho dự án này?', 'I can cover everything from design to operations.', 'Tôi lo được mọi việc từ thiết kế đến vận hành.'),
      line('I see. Do you have any questions for us?', 'Tôi hiểu. Anh/chị có câu hỏi nào cho chúng tôi không?', 'Could you tell me about the team structure?', 'Anh/chị cho tôi biết về cơ cấu nhóm được không?'),
    ],
  },
  standup: {
    ja: [
      line('おはようございます。昨日は何をしましたか。', 'Chào buổi sáng. Hôm qua bạn đã làm gì?', '昨日はテストを実施しました。', 'Hôm qua tôi đã chạy kiểm thử.'),
      line('今日の予定を教えてください。', 'Cho tôi biết kế hoạch hôm nay.', '今日はバグの修正をします。', 'Hôm nay tôi sửa lỗi.'),
      line('何か困っていることはありますか。', 'Có gì đang vướng không?', '仕様について確認したい点があります。', 'Tôi có một điểm muốn xác nhận về đặc tả.'),
      line('それはいつまでに終わりそうですか。', 'Việc đó khoảng khi nào xong?', '明日の午前中に終わる予定です。', 'Dự kiến xong trong sáng mai.'),
      line('分かりました。ほかに共有することはありますか。', 'Tôi hiểu. Còn gì cần chia sẻ nữa không?', '特にありません。', 'Không có gì đặc biệt.'),
    ],
    zh: [
      line('早上好。你昨天做了什么？', 'Chào buổi sáng. Hôm qua bạn đã làm gì?', '昨天我做了测试。', 'Hôm qua tôi đã kiểm thử.'),
      line('今天打算做什么？', 'Hôm nay định làm gì?', '今天我要修改一个问题。', 'Hôm nay tôi sẽ sửa một lỗi.'),
      line('有什么困难吗？', 'Có khó khăn gì không?', '我想确认一下需求。', 'Tôi muốn xác nhận lại yêu cầu.'),
      line('这个什么时候能完成？', 'Việc này khi nào xong được?', '明天上午可以完成。', 'Sáng mai có thể xong.'),
      line('好的。还有别的事情要说吗？', 'Được. Còn việc gì khác cần nói không?', '没有了。', 'Hết rồi.'),
    ],
    en: [
      line('Good morning. What did you work on yesterday?', 'Chào buổi sáng. Hôm qua bạn làm gì?', 'I ran the tests yesterday.', 'Hôm qua tôi chạy kiểm thử.'),
      line("What's your plan for today?", 'Kế hoạch hôm nay của bạn là gì?', "Today I'll fix a bug.", 'Hôm nay tôi sẽ sửa một lỗi.'),
      line('Is anything blocking you?', 'Có gì đang chặn bạn không?', 'I need to confirm one point in the spec.', 'Tôi cần xác nhận một điểm trong đặc tả.'),
      line('When do you think that will be done?', 'Bạn nghĩ khi nào xong?', 'It should be done by tomorrow morning.', 'Chắc sáng mai sẽ xong.'),
      line('Okay. Anything else to share?', 'Được. Còn gì cần chia sẻ không?', 'Nothing else from me.', 'Tôi không còn gì.'),
    ],
  },
  restaurant: {
    ja: [
      line('いらっしゃいませ。何名様ですか。', 'Xin mời vào. Quý khách đi mấy người?', '二人です。', 'Hai người.'),
      line('お飲み物は何になさいますか。', 'Quý khách dùng đồ uống gì?', 'ウーロン茶を一つお願いします。', 'Cho tôi một trà ô long.'),
      line('ご注文はお決まりですか。', 'Quý khách đã chọn món chưa?', 'ラーメンを二つお願いします。', 'Cho tôi hai bát ramen.'),
      line('ほかにご注文はございますか。', 'Quý khách còn gọi gì nữa không?', '以上でお願いします。', 'Thế thôi ạ.'),
      line('お会計はご一緒でよろしいですか。', 'Tính tiền chung được chứ ạ?', 'はい、一緒でお願いします。', 'Vâng, tính chung giúp tôi.'),
    ],
    zh: [
      line('欢迎光临。请问几位？', 'Hoan nghênh quý khách. Xin hỏi mấy người?', '两位。', 'Hai người.'),
      line('您想喝点什么？', 'Quý khách muốn uống gì?', '我要一杯乌龙茶。', 'Tôi lấy một ly trà ô long.'),
      line('可以点菜了吗？', 'Gọi món được chưa ạ?', '我要两碗牛肉面。', 'Tôi lấy hai bát mì bò.'),
      line('还要别的吗？', 'Còn gọi gì nữa không?', '不要了，谢谢。', 'Không, cảm ơn.'),
      line('一起结账吗？', 'Tính tiền chung chứ?', '对，一起结。', 'Đúng, tính chung.'),
    ],
    en: [
      line('Welcome. How many in your party?', 'Xin chào. Mình đi mấy người?', 'Two, please.', 'Hai người.'),
      line('What would you like to drink?', 'Quý khách uống gì?', "I'll have an iced tea, please.", 'Cho tôi một trà đá.'),
      line('Are you ready to order?', 'Quý khách gọi món được chưa?', "I'd like the chicken sandwich.", 'Tôi lấy bánh mì kẹp gà.'),
      line('Would you like anything else?', 'Quý khách dùng gì nữa không?', "No, that's all, thank you.", 'Không, vậy là đủ, cảm ơn.'),
      line('Will that be one check?', 'Tính chung một hoá đơn chứ?', 'Yes, one check, please.', 'Vâng, một hoá đơn.'),
    ],
  },
};
