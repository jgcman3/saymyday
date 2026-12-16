begin;

-- One guide per conversational intent, shared across items with the same wording pattern.
create table public.daily_expression_guides (
  code text primary key,
  ko text not null check (btrim(ko) <> ''),
  en text not null check (btrim(en) <> ''),
  ja text not null check (btrim(ja) <> ''),
  zh text not null check (btrim(zh) <> ''),
  ar text not null check (btrim(ar) <> '')
);
alter table public.daily_expression_guides enable row level security;
revoke all on public.daily_expression_guides from public, anon, authenticated;

insert into public.daily_expression_guides (code, ko, en, ja, zh, ar) values
  ('sequence', '바로 쉴 수 없는 이유를 일의 순서로 설명해요.', 'Explain what comes before a break.', '休む前に何を済ませるか伝えます。', '说明休息前要先做什么。', 'توضح ما ستنجزه قبل أن تستريح.'),
  ('pending', '기다리는 사람에게 아직 못 한 일을 알려요.', 'Let someone waiting know what is still pending.', '待っている相手に、まだできていないことを伝えます。', '告诉等你的人还有什么没做。', 'توضح لمن ينتظر ما لم تنجزه بعد.'),
  ('unneeded', '상대가 미리 수고하지 않도록 알려 줘요.', 'Spare someone unnecessary effort.', '相手が余計な手間をかけずに済むよう伝えます。', '提前提醒对方，免得白忙一场。', 'توفر على الطرف الآخر عناءً غير ضروري.'),
  ('plan', '이미 정한 일정을 함께할 사람에게 알려요.', 'Share a plan you have already settled on.', 'すでに決めた予定を相手に伝えます。', '告诉对方已经定好的安排。', 'تخبر غيرك بخطة اتخذت قرارك بشأنها.'),
  ('forgot', '깜빡한 일이 있을 때 솔직하게 인정해요.', 'Own up to something that slipped your mind.', 'うっかり忘れたことを素直に認めます。', '坦率承认自己忘了某件事。', 'تعترف بصراحة بأن أمرا ما فاتك.'),
  ('offer', '상대의 수고를 덜어 주려고 먼저 나서요.', 'Volunteer to take a task off someone’s hands.', '相手の負担を減らそうと自分から申し出ます。', '主动提出帮忙，让对方轻松些。', 'تبادر بعرض المساعدة لتخفيف العبء عن غيرك.'),
  ('followup', '기다리는 사람에게 언제 다시 연락할지 알려요.', 'Tell someone waiting when to expect an update.', '待っている相手に、いつ連絡するか伝えます。', '让等消息的人知道你什么时候会回复。', 'تحدد لمن ينتظر متى ستبلغه بالمستجدات.'),
  ('route', '귀가를 기다리는 사람에게 동선을 알려요.', 'Tell someone at home about a stop on the way.', '帰りを待つ人に立ち寄り先を伝えます。', '告诉家里人在回家路上要去哪儿。', 'تخبر من ينتظرك في البيت أين ستتوقف في الطريق.'),
  ('later', '먼저 볼일이 있을 때 만날 순서를 조율해요.', 'Arrange to meet after an errand.', '用事を済ませてから会おうと相談します。', '和对方商量办完事再见面。', 'تتفق على اللقاء بعد قضاء مشوار.'),
  ('permission', '내가 하려는 일이 상대에게 괜찮을지 먼저 물어요.', 'Check that the other person is comfortable with your plan.', '自分の行動が相手の迷惑にならないか先に聞きます。', '先问问对方是否介意你这样做。', 'تستأذن قبل فعل شيء قد يزعج غيرك.'),
  ('finish', '이것만 마치면 시간이 난다고 알려요.', 'Say when you will be free after one last task.', 'これを済ませたら手が空くと伝えます。', '说明办完最后一件事就有空了。', 'توضح متى ستتفرغ بعد آخر مهمة.'),
  ('change', '예정에 없던 일이 생겼다고 설명해요.', 'Explain an unexpected change of plans.', '急に予定が変わったことを伝えます。', '说明计划临时有了变化。', 'تشرح تغييرا طارئا في خططك.'),
  ('backup', '계획대로 안 될 때를 대비해 대안을 말해 둬요.', 'Share a fallback in case plans fall through.', '予定どおりにいかない場合の代案を伝えます。', '提前说好计划不顺时的备选方案。', 'تطرح بديلا إذا تعذرت الخطة الأولى.'),
  ('priority', '미루지 않고 지금 해 두고 싶은 이유를 말해요.', 'Explain why you would rather act now.', '後回しにせず今やりたい理由を伝えます。', '解释为什么想趁现在做完。', 'تشرح لماذا تفضل إنجاز الأمر الآن.'),
  ('delay', '늦어진 이유를 짧게 설명할 때 써요.', 'Give a brief reason for a delay.', '遅れた理由を手短に説明します。', '简短解释耽搁的原因。', 'تشرح سبب التأخير باختصار.'),
  ('limit', '오늘 어디까지 할지 선을 그어 두는 말이에요.', 'Set expectations for what you will finish today.', '今日どこまでやるかを伝えます。', '说清楚今天打算做到哪一步。', 'تحدد ما ستنجزه اليوم وما ستؤجله.'),
  ('wish', '일정을 잡기 전에 내가 하고 싶은 일을 꺼내요.', 'Mention a preference before making plans.', '予定を決める前に自分の希望を伝えます。', '定计划之前先说说自己的意愿。', 'تعبر عما تود فعله قبل الاتفاق على خطة.'),
  ('again', '한동안 못 했던 일을 다시 하고 싶은 마음을 전해요.', 'Talk about returning to something after a long break.', '久しぶりにまたやりたい気持ちを伝えます。', '说起一件很久没做、想再做的事。', 'تعبر عن رغبتك في العودة لنشاط بعد انقطاع.'),
  ('decide', '바로 정하기 어려울 때 언제 답할지 말해요.', 'Buy time by saying when you can give an answer.', 'すぐに決められないとき、いつ返事をするか伝えます。', '一时拿不定主意时，说明何时答复。', 'تحدد موعدا للرد إذا احتجت إلى وقت للتفكير.'),
  ('rethink', '다시 생각해 보니 마음이 달라졌을 때 써요.', 'Signal a change of mind after thinking it over.', '考え直して気が変わったときに使います。', '重新考虑后改变了主意时用。', 'تشير إلى أنك غيرت رأيك بعد التفكير.'),
  ('call', '전화하기 전에 잠깐 짬이 나는지 물어요.', 'Check if someone has time for a quick call.', '電話の前に少し時間があるか聞きます。', '打电话前先问对方能不能聊一会儿。', 'تسأل إن كان لدى الطرف الآخر وقت لمكالمة قصيرة.'),
  ('suggest', '상대가 다른 의견을 낼 수 있게 가볍게 제안해요.', 'Make a suggestion that leaves room for other ideas.', '別の案も出しやすいように軽く提案します。', '轻松提议，给对方留出商量的余地。', 'تقترح فكرة وتترك مجالا لاقتراح آخر.'),
  ('visit', '잠깐 자리를 비우거나 들를 때 미리 알려요.', 'Let someone know you will stop by or step out briefly.', '短い訪問になるとあらかじめ伝えます。', '提前说好只会短暂停留。', 'تخبر من ستزوره بأن الزيارة ستكون قصيرة.'),
  ('schedule', '약속을 확정하기 전에 서로 시간을 맞춰 봐요.', 'Check availability before fixing a time.', '約束を決める前に都合を確認します。', '敲定时间前先确认彼此的安排。', 'تتأكد من ملاءمة الوقت قبل تثبيت الموعد.'),
  ('depart', '기다리는 사람에게 출발 가능한 시간을 알려요.', 'Tell someone when you can set off.', 'いつ出発できるか相手に伝えます。', '告诉对方你什么时候能出发。', 'توضح لمن ينتظر متى يمكنك الانطلاق.'),
  ('no-rush', '지금 당장 안 해도 된다고 안심시켜요.', 'Reassure someone that there is no rush.', '急がなくても大丈夫だと伝えます。', '告诉对方不用着急。', 'تطمئن الطرف الآخر بأن الأمر لا يستدعي العجلة.'),
  ('location', '엇갈리지 않도록 지금 위치나 이동 상황을 알려요.', 'Share your whereabouts so you do not miss each other.', 'すれ違わないよう今いる場所や移動状況を伝えます。', '告诉对方你在哪儿，以免错过彼此。', 'توضح مكانك أو مسارك ليسهل اللقاء.'),
  ('landmark', '서로 찾기 쉬운 곳을 만날 기준점으로 정해요.', 'Pick a recognizable landmark for meeting up.', '分かりやすい目印を待ち合わせ場所にします。', '选个好认的地标碰面。', 'تختار معلما واضحا ليسهل اللقاء.'),
  ('duration', '도착 시간을 가늠하고 싶을 때 물어요.', 'Ask so you can estimate when you will arrive.', '到着時刻の見当をつけたいときに聞きます。', '想估算到达时间时这样问。', 'تسأل لتقدير وقت الوصول.'),
  ('directions', '근처에 있는 사람에게 길이나 위치를 물어요.', 'Ask someone nearby to help you find your way.', '近くの人に道や場所を尋ねます。', '向附近的人打听路线或位置。', 'تسأل شخصا قريبا عن الطريق أو المكان.'),
  ('notify', '특정 시점에 연락해 달라고 미리 부탁해요.', 'Arrange for someone to contact you at a specific point.', 'どのタイミングで連絡してほしいか頼んでおきます。', '提前约好在什么时候联系你。', 'تطلب من الطرف الآخر التواصل معك في وقت محدد.'),
  ('hurry', '시간이 촉박해서 서둘러야 하는 이유를 말해요.', 'Explain why you need to hurry.', '時間が迫っていて急ぐ理由を伝えます。', '解释时间紧迫，为什么得赶快。', 'تشرح سبب الاستعجال حين يضيق الوقت.'),
  ('compare', '이동 방법을 고를 때 더 나은 쪽을 권해요.', 'Recommend a route or means of travel over another.', '移動手段を比べて、よさそうな方を勧めます。', '比较出行方式，推荐更合适的一种。', 'ترجح وسيلة تنقل أو طريقا على آخر.'),
  ('relief', '지나고 보니 잘한 선택이었다는 안도감을 전해요.', 'Express relief that a choice worked out.', '振り返って、あの選択でよかったと伝えます。', '回头看时庆幸自己选对了。', 'تعبر عن ارتياحك لأن اختيارك كان موفقا.'),
  ('lost', '잃어버린 물건을 찾을 때 주변 사람에게 말을 걸어요.', 'Ask around for help finding a missing item.', 'なくし物を探して周りの人に声をかけます。', '寻找丢失的东西时向周围的人求助。', 'تطلب ممن حولك مساعدتك في العثور على شيء مفقود.'),
  ('unsure', '어디에 뒀는지 확신이 없을 때 조심스럽게 말해요.', 'Explain that you are unsure where you left something.', 'どこに置いたか自信がないときに使います。', '不确定东西放在哪儿时这样说。', 'توضح أنك لا تذكر أين تركت شيئا.'),
  ('found', '같이 찾던 사람에게 물건을 찾았다고 알려요.', 'Let someone who helped you look know you found it.', '一緒に探してくれた人に見つかったと伝えます。', '告诉帮忙找东西的人已经找到了。', 'تخبر من ساعدك في البحث أنك وجدت ما فقدته.'),
  ('need', '이 물건이 왜 필요한지 완곡하게 설명해요.', 'Gently explain why you need an item.', 'その物が必要な理由を控えめに伝えます。', '委婉说明自己为什么需要这件东西。', 'تشرح بلطف سبب حاجتك إلى غرض ما.'),
  ('check', '놓친 게 없는지 직접 확인하겠다고 말해요.', 'Offer to double-check so nothing gets missed.', '見落としがないか自分で確認すると伝えます。', '表示自己会再检查一下，以免遗漏。', 'تعرض أن تتأكد بنفسك من عدم إغفال شيء.'),
  ('stock', '장을 보기 전에 집에 얼마나 남았는지 확인해요.', 'Check your supplies before shopping.', '買い物の前に家の残りを確認します。', '购物前确认家里还剩多少。', 'تتحقق مما تبقى في البيت قبل التسوق.'),
  ('restock', '같이 사는 사람에게 다시 살 때가 됐다고 알려요.', 'Tell your household it is time to restock.', '一緒に住む人に買い足す必要を伝えます。', '提醒家里人该补货了。', 'تنبه من يسكن معك إلى ضرورة شراء المزيد.'),
  ('shopping', '장을 나눠 볼 때 필요한 물건을 부탁해요.', 'Ask someone to help with the shopping list.', '買い物を分担するときに必要な物を頼みます。', '分头采购时请对方帮忙买东西。', 'تطلب المساعدة في شراء ما تحتاجون إليه.'),
  ('bought', '같은 걸 또 사지 않도록 미리 알려요.', 'Prevent a duplicate purchase by telling others first.', '同じ物をまた買わないよう先に伝えます。', '提前告诉家人，免得重复购买。', 'تخبر الآخرين مسبقا لتجنب شراء الشيء مرتين.'),
  ('order', '여럿이 주문할 때 내 몫을 짧게 말해요.', 'Give your own order when dining with others.', '皆で注文するときに自分の分を伝えます。', '一起点餐时说出自己要的那份。', 'تحدد طلبك عندما تطلب الطعام مع مجموعة.'),
  ('wait', '주문이 언제 나올지 직원에게 물어요.', 'Ask staff how long your order will take.', '注文の品が出るまでの時間を店員に聞きます。', '向店员询问还要等多久才能上餐。', 'تسأل عن المدة المتبقية لتجهيز طلبك.'),
  ('craving', '메뉴를 고르며 지금 당기는 걸 말해요.', 'Mention what you are in the mood for.', 'メニューを選びながら今ほしいものを伝えます。', '选餐时说说现在想吃喝什么。', 'تذكر ما تشتهيه وأنت تختار من القائمة.'),
  ('price', '사기 전에 직원에게 가격을 확인해요.', 'Check the price with staff before buying.', '買う前に店員に値段を確認します。', '购买前向店员确认价格。', 'تستفسر عن السعر قبل الشراء.'),
  ('available', '원하는 물건이나 메뉴가 있는지 물어요.', 'Check whether a particular item is available.', '欲しい品があるか尋ねます。', '询问有没有想要的东西。', 'تسأل عن توفر ما تبحث عنه.'),
  ('borrow', '잠깐만 쓸 거라고 덧붙여 빌리는 부담을 줄여요.', 'Mention a short loan to make the request easier to accept.', '少しの間だけと添えて借りやすくします。', '说明只借一会儿，让对方更放心。', 'توضح أن الاستعارة ستكون لفترة قصيرة لتسهيل الموافقة.'),
  ('request', '상대가 해 줬으면 하는 행동을 구체적으로 부탁해요.', 'Ask for a specific favor so it is clear what you need.', '何をしてほしいか具体的に頼みます。', '说清楚希望对方帮什么忙。', 'تحدد ما تحتاج إليه عند طلب المساعدة.'),
  ('enough', '이것 하나면 충분하다고 말해 부담을 덜어 줘요.', 'Make clear that one item will be enough.', '一つで十分だと伝えて相手の負担を減らします。', '说明只要这一样就够了。', 'توضح أن غرضا واحدا يكفي لتخفف عن الطرف الآخر.'),
  ('feeling', '안부를 묻는 사람에게 오늘 상태를 짧게 전해요.', 'Give a quick answer when someone asks how you are.', '調子を聞かれたときに今日の状態を短く伝えます。', '别人问候时，简短说说今天的状态。', 'توجز شعورك اليوم عندما يسألك أحد عن حالك.'),
  ('since', '언제부터 이런 상태였는지 덧붙여요.', 'Mention when you started feeling this way.', 'いつからその状態なのかを添えます。', '补充说明这种状态是从什么时候开始的。', 'تذكر متى بدأ هذا الشعور.'),
  ('still', '다시 안부를 물어볼 때 달라진 게 없다고 알려요.', 'Say that you still feel the same when asked again.', '再び様子を聞かれたとき、変わらないと伝えます。', '对方再次问起时，说明状态依然没变。', 'توضح أن شعورك لم يتغير عندما يسألونك مجددا.'),
  ('honest', '가까운 사람에게 속마음을 털어놓을 때 써요.', 'Open up about how you really feel to someone close.', '親しい人に本音を打ち明けます。', '向亲近的人说出真实感受。', 'تبوح بحقيقة شعورك لشخص مقرب.'),
  ('unusual', '평소와 달라서 나도 의외라는 느낌을 담아요.', 'Show surprise at feeling different from usual.', 'いつもと違って自分でも不思議な気持ちを表します。', '表示自己也觉得今天的状态有点反常。', 'تعبر عن استغرابك من شعور يختلف عن المعتاد.'),
  ('review', '일을 이어 가기 전에 동료가 확인했는지 물어요.', 'Check whether a colleague has reviewed something yet.', '次に進む前に同僚が確認したか聞きます。', '继续工作前，问问同事是否已经看过。', 'تسأل زميلك إن كان قد راجع الأمر قبل المتابعة.'),
  ('resend', '자료를 찾지 못했을 때 다시 보내 달라고 요청해요.', 'Ask for another copy when you cannot find the original.', '資料が見つからないときに再送を頼みます。', '找不到资料时，请对方再发一次。', 'تطلب إعادة إرسال ملف لم تتمكن من العثور عليه.'),
  ('progress', '함께 일하는 사람에게 지금 어느 단계인지 알려요.', 'Update a teammate on where things stand.', '一緒に作業する人に進み具合を伝えます。', '向同事说明手头工作的进度。', 'تطلع زميلك على ما وصلت إليه في العمل.'),
  ('access', '동료에게 자료를 어디서 찾으면 될지 물어요.', 'Ask a coworker where to find a resource.', '資料の場所を同僚に尋ねます。', '向同事询问在哪里能找到资料。', 'تسأل زميلك أين تجد ما تحتاج إليه من مواد.'),
  ('try', '문제가 있을 때 먼저 시도할 방법을 제안해요.', 'Suggest a first step to fix a problem.', '問題が起きたときにまず試す方法を提案します。', '遇到问题时，提出可以先试的办法。', 'تقترح خطوة أولى لحل مشكلة.'),
  ('another', '앞서 시도한 방법과 다른 방법을 꺼내요.', 'Introduce an alternative after an earlier attempt.', '前に試したのとは別の方法を出します。', '尝试过一种办法后，再提出另一种。', 'تطرح طريقة بديلة بعد محاولة سابقة.'),
  ('invite', '상대의 사정을 배려해 부담 없이 초대해요.', 'Invite someone while leaving them an easy way to decline.', '相手の都合を気遣い、断りやすい形で誘います。', '顾及对方的安排，让对方可以轻松婉拒。', 'تدعو شخصا مع ترك المجال له للاعتذار.'),
  ('regret', '하고 싶었지만 못 한 일에 아쉬움을 표현해요.', 'Express disappointment about missing out.', 'やりたかったのにできず残念な気持ちを伝えます。', '表达想做却没做成的遗憾。', 'تعبر عن أسفك لفوات فرصة كنت تتمناها.'),
  ('thanks', '고마웠던 이유를 짚어 마음을 전해요.', 'Make your thanks personal by naming what helped.', '何がありがたかったかを具体的に伝えます。', '说出具体原因，让感谢更真诚。', 'توضح سبب امتنانك لتجعل الشكر شخصيا.'),
  ('sorry', '무엇이 미안한지 먼저 짚고 사과해요.', 'Acknowledge what happened when apologizing.', '何が悪かったかを伝えて謝ります。', '道歉时说清楚自己哪里做得不妥。', 'تعتذر مع توضيح ما تأسف عليه.'),
  ('ease', '미안해하거나 긴장한 상대를 안심시켜요.', 'Put someone who feels awkward or sorry at ease.', '恐縮したり緊張したりしている相手を安心させます。', '让感到抱歉或紧张的人放宽心。', 'تطمئن شخصا يشعر بالحرج أو القلق.'),
  ('hello', '안부를 주고받으며 자연스럽게 대화를 시작해요.', 'Start a conversation by exchanging greetings.', '挨拶を交わして自然に話し始めます。', '互相问候，自然地打开话题。', 'تبدأ الحديث بشكل طبيعي بتبادل التحية.'),
  ('care', '가까운 사람을 걱정하고 있다는 마음을 전해요.', 'Show someone close that you care about them.', '身近な人を気遣う気持ちを伝えます。', '向亲近的人表达关心。', 'تبدي اهتمامك بشخص قريب منك.'),
  ('chat', '짧은 근황으로 가볍게 대화를 이어 가요.', 'Keep small talk going with a brief personal update.', '近況を少し話して雑談を続けます。', '随口聊聊近况，让话题自然延续。', 'تواصل الحديث الخفيف بذكر شيء من أخبارك.'),
  ('notice', '눈앞의 작은 변화를 화제로 꺼내요.', 'Start a conversation about something you noticed.', 'ふと気づいたことを話題にします。', '用刚注意到的小事开启话题。', 'تفتح حديثا عن شيء لفت انتباهك.'),
  ('empathy', '상대의 얘기에 공감하며 내 경험을 연결해요.', 'Relate to someone’s story through your own experience.', '相手の話に共感し、自分の経験を重ねます。', '用自己的经历回应对方，表达共鸣。', 'تربط كلام الطرف الآخر بتجربتك لإظهار التفهم.'),
  ('clarify', '잘못 이해하지 않도록 한 번 더 짚어 봐요.', 'Clear up a possible misunderstanding.', '行き違いがないように改めて確認します。', '再确认一下，以免产生误会。', 'تراجع المقصود لتجنب سوء الفهم.'),
  ('question', '상대에게 조금 더 듣고 싶을 때 대화를 이어요.', 'Invite someone to tell you more.', 'もう少し聞きたいときに話を促します。', '想多了解一点时，引导对方接着说。', 'تشجع الطرف الآخر على الحديث بمزيد من التفصيل.'),
  ('goodbye', '다음 만남을 기약하며 대화를 마무리해요.', 'Wrap up a conversation with a nod to next time.', '次の機会に触れて会話を締めくくります。', '提到下次见面，自然结束对话。', 'تختتم الحديث بالإشارة إلى لقاء قادم.'),
  ('weather', '날씨 이야기를 꺼내며 가볍게 말을 걸어요.', 'Break the ice with a comment about the weather.', '天気の話で気軽に声をかけます。', '从天气聊起，轻松打开话题。', 'تكسر حاجز الصمت بتعليق عن الطقس.'),
  ('caution', '함께 있는 사람이 미리 조심할 수 있게 알려요.', 'Give a heads-up so others can take care.', '周りの人が気をつけられるように声をかけます。', '提前提醒身边的人多加小心。', 'تنبه من معك ليأخذ حذره.'),
  ('guide', '길을 찾는 사람에게 다음에 어디로 갈지 알려요.', 'Tell someone finding their way where to go next.', '道を探している人に次の進み方を伝えます。', '告诉问路的人接下来该怎么走。', 'ترشد من يسأل عن الطريق إلى الخطوة التالية.'),
  ('transit', '잘못 타거나 지나치지 않도록 이동 경로를 확인해요.', 'Check the route to avoid a wrong turn or missed stop.', '乗り間違いや乗り過ごしを防ぐために確認します。', '确认路线，以免坐错车或坐过站。', 'تتأكد من المسار حتى لا تخطئ الوجهة أو تفوتك المحطة.'),
  ('pay', '계산대에서 결제 방법이나 절차를 확인해요.', 'Check payment options or next steps at the till.', 'レジで支払い方法や手順を確認します。', '在收银台确认付款方式或流程。', 'تتأكد من طريقة الدفع أو إجراءاته عند المحاسبة.'),
  ('shop', '매장에서 원하는 조건을 직원에게 설명해요.', 'Tell shop staff what you are looking for.', '店員に自分の希望を伝えます。', '向店员说明自己的具体需求。', 'توضح لموظف المتجر ما تبحث عنه.'),
  ('browse', '바로 사지 않고 좀 더 생각하고 싶을 때 써요.', 'Give yourself time to think before buying.', 'すぐに買わず、もう少し考えたいときに使います。', '不想马上购买时，给自己留点考虑的时间。', 'تمنح نفسك وقتا للتفكير قبل الشراء.'),
  ('boundary', '불편한 상황에서 내 입장을 차분히 밝혀요.', 'State your position calmly in an awkward situation.', '気まずい場面で自分の立場を冷静に伝えます。', '遇到尴尬的情况时，平静地说明立场。', 'توضح موقفك بهدوء في موقف محرج.'),
  ('story', '나에게 있었던 일을 이야기로 꺼내요.', 'Lead into a story about something that happened to you.', '自分に起きた出来事を話し始めます。', '说起一件自己经历的事。', 'تمهد لرواية موقف حدث لك.');

