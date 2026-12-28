/* 规则页图形化 + 合约验证（只读链上数据，不需要钱包，没有后端，没有密钥）。 */
(function () {
'use strict';
var CFG = window.APP_CONFIG || {};
var NET = (CFG.networks || {})[String(CFG.active || 56)] || {};
var A = NET.a || {};
var EXP = NET.explorer || 'https://bscscan.com';
var ORDER = ["token", "entry", "ledger", "factory", "bonus", "dist", "lock", "lpm", "nodes", "guard", "swap", "pair"];
var TOKKEY = 'token';
var BRAND = 'Spira';
var LANGNAME = { zh: 'Simplified Chinese', tw: 'Traditional Chinese', en: 'English', ms: 'Malay', hi: 'Hindi', vi: 'Vietnamese', th: 'Thai', ja: 'Japanese', ko: 'Korean', id: 'Indonesian' };
var LI = { zh: 0, tw: 1, en: 2, ms: 3, hi: 4, vi: 5, th: 6, ja: 7, ko: 8, id: 9 };
var T = {
  zh: { h: '让 AI 帮你检查合约', intro: '不用相信我们说的话。把下面的问题交给 ChatGPT 或 Claude，让它自己读合约源码，看有没有人能改规则、拿走资金。', copy: '复制检查问题', copied: '已复制，去贴给 AI 吧', gpt: '用 ChatGPT 检查', cla: '用 Claude 检查', note: 'AI 的回答仅供参考，也可能出错。你可以多问几个 AI 对照。', ch: '链上自动检查', cdesc: '下面是页面刚刚直接从链上读到的数据，不是我们写的文字。', run: '重新检查', busy: '检查中…', ok: '通过', fail: '未通过', has: '有合约代码', lock: '初始设置已锁定', fixed: '没有设置函数（部署时已固定）', noown: '没有 owner 管理员', noprox: '不是代理合约，不能换代码', all: '全部 {n} 个合约通过', some: '有 {n} 项没通过，请看下面', err: '读取失败，请稍后再试', lim: '这个检查只看几个关键点，不能代替读源码，所以上面放了「问 AI」。', th: '第三方检查工具', gp: 'GoPlus 安全检测', df: 'De.Fi 合约扫描', src: 'BscScan 源码' },
  tw: { h: '讓 AI 幫你檢查合約', intro: '不用相信我們說的話。把下面的問題交給 ChatGPT 或 Claude，讓它自己讀合約原始碼，看有沒有人能改規則、拿走資金。', copy: '複製檢查問題', copied: '已複製，去貼給 AI 吧', gpt: '用 ChatGPT 檢查', cla: '用 Claude 檢查', note: 'AI 的回答僅供參考，也可能出錯。你可以多問幾個 AI 對照。', ch: '鏈上自動檢查', cdesc: '下面是頁面剛剛直接從鏈上讀到的資料，不是我們寫的文字。', run: '重新檢查', busy: '檢查中…', ok: '通過', fail: '未通過', has: '有合約程式碼', lock: '初始設定已鎖定', fixed: '沒有設定函數（部署時已固定）', noown: '沒有 owner 管理員', noprox: '不是代理合約，不能換程式碼', all: '全部 {n} 個合約通過', some: '有 {n} 項沒通過，請看下面', err: '讀取失敗，請稍後再試', lim: '這個檢查只看幾個關鍵點，不能代替讀原始碼，所以上面放了「問 AI」。', th: '第三方檢查工具', gp: 'GoPlus 安全檢測', df: 'De.Fi 合約掃描', src: 'BscScan 原始碼' },
  en: { h: 'Let an AI check the contracts', intro: 'Do not take our word for it. Give the question below to ChatGPT or Claude and let it read the contract source and see whether anyone can change the rules or take funds.', copy: 'Copy the question', copied: 'Copied. Paste it to an AI', gpt: 'Check with ChatGPT', cla: 'Check with Claude', note: 'AI answers are a guide and can be wrong. Ask more than one AI to compare.', ch: 'Automatic on-chain check', cdesc: 'This is data the page just read directly from the chain, not text we wrote.', run: 'Check again', busy: 'Checking…', ok: 'Pass', fail: 'Fail', has: 'Has contract code', lock: 'Initial setup is locked', fixed: 'No setup function (fixed at deploy)', noown: 'No owner / admin', noprox: 'Not a proxy, code cannot be swapped', all: 'All {n} contracts passed', some: '{n} checks did not pass, see below', err: 'Could not read the chain, try again later', lim: 'This only checks a few key points and does not replace reading the source, so the AI button is above.', th: 'Third-party checkers', gp: 'GoPlus security check', df: 'De.Fi contract scan', src: 'BscScan source code' },
  ms: { h: 'Biar AI semak kontrak', intro: 'Jangan percaya kata-kata kami. Berikan soalan di bawah kepada ChatGPT atau Claude supaya ia membaca kod sumber dan menyemak sama ada sesiapa boleh mengubah peraturan atau mengambil dana.', copy: 'Salin soalan', copied: 'Disalin. Tampal kepada AI', gpt: 'Semak dengan ChatGPT', cla: 'Semak dengan Claude', note: 'Jawapan AI hanya panduan dan boleh silap. Tanya beberapa AI untuk dibandingkan.', ch: 'Semakan automatik atas rantaian', cdesc: 'Ini data yang baru dibaca terus dari rantaian, bukan teks yang kami tulis.', run: 'Semak semula', busy: 'Menyemak…', ok: 'Lulus', fail: 'Gagal', has: 'Ada kod kontrak', lock: 'Tetapan awal dikunci', fixed: 'Tiada fungsi tetapan (tetap semasa deploy)', noown: 'Tiada owner / admin', noprox: 'Bukan proksi, kod tidak boleh ditukar', all: 'Semua {n} kontrak lulus', some: '{n} semakan gagal, lihat di bawah', err: 'Gagal membaca rantaian, cuba lagi nanti', lim: 'Semakan ini hanya meliputi beberapa perkara utama dan tidak menggantikan bacaan kod sumber, jadi butang AI disediakan di atas.', th: 'Alat semakan pihak ketiga', gp: 'Semakan keselamatan GoPlus', df: 'Imbasan kontrak De.Fi', src: 'Kod sumber BscScan' },
  hi: { h: 'AI से कॉन्ट्रैक्ट जाँचवाएँ', intro: 'हमारी बात पर भरोसा न करें। नीचे का सवाल ChatGPT या Claude को दें ताकि वह खुद कॉन्ट्रैक्ट का सोर्स कोड पढ़े और देखे कि कोई नियम बदल सकता है या फंड निकाल सकता है।', copy: 'सवाल कॉपी करें', copied: 'कॉपी हो गया, AI में पेस्ट करें', gpt: 'ChatGPT से जाँचें', cla: 'Claude से जाँचें', note: 'AI का जवाब सिर्फ़ मार्गदर्शन है और गलत हो सकता है। तुलना के लिए एक से ज़्यादा AI से पूछें।', ch: 'ऑन-चेन अपने-आप जाँच', cdesc: 'यह वह डेटा है जो पेज ने अभी सीधे चेन से पढ़ा है, हमारा लिखा टेक्स्ट नहीं।', run: 'फिर से जाँचें', busy: 'जाँच हो रही है…', ok: 'पास', fail: 'फेल', has: 'कॉन्ट्रैक्ट कोड मौजूद', lock: 'शुरुआती सेटअप लॉक है', fixed: 'कोई सेटअप फ़ंक्शन नहीं (डिप्लॉय पर तय)', noown: 'कोई owner / admin नहीं', noprox: 'प्रॉक्सी नहीं, कोड बदला नहीं जा सकता', all: 'सभी {n} कॉन्ट्रैक्ट पास', some: '{n} जाँच पास नहीं हुईं, नीचे देखें', err: 'चेन पढ़ नहीं सके, बाद में कोशिश करें', lim: 'यह जाँच सिर्फ़ कुछ मुख्य बिंदु देखती है और सोर्स पढ़ने का विकल्प नहीं है, इसलिए ऊपर AI बटन दिया है।', th: 'तीसरे पक्ष के चेकर', gp: 'GoPlus सुरक्षा जाँच', df: 'De.Fi कॉन्ट्रैक्ट स्कैन', src: 'BscScan सोर्स कोड' },
  vi: { h: 'Nhờ AI kiểm tra hợp đồng', intro: 'Đừng tin lời chúng tôi. Hãy đưa câu hỏi dưới đây cho ChatGPT hoặc Claude để nó tự đọc mã nguồn và xem có ai đổi được luật hoặc lấy được tiền không.', copy: 'Sao chép câu hỏi', copied: 'Đã sao chép, hãy dán cho AI', gpt: 'Kiểm tra bằng ChatGPT', cla: 'Kiểm tra bằng Claude', note: 'Câu trả lời của AI chỉ để tham khảo và có thể sai. Hãy hỏi nhiều AI để đối chiếu.', ch: 'Kiểm tra tự động trên chuỗi', cdesc: 'Đây là dữ liệu trang vừa đọc trực tiếp từ chuỗi, không phải chữ do chúng tôi viết.', run: 'Kiểm tra lại', busy: 'Đang kiểm tra…', ok: 'Đạt', fail: 'Không đạt', has: 'Có mã hợp đồng', lock: 'Thiết lập ban đầu đã khóa', fixed: 'Không có hàm thiết lập (cố định khi triển khai)', noown: 'Không có owner / admin', noprox: 'Không phải proxy, không thể đổi mã', all: 'Cả {n} hợp đồng đều đạt', some: '{n} mục không đạt, xem bên dưới', err: 'Không đọc được chuỗi, thử lại sau', lim: 'Kiểm tra này chỉ xem vài điểm chính và không thay thế việc đọc mã nguồn, nên nút AI ở phía trên.', th: 'Công cụ kiểm tra bên thứ ba', gp: 'Kiểm tra bảo mật GoPlus', df: 'Quét hợp đồng De.Fi', src: 'Mã nguồn BscScan' },
  th: { h: 'ให้ AI ช่วยตรวจสัญญา', intro: 'อย่าเชื่อคำพูดของเรา ให้นำคำถามด้านล่างไปถาม ChatGPT หรือ Claude เพื่อให้มันอ่านซอร์สโค้ดเองและดูว่ามีใครเปลี่ยนกฎหรือเอาเงินไปได้หรือไม่', copy: 'คัดลอกคำถาม', copied: 'คัดลอกแล้ว นำไปวางให้ AI', gpt: 'ตรวจด้วย ChatGPT', cla: 'ตรวจด้วย Claude', note: 'คำตอบของ AI ใช้เป็นแนวทางเท่านั้นและอาจผิดพลาดได้ ลองถามหลาย AI เพื่อเทียบกัน', ch: 'ตรวจอัตโนมัติบนเชน', cdesc: 'นี่คือข้อมูลที่หน้านี้เพิ่งอ่านจากเชนโดยตรง ไม่ใช่ข้อความที่เราเขียน', run: 'ตรวจอีกครั้ง', busy: 'กำลังตรวจ…', ok: 'ผ่าน', fail: 'ไม่ผ่าน', has: 'มีโค้ดสัญญา', lock: 'การตั้งค่าเริ่มต้นถูกล็อกแล้ว', fixed: 'ไม่มีฟังก์ชันตั้งค่า (กำหนดตอนดีพลอย)', noown: 'ไม่มี owner / แอดมิน', noprox: 'ไม่ใช่พร็อกซี เปลี่ยนโค้ดไม่ได้', all: 'ผ่านครบทั้ง {n} สัญญา', some: 'ไม่ผ่าน {n} รายการ ดูด้านล่าง', err: 'อ่านเชนไม่ได้ ลองใหม่ภายหลัง', lim: 'การตรวจนี้ดูเพียงจุดสำคัญบางจุด ไม่ได้แทนการอ่านซอร์สโค้ด จึงมีปุ่ม AI ด้านบน', th: 'เครื่องมือตรวจจากภายนอก', gp: 'ตรวจความปลอดภัย GoPlus', df: 'สแกนสัญญา De.Fi', src: 'ซอร์สโค้ด BscScan' },
  ja: { h: 'AIにコントラクトを確認してもらう', intro: '私たちの言葉をそのまま信じないでください。下の質問をChatGPTまたはClaudeに渡し、ソースコードを自分で読んで、ルールを変えたり資金を持ち出せる人がいないか確認させてください。', copy: '質問をコピー', copied: 'コピーしました。AIに貼り付けてください', gpt: 'ChatGPTで確認', cla: 'Claudeで確認', note: 'AIの回答は参考であり、誤りの可能性があります。複数のAIで比べてください。', ch: 'オンチェーン自動チェック', cdesc: 'ページがいまチェーンから直接読み取ったデータです。私たちが書いた文章ではありません。', run: '再チェック', busy: 'チェック中…', ok: '合格', fail: '不合格', has: 'コントラクトコードあり', lock: '初期設定はロック済み', fixed: '設定関数なし（デプロイ時に固定）', noown: 'owner / 管理者なし', noprox: 'プロキシではなくコード変更不可', all: '全{n}件のコントラクトが合格', some: '{n}件が不合格です。下をご覧ください', err: 'チェーンを読み取れません。後で再試行してください', lim: 'このチェックは主要な点だけを見るもので、ソースを読む代わりにはなりません。そのため上にAIボタンがあります。', th: '第三者チェックツール', gp: 'GoPlus セキュリティ検査', df: 'De.Fi コントラクトスキャン', src: 'BscScan ソースコード' },
  ko: { h: 'AI에게 계약 점검시키기', intro: '우리 말을 그대로 믿지 마세요. 아래 질문을 ChatGPT나 Claude에게 주어 소스 코드를 직접 읽고 규칙을 바꾸거나 자금을 가져갈 수 있는 사람이 있는지 확인하게 하세요.', copy: '질문 복사', copied: '복사됨. AI에 붙여넣으세요', gpt: 'ChatGPT로 점검', cla: 'Claude로 점검', note: 'AI의 답은 참고용이며 틀릴 수 있습니다. 여러 AI에게 물어 비교하세요.', ch: '온체인 자동 점검', cdesc: '페이지가 방금 체인에서 직접 읽은 데이터이며 우리가 쓴 글이 아닙니다.', run: '다시 점검', busy: '점검 중…', ok: '통과', fail: '실패', has: '계약 코드 있음', lock: '초기 설정 잠김', fixed: '설정 함수 없음(배포 시 고정)', noown: 'owner / 관리자 없음', noprox: '프록시 아님, 코드 교체 불가', all: '{n}개 계약 모두 통과', some: '{n}개 항목이 통과하지 못했습니다. 아래를 보세요', err: '체인을 읽지 못했습니다. 나중에 다시 시도하세요', lim: '이 점검은 핵심 몇 가지만 보며 소스 코드를 읽는 것을 대신하지 않습니다. 그래서 위에 AI 버튼이 있습니다.', th: '제3자 점검 도구', gp: 'GoPlus 보안 검사', df: 'De.Fi 계약 스캔', src: 'BscScan 소스 코드' },
  id: { h: 'Minta AI memeriksa kontrak', intro: 'Jangan percaya begitu saja. Berikan pertanyaan di bawah ke ChatGPT atau Claude agar ia membaca kode sumber dan memeriksa apakah ada yang bisa mengubah aturan atau mengambil dana.', copy: 'Salin pertanyaan', copied: 'Tersalin. Tempel ke AI', gpt: 'Periksa dengan ChatGPT', cla: 'Periksa dengan Claude', note: 'Jawaban AI hanya panduan dan bisa salah. Tanyakan ke beberapa AI sebagai pembanding.', ch: 'Pemeriksaan otomatis on-chain', cdesc: 'Ini data yang baru dibaca langsung dari chain oleh halaman ini, bukan teks tulisan kami.', run: 'Periksa lagi', busy: 'Memeriksa…', ok: 'Lulus', fail: 'Gagal', has: 'Ada kode kontrak', lock: 'Pengaturan awal terkunci', fixed: 'Tidak ada fungsi pengaturan (tetap saat deploy)', noown: 'Tidak ada owner / admin', noprox: 'Bukan proxy, kode tidak bisa diganti', all: 'Semua {n} kontrak lulus', some: '{n} pemeriksaan gagal, lihat di bawah', err: 'Gagal membaca chain, coba lagi nanti', lim: 'Pemeriksaan ini hanya melihat beberapa poin utama dan tidak menggantikan membaca kode sumber, jadi tombol AI ada di atas.', th: 'Alat pemeriksa pihak ketiga', gp: 'Pemeriksaan keamanan GoPlus', df: 'Pemindaian kontrak De.Fi', src: 'Kode sumber BscScan' },
};
var D = {"tit_alloc": ["每 100 U 买入怎么分", "每 100 U 買入怎麼分", "How each 100 U is split", "Cara setiap 100 U dibahagi", "हर 100 U कैसे बँटता है", "100 U mua vào được chia thế nào", "100 U ที่ซื้อแบ่งอย่างไร", "100 U の買い入れの内訳", "100 U 매수는 이렇게 나뉩니다", "Cara setiap 100 U dibagi"], "tit_flow": ["资金怎么流动", "資金怎麼流動", "How the money flows", "Bagaimana wang mengalir", "पैसा कैसे चलता है", "Tiền chảy như thế nào", "เงินไหลอย่างไร", "お金の流れ", "자금은 이렇게 흐릅니다", "Bagaimana uang mengalir"], "tit_quota": ["收入额度", "收入額度", "Income quota", "Kuota pendapatan", "आय सीमा", "Hạn mức thu nhập", "วงเงินรายได้", "収入の上限", "수입 한도", "Batas pendapatan"], "tit_tax": ["税怎么分", "稅怎麼分", "How the tax is split", "Cara cukai dibahagi", "टैक्स कैसे बँटता है", "Thuế được chia thế nào", "ภาษีแบ่งอย่างไร", "税の分け方", "세금은 이렇게 나뉩니다", "Cara pajak dibagi"], "tit_detail": ["详细条款", "詳細條款", "Full terms", "Terma penuh", "पूरी शर्तें", "Điều khoản chi tiết", "เงื่อนไขทั้งหมด", "詳細な規約", "상세 약관", "Ketentuan lengkap"], "tit_verify": ["合约验证", "合約驗證", "Contract verification", "Pengesahan kontrak", "कॉन्ट्रैक्ट सत्यापन", "Xác minh hợp đồng", "ตรวจสอบสัญญา", "コントラクト検証", "계약 검증", "Verifikasi kontrak"], "l_daily": ["每日买币（365 天）", "每日買幣（365 天）", "Daily buy (365 days)", "Beli harian (365 hari)", "रोज़ खरीद (365 दिन)", "Mua hằng ngày (365 ngày)", "ซื้อรายวัน (365 วัน)", "毎日買い付け（365日）", "매일 매수 (365일)", "Beli harian (365 hari)"], "l_lock": ["买币锁 1 年", "買幣鎖 1 年", "Bought & locked 1 year", "Dibeli & dikunci 1 tahun", "खरीदकर 1 साल लॉक", "Mua và khóa 1 năm", "ซื้อแล้วล็อก 1 ปี", "購入して1年ロック", "매수 후 1년 잠금", "Dibeli & dikunci 1 tahun"], "l_direct": ["直推奖励", "直推獎勵", "Direct reward", "Ganjaran terus", "सीधा इनाम", "Thưởng giới thiệu trực tiếp", "รางวัลสายตรง", "直紹介報酬", "직접 추천 보상", "Hadiah langsung"], "l_bonus": ["活跃奖金", "活躍獎金", "Active bonus", "Bonus aktif", "सक्रिय बोनस", "Thưởng hoạt động", "โบนัสแอคทีฟ", "アクティブボーナス", "활동 보너스", "Bonus aktif"], "l_burn": ["买币销毁", "買幣銷毀", "Buy & burn", "Beli & bakar", "खरीदकर बर्न", "Mua và đốt", "ซื้อแล้วเผา", "買って焼却", "매수 후 소각", "Beli & bakar"], "l_mkt": ["营销", "營銷", "Marketing", "Pemasaran", "मार्केटिंग", "Tiếp thị", "การตลาด", "マーケティング", "마케팅", "Pemasaran"], "f_buy": ["买入", "買入", "Buy", "Beli", "खरीद", "Mua", "ซื้อ", "買い入れ", "매수", "Beli"], "f_orders": ["订单每天买币", "訂單每天買幣", "Order buys daily", "Pesanan beli setiap hari", "ऑर्डर रोज़ खरीदता है", "Đơn mua mỗi ngày", "ออเดอร์ซื้อทุกวัน", "注文が毎日買う", "주문이 매일 매수", "Pesanan membeli tiap hari"], "f_sell": ["在 DApp 卖出", "在 DApp 賣出", "Sell in the DApp", "Jual dalam DApp", "DApp में बेचें", "Bán trong DApp", "ขายใน DApp", "DAppで売却", "DApp에서 매도", "Jual di DApp"], "f_wd": ["70% 提现", "70% 提現", "70% withdraw", "70% pengeluaran", "70% निकासी", "70% rút", "ถอน 70%", "70%を引き出し", "70% 출금", "70% tarik"], "f_re": ["30% 复投", "30% 複投", "30% reinvest", "30% pelaburan semula", "30% पुनर्निवेश", "30% tái đầu tư", "ลงทุนซ้ำ 30%", "30%を再投資", "30% 재투자", "30% investasi ulang"], "f_cap": ["达到 200%", "達到 200%", "Reach 200%", "Capai 200%", "200% पूरा", "Đạt 200%", "ถึง 200%", "200%に到達", "200% 도달", "Capai 200%"], "f_new": ["新一轮", "新一輪", "New round", "Pusingan baharu", "नया राउंड", "Vòng mới", "รอบใหม่", "新しいラウンド", "새 라운드", "Putaran baru"], "f_only": ["订单里的币只能在 DApp 卖出，不能转到钱包", "訂單裡的幣只能在 DApp 賣出，不能轉到錢包", "Coins in orders can only be sold in the DApp, not moved to a wallet", "Syiling dalam pesanan hanya boleh dijual dalam DApp, tidak boleh dipindah ke dompet", "ऑर्डर के सिक्के सिर्फ़ DApp में बिकते हैं, वॉलेट में नहीं जाते", "Coin trong đơn chỉ bán được trong DApp, không chuyển ra ví", "เหรียญในออเดอร์ขายได้เฉพาะใน DApp โอนเข้ากระเป๋าไม่ได้", "注文内のコインはDAppでのみ売却でき、ウォレットへ移せません", "주문 안의 코인은 DApp에서만 매도할 수 있고 지갑으로 옮길 수 없습니다", "Koin di pesanan hanya bisa dijual di DApp, tidak bisa dipindah ke dompet"], "q_txt": ["收入上限是总投入的 200%", "收入上限是總投入的 200%", "Income cap is 200% of total invested", "Had pendapatan ialah 200% jumlah dilabur", "आय सीमा कुल निवेश का 200% है", "Hạn mức thu nhập là 200% tổng vốn", "เพดานรายได้คือ 200% ของยอดลงทุน", "収入の上限は総投資額の200%", "수입 한도는 총 투자액의 200%", "Batas pendapatan 200% dari total investasi"], "q_end": ["达到后本轮结束，再次买入开始新一轮", "達到後本輪結束，再次買入開始新一輪", "When reached the round ends; buying again starts a new round", "Bila tercapai pusingan tamat; beli semula mulakan pusingan baharu", "पूरा होने पर राउंड खत्म; फिर खरीदने पर नया राउंड शुरू", "Khi đạt thì vòng kết thúc; mua lại sẽ bắt đầu vòng mới", "เมื่อถึงแล้วรอบจบ ซื้ออีกครั้งเริ่มรอบใหม่", "到達するとラウンド終了。再度買うと新しいラウンドが始まります", "도달하면 라운드가 끝나고, 다시 매수하면 새 라운드가 시작됩니다", "Setelah tercapai putaran berakhir; beli lagi memulai putaran baru"], "t_hold": ["持币分红", "持幣分紅", "Holder dividend", "Dividen pemegang", "होल्डर लाभांश", "Cổ tức người giữ", "ปันผลผู้ถือ", "保有者配当", "보유 배당", "Dividen pemegang"], "t_lp": ["LP 分红", "LP 分紅", "LP dividend", "Dividen LP", "LP लाभांश", "Cổ tức LP", "ปันผล LP", "LP配当", "LP 배당", "Dividen LP"], "t_node": ["节点分红", "節點分紅", "NODE dividend", "Dividen NODE", "NODE लाभांश", "Cổ tức NODE", "ปันผล NODE", "NODE配当", "NODE 배당", "Dividen NODE"], "t_proj": ["项目方", "項目方", "Project", "Projek", "प्रोजेक्ट", "Dự án", "โปรเจกต์", "プロジェクト", "프로젝트", "Proyek"], "t_it": ["IT", "IT", "IT", "IT", "IT", "IT", "IT", "IT", "IT", "IT"], "t_plat": ["平台", "平台", "Platform", "Platform", "प्लेटफ़ॉर्म", "Nền tảng", "แพลตฟอร์ม", "プラットフォーム", "플랫폼", "Platform"], "t_each": ["各 2%", "各 2%", "2% each", "Setiap satu 2%", "हर एक 2%", "Mỗi phần 2%", "ส่วนละ 2%", "それぞれ2%", "각 2%", "Masing-masing 2%"], "t_note10": ["买入、卖出各收 10%，分成 5 份", "買入、賣出各收 10%，分成 5 份", "10% on buy and sell, split in 5 shares", "10% atas beli dan jual, dibahagi 5 bahagian", "खरीद और बिक्री पर 10%, 5 हिस्सों में", "10% khi mua và bán, chia 5 phần", "ซื้อและขายเก็บ 10% แบ่ง 5 ส่วน", "売買それぞれ10%、5つに分配", "매수·매도 각 10%, 5등분", "10% saat beli dan jual, dibagi 5 bagian"], "t_note5": ["买入、卖出各收 5%", "買入、賣出各收 5%", "5% on buy and sell", "5% atas beli dan jual", "खरीद और बिक्री पर 5%", "5% khi mua và bán", "ซื้อและขายเก็บ 5%", "売買それぞれ5%", "매수·매도 각 5%", "5% saat beli dan jual"], "t_share5": ["分给下面这几方", "分給下面這幾方", "Shared among these", "Dikongsi antara pihak ini", "इन में बँटता है", "Chia cho các bên này", "แบ่งให้ฝ่ายเหล่านี้", "次の各者に分配", "아래 대상에게 분배", "Dibagi ke pihak ini"], "v_sub": ["下面的内容都是页面直接从链上读到的，你也可以自己验证。", "下面的內容都是頁面直接從鏈上讀到的，你也可以自己驗證。", "Everything below is read by the page directly from the chain. You can verify it yourself.", "Semua di bawah dibaca terus dari rantaian oleh halaman. Anda boleh sahkan sendiri.", "नीचे सब कुछ पेज सीधे चेन से पढ़ता है। आप खुद भी जाँच सकते हैं।", "Mọi thứ bên dưới do trang đọc trực tiếp từ chuỗi. Bạn có thể tự xác minh.", "ทุกอย่างด้านล่างหน้านี้อ่านจากเชนโดยตรง คุณตรวจสอบเองได้", "以下はすべてページがチェーンから直接読み取った内容です。ご自身でも確認できます。", "아래 내용은 모두 페이지가 체인에서 직접 읽은 것입니다. 직접 확인할 수도 있습니다.", "Semua di bawah dibaca langsung dari chain oleh halaman. Anda bisa memverifikasi sendiri."]};
var CNN = {"token": ["代币", "代幣", "Token", "Token", "टोकन", "Token", "โทเคน", "トークン", "토큰", "Token"], "entry": ["入口合约", "入口合約", "Entry", "Pintu masuk", "एंट्री", "Cổng vào", "ทางเข้า", "エントリー", "입구", "Pintu masuk"], "ledger": ["账本", "帳本", "Ledger", "Lejar", "बही-खाता", "Sổ cái", "บัญชีแยกประเภท", "台帳", "장부", "Buku besar"], "factory": ["订单工厂", "訂單工廠", "Order factory", "Kilang pesanan", "ऑर्डर फैक्ट्री", "Xưởng đơn", "โรงงานออเดอร์", "注文ファクトリー", "주문 공장", "Pabrik pesanan"], "bonus": ["活跃奖金", "活躍獎金", "Active bonus", "Bonus aktif", "सक्रिय बोनस", "Thưởng hoạt động", "โบนัสแอคทีฟ", "アクティブボーナス", "활동 보너스", "Bonus aktif"], "dist": ["分红", "分紅", "Dividends", "Dividen", "लाभांश", "Cổ tức", "เงินปันผล", "配当", "배당", "Dividen"], "lock": ["锁币", "鎖幣", "Coin lock", "Kunci syiling", "कॉइन लॉक", "Khóa coin", "ล็อกเหรียญ", "コインロック", "코인 잠금", "Kunci koin"], "lpm": ["LP 管理", "LP 管理", "LP manager", "Pengurus LP", "LP प्रबंधक", "Quản lý LP", "ตัวจัดการ LP", "LP管理", "LP 관리", "Manajer LP"], "nodes": ["节点", "節點", "NODE", "NODE", "NODE", "NODE", "NODE", "NODE", "NODE", "NODE"], "guard": ["价格防护", "價格防護", "Price guard", "Pengawal harga", "मूल्य सुरक्षा", "Bảo vệ giá", "ตัวป้องกันราคา", "価格ガード", "가격 보호", "Penjaga harga"], "swap": ["兑换", "兌換", "Swap", "Tukar", "स्वैप", "Hoán đổi", "สลับเหรียญ", "スワップ", "스왑", "Tukar"], "pair": ["底池（PancakeSwap）", "底池（PancakeSwap）", "Pool (PancakeSwap)", "Kolam (PancakeSwap)", "पूल (PancakeSwap)", "Pool (PancakeSwap)", "พูล (PancakeSwap)", "プール (PancakeSwap)", "풀 (PancakeSwap)", "Pool (PancakeSwap)"], "market": ["交易市场", "交易市場", "Market", "Pasaran", "बाज़ार", "Chợ", "ตลาด", "マーケット", "마켓", "Pasar"]};

var cur = 'zh';
var st = { rows: null, sum: '', run: 0, started: false, busy: false };
var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
var tx = function (k, v) { var s = (T[cur] || T.en)[k] || T.en[k] || k; if (v) Object.keys(v).forEach(function (x) { s = s.replace('{' + x + '}', v[x]); }); return s; };
var dx = function (k) { var a = D[k]; if (!a) return k; var i = LI[cur] === undefined ? 2 : LI[cur]; return a[i] || a[2] || k; };
var nm = function (k) { var a = CNN[k === TOKKEY ? 'token' : k]; if (!a) return k; var i = LI[cur] === undefined ? 2 : LI[cur]; return a[i] || a[2]; };

function prompt() {
  var lines = ORDER.filter(function (k) { return A[k]; }).map(function (k) { return '- ' + k + ': ' + A[k] + '  ' + EXP + '/address/' + A[k] + '#code'; });
  return 'I want you to independently check a set of smart contracts on BNB Smart Chain (chain id 56). Project: ' + BRAND + '. The team claims there is no admin, no owner, no upgrade, and no way for anyone to change the rules or take users\' funds.\n\nContracts (open each BscScan link and read the verified source code yourself):\n' + lines.join('\n') + '\n\nPlease check carefully and answer each point:\n1. Is the source code of every contract verified on BscScan? If a contract is not verified, say so.\n2. Is there any owner, admin, operator or privileged role that can change rules, pause, blacklist, mint tokens, change fees, or move users\' funds?\n3. Any proxy, delegatecall, selfdestruct or other way to swap the code after deployment?\n4. Setup functions: are they one-time only and locked afterwards (for example a "ready" or "configured" flag)? Can the deployer still do anything after setup?\n5. Can the deployer or anyone take user funds out outside the written rules?\n6. List any real risks you find (for example price risk, income cap, token tax), and clearly separate what you verified from what you could not verify.\n\nRead the actual code. If you cannot open the links, say so instead of guessing. Reply in ' + (LANGNAME[cur] || 'English') + ', in short plain language.';
}

// 只有「链明确回答：没有这个函数（revert / 空返回）」才算没有；网络出错一律抛出，绝不当作通过。
async function checkAll(rpc) {
  var E = window.ethers;
  var P = new E.JsonRpcProvider(rpc, 56, { staticNetwork: true });
  var SLOT_IMPL = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
  var SLOT_ADMIN = '0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103';
  var call = async function (a, sig) {
    try { var r = await P.call({ to: a, data: E.id(sig).slice(0, 10) }); return r && r !== '0x' ? r : null; }
    catch (e) { if (e && e.code === 'CALL_EXCEPTION') return null; throw e; }
  };
  return Promise.all(ORDER.filter(function (k) { return A[k]; }).map(async function (k) {
    var a = A[k];
    var res = await Promise.all([P.getCode(a), call(a, 'ready()'), call(a, 'configured()'), call(a, 'owner()'), P.getStorage(a, SLOT_IMPL), P.getStorage(a, SLOT_ADMIN)]);
    var code = res[0], ready = res[1], conf = res[2], owner = res[3], impl = res[4], adm = res[5];
    var flag = k === TOKKEY ? conf : ready;
    var checks = [['has', !!code && code !== '0x']];
    if (flag) checks.push(['lock', BigInt(flag) === 1n]); else checks.push(['fixed', true]);
    checks.push(['noown', owner === null]);
    checks.push(['noprox', BigInt(impl) === 0n && BigInt(adm) === 0n]);
    return { k: k, checks: checks };
  }));
}

function resHtml() {
  if (!st.rows) return '';
  var okRows = [], badRows = [];
  st.rows.forEach(function (r) { var bad = r.checks.filter(function (c) { return !c[1]; }).length; (bad ? badRows : okRows).push(r); });
  var o = '';
  // 四项检查内容只写一次，下面每个合约一行
  o += '<div class="rx-sub" style="margin:6px 0 4px">' + ['has', 'lock', 'noown', 'noprox'].map(function (k) { return '· ' + esc(tx(k)); }).join('<br>') + '</div>';
  o += '<div class="rx-grid">' + okRows.map(function (r) { return '<span class="rx-ok">✓ ' + esc(nm(r.k)) + '</span>'; }).join('') + '</div>';
  badRows.forEach(function (r) {
    o += '<div class="rx-row"><b style="color:#ff9a8a">✗ ' + esc(nm(r.k)) + '</b><div class="rx-sub">' + r.checks.map(function (c) { return '<span style="color:' + (c[1] ? '#8be3a8' : '#ff9a8a') + '">' + (c[1] ? '✓' : '✗') + '</span> ' + esc(tx(c[0])); }).join('<br>') + '</div></div>';
  });
  return o;
}
function sumHtml() {
  if (st.busy) return esc(tx('busy'));
  if (st.err) return '<span style="color:#ffd27a">' + esc(tx('err')) + '</span>';
  if (!st.rows) return '';
  var fails = 0; st.rows.forEach(function (r) { fails += r.checks.filter(function (c) { return !c[1]; }).length; });
  return fails ? '<span style="color:#ff9a8a">' + esc(tx('some', { n: fails })) + '</span>' : '<span style="color:#8be3a8">✓ ' + esc(tx('all', { n: st.rows.length })) + '</span>';
}
function paint() {
  var a = document.getElementById('rx-res'), b = document.getElementById('rx-sum');
  if (a) a.innerHTML = resHtml(); if (b) b.innerHTML = sumHtml();
}
async function runChecks() {
  var my = ++st.run; st.busy = true; st.err = false; st.rows = null; paint();
  var rpcs = (NET.rpcs && NET.rpcs.length ? NET.rpcs : [NET.rpc]).filter(Boolean);
  var rows = null;
  for (var i = 0; i < rpcs.length; i++) {
    try { rows = await Promise.race([checkAll(rpcs[i]), new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 15000); })]); break; } catch (e) { rows = null; }
  }
  if (my !== st.run) return;
  st.busy = false; st.rows = rows; st.err = !rows; paint();
}