alter table public.daily_expressions add column guide_code text references public.daily_expression_guides(code);

-- Bind the initial catalog once. New entries select a guide directly, regardless of slug.
with series(prefix, guides) as (values
  ('home-chores', array['sequence', 'pending', 'unneeded', 'plan', 'forgot', 'offer', 'followup']),
  ('errands-run', array['route', 'later', 'permission', 'plan', 'finish', 'change', 'backup']),
  ('messages-action', array['followup', 'sequence', 'priority', 'delay', 'plan', 'limit', 'unneeded']),
  ('weekend-plans', array['wish', 'plan', 'again', 'decide', 'rethink']),
  ('meet-time', array['call', 'suggest', 'visit', 'schedule', 'schedule', 'depart', 'no-rush']),
  ('neighborhood-venue', array['location', 'landmark', 'landmark', 'duration', 'permission', 'directions', 'notify']),
  ('transport-choose', array['plan', 'hurry', 'compare', 'plan', 'wish', 'backup', 'relief']),
  ('where-belonging', array['lost', 'unsure', 'unsure', 'lost', 'found', 'need', 'check']),
  ('grocery-staples', array['stock', 'restock', 'shopping', 'plan', 'bought', 'shopping', 'directions']),
  ('at-the-table', array['order', 'wait', 'craving', 'price', 'suggest', 'available']),
  ('lend-a-hand', array['borrow', 'available', 'request', 'enough', 'forgot', 'directions']),
  ('how-i-feel', array['feeling', 'since', 'still', 'honest', 'unusual']),
  ('working-together', array['review', 'suggest', 'resend', 'progress', 'access', 'followup']),
  ('try-on-phone', array['try', 'check', 'plan', 'pending', 'followup', 'another']),
  ('would-you-like', array['invite', 'wish', 'invite', 'again', 'regret', 'suggest']),
  ('small-talk-daily', array['hello', 'chat', 'notice', 'care', 'chat', 'chat', 'hello', 'care', 'chat', 'plan', 'notice', 'chat', 'story', 'visit', 'weather', 'schedule', 'chat', 'empathy', 'chat', 'chat', 'chat', 'question', 'empathy', 'question', 'care', 'notice', 'suggest', 'goodbye', 'no-rush', 'location']),
  ('polite-exchange', array['thanks', 'thanks', 'thanks', 'thanks', 'thanks', 'thanks', 'offer', 'sorry', 'sorry', 'ease', 'ease', 'offer', 'ease', 'clarify', 'ease', 'offer', 'ease', 'thanks', 'sorry', 'thanks', 'care', 'thanks', 'sorry', 'ease', 'hello', 'thanks', 'no-rush', 'thanks']),
  ('outside-today', array['weather', 'weather', 'weather', 'weather', 'caution', 'permission', 'caution', 'weather', 'weather', 'weather', 'plan', 'chat', 'weather', 'caution', 'suggest', 'notice', 'weather', 'relief', 'chat', 'weather', 'notice', 'caution', 'craving', 'permission', 'suggest', 'weather']),
  ('everyday-requests', array['permission', 'permission', 'request', 'clarify', 'permission', 'request', 'clarify', 'request', 'request', 'no-rush', 'request', 'request', 'notice', 'suggest', 'question', 'boundary', 'permission', 'question', 'suggest', 'boundary', 'request', 'request', 'request', 'suggest', 'request', 'directions', 'request', 'chat', 'no-rush']),
  ('getting-around', array['directions', 'directions', 'guide', 'directions', 'transit', 'directions', 'guide', 'transit', 'transit', 'guide', 'delay', 'directions', 'guide', 'guide', 'request', 'delay', 'transit', 'check', 'guide', 'guide', 'location', 'offer', 'location', 'compare', 'directions', 'story', 'compare', 'wish', 'location']),
  ('at-the-shop', array['pay', 'pay', 'shop', 'available', 'pay', 'shop', 'available', 'browse', 'price', 'shop', 'shop', 'permission', 'browse', 'directions', 'pay', 'shop', 'shop', 'price', 'shop', 'permission', 'shop', 'browse', 'notice', 'notice', 'shop', 'pay', 'pay', 'browse', 'shop']),
  ('everyday-conversation', array['offer', 'notify', 'clarify', 'empathy', 'clarify', 'question', 'decide', 'clarify', 'schedule', 'location', 'no-rush', 'sorry', 'story', 'story', 'chat', 'question', 'story', 'question', 'clarify', 'offer', 'empathy', 'clarify', 'chat', 'schedule', 'goodbye', 'permission', 'notify', 'suggest', 'invite'])
)
update public.daily_expressions e
set guide_code = series.guides[right(e.slug, 2)::int]
from series
where e.slug ~ ('^' || series.prefix || '-([0-9]{2}-)?[0-9]{2}$');

-- Only resolve the learner's language for offered or saved items.
create function public.daily_expression_usage(p_code text, p_language text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('tone', '', 'description', case p_language
    when 'ko' then ko when 'en' then en when 'ja' then ja when 'zh' then zh when 'ar' then ar end)
  from public.daily_expression_guides where code = p_code;
$$;
revoke execute on function public.daily_expression_usage(text, text) from public, anon, authenticated;

create or replace function public.daily_expression_offer_state(
  p_profile public.profiles, p_day date, p_ids bigint[], p_first_view boolean
) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'day', p_day, 'targetLanguage', p_profile.target_language, 'firstView', p_first_view,
    'expressions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'source', wording.source, 'answer', wording.answer,
        'usage', public.daily_expression_usage(e.guide_code, p_profile.source_language),
        'status', case when s.card_id is not null or public.daily_expression_has_card(p_profile, wording.source, wording.answer) then 'saved'
          when s.expression_id is not null then 'removed' else 'available' end
      ) order by offered.position)
      from unnest(p_ids) with ordinality as offered(id, position)
      join public.daily_expressions e on e.id = offered.id and e.active
      left join public.daily_expression_saves s on s.user_id = p_profile.id and s.expression_id = e.id
      cross join lateral (select public.daily_expression_text(e, p_profile.source_language) as source,
        public.daily_expression_text(e, p_profile.target_language) as answer) wording
    ), '[]'::jsonb)
  );