// ---------------------------------------------------------------- 图标
var IC = {
  coin: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.5h4a1.8 1.8 0 010 3.6h-3a1.8 1.8 0 000 3.6h4.5"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  out: '<path d="M4 12h13M12 6l6 6-6 6"/>',
  loop: '<path d="M20 8a8 8 0 10.5 5M20 3v5h-5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  users: '<circle cx="9" cy="9" r="3"/><path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M16 7a3 3 0 010 6M18 15c2 .5 3 2 3 4"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  mega: '<path d="M4 10v4l10 4V6zM14 8h3a3 3 0 010 8h-3M6 14l1 5h3"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  ai: '<rect x="5" y="8" width="14" height="10" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M3 12v2M21 12v2"/>',
  link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
  chain: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
  swirl: '<path d="M12 12m0 0a2 2 0 114 0 4 4 0 11-8 0 6 6 0 0112 0 8 8 0 11-16 0"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M3 9h18M12 9c-3 0-4-4-1.5-4S12 9 12 9zm0 0c3 0 4-4 1.5-4S12 9 12 9z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
};
function svgI(name, size, color, sw) { return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="' + color + '" stroke-width="' + (sw || 1.8) + '" stroke-linecap="round" stroke-linejoin="round">' + IC[name] + '</svg>'; }

// ---------------------------------------------------------------- 合约验证区（三块）；样式由每个项目的 th 决定
function verify(th) {
  var tok = A[TOKKEY] || '';
  var p = prompt(), enc = encodeURIComponent(p);
  var card = function (ico, title, inner) { return '<div class="rx-card" style="' + th.card + '"><div class="rx-ch">' + th.badge(ico) + '<div class="rx-ct" style="' + th.ttl + '">' + esc(title) + '</div></div>' + inner + '</div>'; };
  var b = function (extra) { return 'class="rx-btn" style="' + th.btn + '"' + (extra || ''); };
  var out = '<div class="rx-vh" style="' + th.vh + '">' + th.vhIcon + '<div><div class="rx-vt">' + esc(dx('tit_verify')) + '</div><div class="rx-vs">' + esc(dx('v_sub')) + '</div></div></div>';
  out += card('ai', tx('h'), '<div class="rx-t">' + esc(tx('intro')) + '</div>' +
    '<button type="button" data-rx="copy" ' + b() + '>' + esc(tx('copy')) + '</button>' +
    '<a ' + b(' target="_blank" rel="noopener" href="https://chatgpt.com/?q=' + enc + '"') + '>' + esc(tx('gpt')) + ' ↗</a>' +
    '<a ' + b(' target="_blank" rel="noopener" href="https://claude.ai/new?q=' + enc + '"') + '>' + esc(tx('cla')) + ' ↗</a>' +
    '<div class="rx-n">' + esc(tx('note')) + '</div>');
  out += card('chain', tx('ch'), '<div class="rx-t">' + esc(tx('cdesc')) + '</div><div id="rx-sum" class="rx-sum">' + sumHtml() + '</div><div id="rx-res">' + resHtml() + '</div>' +
    '<button type="button" data-rx="run" ' + b() + '>' + esc(tx('run')) + '</button><div class="rx-n">' + esc(tx('lim')) + '</div>');
  out += card('link', tx('th'),
    '<a ' + b(' target="_blank" rel="noopener" href="https://gopluslabs.io/token-security/56/' + tok + '"') + '>' + esc(tx('gp')) + ' ↗</a>' +
    '<a ' + b(' target="_blank" rel="noopener" href="https://de.fi/scanner/contract/' + tok + '"') + '>' + esc(tx('df')) + ' ↗</a>' +
    '<a ' + b(' target="_blank" rel="noopener" href="' + EXP + '/address/' + tok + '#code"') + '>' + esc(tx('src')) + ' ↗</a>');
  return '<div class="rx-v">' + out + '</div>';
}

// ---------------------------------------------------------------- 每个项目自己的设计
// ===== SPIRA：紫粉色、条形、螺旋时间线 =====
var DESIGN_CSS = '.rs-card{background:linear-gradient(160deg,rgba(40,20,70,.9),rgba(20,10,40,.92));border:1px solid rgba(255,79,216,.34);border-radius:26px;padding:16px;box-shadow:0 8px 30px rgba(139,92,255,.18);color:#F6EDFF}.rs-h{display:flex;align-items:center;gap:10px;font-size:19px;font-weight:800;margin-bottom:12px}.rs-h i{display:inline-flex;width:36px;height:36px;border-radius:12px;align-items:center;justify-content:center;background:linear-gradient(135deg,#FF4FD8,#8B5CFF);transform:rotate(-6deg)}.rs-bar{display:flex;height:30px;border-radius:15px;overflow:hidden;background:rgba(255,255,255,.08);box-shadow:inset 0 2px 6px rgba(0,0,0,.4)}.rs-bar b{display:flex;align-items:center;justify-content:center;font-size:12px;color:#1a0630}.rs-tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.rs-tile{border-radius:20px;padding:14px 10px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:4px}.rs-tile big{font-size:34px;font-weight:900;line-height:1}.rs-tile small{font-size:13px;opacity:.85;line-height:1.35}.rs-tl{position:relative;margin-left:6px;padding-left:34px;display:flex;flex-direction:column;gap:14px}.rs-tl:before{content:"";position:absolute;left:14px;top:8px;bottom:8px;width:3px;border-radius:3px;background:repeating-linear-gradient(180deg,#FF4FD8 0 8px,#8B5CFF 8px 16px)}.rs-s{position:relative;font-size:14.5px;line-height:1.5}.rs-s em{position:absolute;left:-34px;top:-3px;width:30px;height:30px;border-radius:10px;transform:rotate(45deg);background:linear-gradient(135deg,#FF4FD8,#8B5CFF);display:flex;align-items:center;justify-content:center;box-shadow:0 0 12px rgba(255,79,216,.5)}.rs-s em span{transform:rotate(-45deg);display:flex}.rs-pill{display:inline-block;margin:6px 6px 0 0;padding:4px 12px;border-radius:999px;font-size:13px;font-weight:700}.rs-meter{height:22px;border-radius:11px;background:rgba(255,255,255,.1);position:relative;overflow:hidden}.rs-meter div{height:100%;width:100%;background:linear-gradient(90deg,#8B5CFF,#FF4FD8)}.rs-ticks{display:flex;justify-content:space-between;font-size:12px;opacity:.8;margin-top:5px}.rs-petals{display:flex;flex-wrap:wrap;gap:10px;margin-top:4px}.rs-pt{flex:1 1 calc(33% - 10px);min-width:96px;border-radius:18px;padding:12px 6px;text-align:center;font-size:12.5px;line-height:1.35;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05)}.rs-pt b{display:block;font-size:21px;margin-bottom:3px;background:linear-gradient(135deg,#FF8AE2,#B79CFF);-webkit-background-clip:text;background-clip:text;color:transparent}.rs-note{font-size:12.5px;opacity:.78;margin-top:10px;line-height:1.55}';
function design() {
  var h = function (ico, t) { return '<div class="rs-h"><i>' + svgI(ico, 20, '#fff', 2) + '</i>' + esc(t) + '</div>'; };
  var o = '';
  o += '<div class="rs-card">' + h('swirl', dx('tit_alloc')) + '<div class="rs-bar"><b style="width:99%;background:linear-gradient(90deg,#8B5CFF,#FF4FD8)">99%</b><b style="width:1%;background:#FFD27A"></b></div>' +
    '<div class="rs-tiles"><div class="rs-tile" style="background:linear-gradient(160deg,rgba(255,79,216,.28),rgba(139,92,255,.22));border:1px solid rgba(255,79,216,.4)">' + svgI('cal', 26, '#FFB4EC', 1.8) + '<big>99 <span style="font-size:16px">U</span></big><small>' + esc(dx('l_daily')) + '</small></div>' +
    '<div class="rs-tile" style="background:linear-gradient(160deg,rgba(255,210,122,.22),rgba(139,92,255,.16));border:1px solid rgba(255,210,122,.4)">' + svgI('lock', 26, '#FFD27A', 1.8) + '<big>1 <span style="font-size:16px">U</span></big><small>' + esc(dx('l_lock')) + '</small></div></div></div>';
  var step = function (ic, inner) { return '<div class="rs-s"><em><span>' + svgI(ic, 16, '#fff', 2.2) + '</span></em>' + inner + '</div>'; };
  o += '<div class="rs-card">' + h('loop', dx('tit_flow')) + '<div class="rs-tl">' +
    step('coin', esc(dx('f_buy'))) + step('cal', esc(dx('f_orders'))) +
    step('out', esc(dx('f_sell')) + '<br><span class="rs-pill" style="background:#FF4FD8;color:#2a0638">' + esc(dx('f_wd')) + '</span><span class="rs-pill" style="background:#8B5CFF;color:#fff">' + esc(dx('f_re')) + '</span>') +
    step('shield', esc(dx('f_cap'))) + step('star', esc(dx('f_new'))) + '</div><div class="rs-note">' + esc(dx('f_only')) + '</div></div>';
  o += '<div class="rs-card">' + h('shield', dx('tit_quota')) + '<div class="rs-meter"><div></div></div><div class="rs-ticks"><span>0</span><span>100%</span><span style="font-weight:800;opacity:1;color:#FF8AE2">200%</span></div><div style="font-size:14px;line-height:1.6;margin-top:10px">' + esc(dx('q_txt')) + '</div><div class="rs-note">' + esc(dx('q_end')) + '</div></div>';
  var tax = ['t_hold', 't_lp', 't_node', 't_proj', 't_it'];
  o += '<div class="rs-card">' + h('gift', dx('tit_tax')) + '<div class="rs-petals">' + tax.map(function (k) { return '<div class="rs-pt"><b>2%</b>' + esc(dx(k)) + '</div>'; }).join('') + '</div><div class="rs-note">' + esc(dx('t_note10')) + '</div></div>';
  o += '<div class="rs-card" style="padding:14px">' + verify(TH) + '</div>';
  return o;
}
var TH = {
  card: 'background:rgba(255,255,255,.05);border:1px solid rgba(255,79,216,.26);border-radius:20px;padding:12px',
  ttl: 'color:#fff', btn: 'border:0;border-radius:14px;background:linear-gradient(135deg,#FF4FD8,#8B5CFF);color:#fff;box-shadow:0 4px 14px rgba(139,92,255,.4)',
  vh: 'color:#fff;margin-bottom:4px',
  vhIcon: '<span style="width:44px;height:44px;border-radius:14px;transform:rotate(-6deg);display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#FF4FD8,#8B5CFF);flex:none">' + svgI('shield', 23, '#fff', 2) + '</span>',
  badge: function (ic) { return '<span style="width:34px;height:34px;border-radius:11px;background:linear-gradient(135deg,rgba(255,79,216,.35),rgba(139,92,255,.35));display:inline-flex;align-items:center;justify-content:center;flex:none">' + svgI(ic, 18, '#FFD0F4', 2) + '</span>'; }
};


var BASECSS = '.rx{display:flex;flex-direction:column;gap:14px}.rx *{box-sizing:border-box}.rx-t{font-size:14px;line-height:1.65;opacity:.92}.rx-n{font-size:12px;opacity:.7;line-height:1.6}.rx-sum{font-size:16px;font-weight:700;margin:6px 0}.rx-row{padding:7px 0;border-top:1px solid rgba(255,255,255,.12)}.rx-sub{font-size:12px;opacity:.85;line-height:1.6}.rx-ch{display:flex;align-items:center;gap:10px}.rx-ct{font-size:17px;font-weight:700}.rx-btn{display:block;width:100%;margin:8px 0 0;padding:11px 12px;font-family:inherit;font-size:15px;font-weight:700;text-align:center;text-decoration:none;cursor:pointer}.rx-v{display:flex;flex-direction:column;gap:12px}.rx-vh{display:flex;align-items:center;gap:12px}.rx-vt{font-size:20px;font-weight:800}.rx-vs{font-size:13px;opacity:.8;line-height:1.5}.rx-card{display:flex;flex-direction:column;gap:8px}.rx-grid{display:flex;flex-wrap:wrap;gap:6px 8px;margin:6px 0}.rx-ok{font-size:12.5px;color:#8be3a8;background:rgba(139,227,168,.1);border:1px solid rgba(139,227,168,.28);border-radius:999px;padding:3px 10px;line-height:1.4}';
function ensureCss() { if (document.getElementById('rx-css')) return; var s = document.createElement('style'); s.id = 'rx-css'; s.textContent = BASECSS + (typeof DESIGN_CSS === 'string' ? DESIGN_CSS : ''); document.head.appendChild(s); }

document.addEventListener('click', function (ev) {
  var b = ev.target.closest ? ev.target.closest('[data-rx]') : null; if (!b) return;
  var k = b.getAttribute('data-rx');
  if (k === 'run') { runChecks(); return; }
  if (k === 'copy') {
    var p = prompt();
    var done = function () { var old = b.textContent; b.textContent = tx('copied'); setTimeout(function () { b.textContent = old; }, 2200); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p).then(done, function () { fb(p); done(); });
    else { fb(p); done(); }
  }
});
function fb(p) { var ta = document.createElement('textarea'); ta.value = p; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); }

window.RULESX = {
  html: function (lang) { cur = T[lang] ? lang : 'en'; ensureCss(); return '<div class="rx">' + design() + '</div>'; },
  after: function () { if (!st.started) { st.started = true; runChecks(); } else paint(); }
};
})();