$$;

create or replace function public.save_daily_expressions(p_day date, p_target_language text, p_ids bigint[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  learner public.profiles;
  offer public.daily_expression_offers;
  local_date date;
  pending_ids bigint[];
  chosen_id bigint;
  expression public.daily_expressions;
  source_text text;
  target_text text;
  phrase uuid;
  card uuid;
begin
  if p_ids is null or cardinality(p_ids) not between 1 and 10
    or (select count(distinct id) from unnest(p_ids) chosen(id)) <> cardinality(p_ids)
  then raise exception 'invalid_expression_selection'; end if;

  -- Serialize saves across devices, alongside ordinary registration and card deletion.
  select * into strict learner from public.profiles
    where id = auth.uid() and account_deletion_requested_at is null for update;
  local_date := (now() at time zone learner.timezone)::date;
  select * into offer from public.daily_expression_offers where user_id = learner.id and day = local_date;
  if p_day is distinct from local_date or p_target_language is distinct from learner.target_language
    or offer.day is null or not (p_ids <@ offer.expression_ids)
  then raise exception 'daily_expressions_changed'; end if;

  select array(select id from unnest(p_ids) chosen(id) where not exists (
    select 1 from public.daily_expression_saves s where s.user_id = learner.id and s.expression_id = chosen.id
  )) into pending_ids;
  foreach chosen_id in array pending_ids loop
    select * into expression from public.daily_expressions where id = chosen_id and active for share;
    if not found then raise exception 'daily_expressions_changed'; end if;
    source_text := public.daily_expression_text(expression, learner.source_language);
    target_text := public.daily_expression_text(expression, learner.target_language);
    if public.daily_expression_has_card(learner, source_text, target_text) then continue; end if;
    insert into public.phrases(user_id, source) values (learner.id, source_text) returning id into phrase;
    insert into public.card_variants(phrase_id, user_id, target_language, answer, answer_usage, created_day)
      values (phrase, learner.id, learner.target_language, target_text,
        public.daily_expression_usage(expression.guide_code, learner.source_language), local_date)
      returning id into card;
    insert into public.daily_expression_saves(user_id, expression_id, card_id) values (learner.id, expression.id, card);
    insert into public.quota_ledger(request_id, user_id, card_id, day, bucket)
      values (gen_random_uuid(), learner.id, card, local_date, 'daily_expression');
  end loop;
  return public.daily_expression_offer_state(learner, local_date, offer.expression_ids, false);
end $$;

commit;
