// 第一套教材：〈回家的路〉— 目標語法「只要……就……」
// 學生可見文字：story / task / pattern / example / hint / items / cards / intro / ending
// 教師可見文字：teacherNotes（可使用完整專業術語）
// 卡片中的 {N} {need} 等變數，會依各組實際人數自動計算（見 vars）。

export const DEFAULT_GAME = {
  id: 'builtin-way-home',
  builtin: true,
  title: '回家的路',
  titleEn: 'The Way Home',
  chapter: 'CHAPTER 01 · 第一章',
  grammar: '只要……就……',
  level: '當代中文課程・第二冊・第十二課',
  duration: '10–15 分鐘',
  cover: '',
  intro: '你們坐船去旅行，可是船壞了。醒來的時候，你們在一個不認識的島上。今天下午三點，最後一艘船要離開這個島。大家要一起想辦法，找到回家的路！',
  ending: '你們上船了！船慢慢地離開了小島。大家終於可以回家了。',
  settings: { hearts: 3, voteBonus: 5, scoreOptions: [5, 10, 15] },
  levels: [
    {
      id: 'L1',
      title: '打不開的門',
      type: 'choice',
      time: 45,
      story: '你們在一個小房間裡。門打不開，窗戶很高。房間裡有一些東西。',
      task: '每個人都看到一樣東西。請告訴組員你看到什麼，再一起決定怎麼出去。',
      showPattern: true,
      pattern: '只要＿＿＿＿，我們就＿＿＿＿。',
      example: '只要下雨，我就不出去。',
      hint: '只要用……，我們就可以……',
      vocab: ['椅子', '窗戶', '鑰匙', '打電話'],
      maxPick: 2,
      items: [
        { id: 'key', emoji: '🔑', name: '鑰匙' },
        { id: 'chair', emoji: '🪑', name: '椅子' },
        { id: 'phone', emoji: '📱', name: '手機' },
        { id: 'umbrella', emoji: '☂️', name: '雨傘' }
      ],
      vars: [],
      cards: [
        { text: '桌子上有一把鑰匙，可是鑰匙太小了，不是這個門的。' },
        { text: '房間裡有一把很高的椅子。站在椅子上，可以到窗戶。' },
        { text: '你的手機還有一點電，可以打電話。' },
        { text: '房間裡有一把雨傘。外面在下雨。' }
      ],
      extraCards: [],
      reward: { id: 'map', emoji: '🗺️', name: '地圖' },
      vote: true,
      teacherNotes: {
        reference: '只要站在椅子上，我們就可以從窗戶出去。\n只要打電話給朋友，他就會來幫我們開門。',
        errors: '「就」的位置：*只要有椅子，就我們可以出去 → 我們就可以出去（就在主語後、動詞前）。\n漏掉「就」：*只要站在椅子上，我們可以出去。\n與「只有……才……」混用。',
        questions: '為什麼鑰匙不行？\n「只要」後面放的是什麼？（條件）「就」後面放的是什麼？（結果）'
      }
    },
    {
      id: 'L2',
      title: '今天吃什麼',
      type: 'condition',
      time: 60,
      story: '你們出來了，可是大家都很餓。旁邊有一家小餐廳，菜單上有五樣菜。',
      task: '每個人都有自己的條件。請說出你的條件，再一起選一樣大家都可以吃的菜。',
      showPattern: true,
      pattern: '只要＿＿＿＿，大家就＿＿＿＿。',
      example: '只要天氣好，我們就去爬山。',
      hint: '只要吃……，大家就都可以……',
      vocab: ['肉', '辣', '熱'],
      maxPick: 1,
      items: [
        { id: 'beefnoodle', emoji: '🍜', name: '牛肉麵', note: '120元' },
        { id: 'dumpling', emoji: '🥟', name: '青菜餃子', note: '80元' },
        { id: 'friedrice', emoji: '🍚', name: '雞肉炒飯', note: '60元' },
        { id: 'tofu', emoji: '🌶️', name: '麻辣豆腐', note: '70元' },
        { id: 'soup', emoji: '🥣', name: '青菜湯', note: '50元' }
      ],
      vars: [],
      cards: [
        { text: '我不吃肉。' },
        { text: '我不能吃辣的。' },
        { text: '一個人只能花一百元。' },
        { text: '今天很冷，我想吃熱的東西。' }
      ],
      extraCards: [],
      reward: { id: 'food', emoji: '🍞', name: '食物' },
      vote: true,
      teacherNotes: {
        reference: '只要吃青菜餃子，大家就都可以吃。\n只要點青菜湯，就不會太貴，也不辣。',
        errors: '「就」與「都」的語序：大家就都可以吃 ✓；*大家都就可以吃。\n條件不完整：*只要不貴，我們就吃牛肉麵（忽略「不吃肉」）。',
        questions: '為什麼不點雞肉炒飯？\n哪一個條件最重要？'
      }
    },
    {
      id: 'L3',
      title: '錢包不見了',
      type: 'secret',
      time: 60,
      story: '吃完飯，你們發現錢包不見了！可是大家都需要買船票。',
      task: '每個人手機上的資訊都不一樣。請把你的資訊告訴組員，一起想辦法拿到買船票的錢。',
      showPattern: true,
      pattern: '只要……，我們就……。',
      example: '',
      hint: '只要……個小時，我們就有……元。',
      vocab: ['幫忙', '一個小時', '船票'],
      maxPick: 2,
      items: [
        { id: 'restaurant', emoji: '🍽️', name: '去餐廳幫忙' },
        { id: 'english', emoji: '🔤', name: '教英文' }
      ],
      vars: [
        { name: 'need', formula: '50*N' },
        { name: 'hours', formula: 'max(2, ceil(N/2))' }
      ],
      cards: [
        { text: '去餐廳幫忙，一個小時100元。' },
        { text: '教英文，一個小時150元。' },
        { text: '一張船票要50元。我們有{N}個人。' },
        { text: '我們還有{hours}個小時。只能一個人去工作。' }
      ],
      extraCards: [],
      reward: { id: 'money', emoji: '💰', name: '錢' },
      vote: true,
      teacherNotes: {
        reference: '本組 {N} 人，需要 {need} 元，有 {hours} 小時。\n只要去餐廳幫忙{hours}個小時，我們就可以買船票。\n只要教英文兩個小時，我們就有300元。',
        errors: '數字與量詞：*兩小時 → 兩個小時。\n只要後接名詞組可以（只要有錢），但結果句仍需「就」。',
        questions: '你們一共需要多少錢？\n只有一個人可以工作，哪一個工作比較好？為什麼？'
      }
    },
    {
      id: 'L4',
      title: '奇怪的老闆',
      type: 'role',
      time: 60,
      story: '你們有錢買船票了，可是不知道港口在哪裡。商店的老闆知道，可是他很奇怪……',
      task: '你們組裡有一個人是老闆。請問老闆需要什麼，再和老闆說好條件。',
      showPattern: false,
      pattern: '',
      example: '',
      hint: '只要我們……，你就……，好嗎？',
      vocab: ['老闆', '港口', '幫'],
      maxPick: 1,
      items: [
        { id: 'carry', emoji: '📦', name: '幫老闆拿東西' },
        { id: 'menu', emoji: '📝', name: '幫老闆寫英文' },
        { id: 'cook', emoji: '🍳', name: '幫老闆做飯' }
      ],
      vars: [],
      cards: [
        { title: '你是老闆', role: true, text: '你知道港口在哪裡。今天你很忙，店裡的東西太多了。只要他們幫你，你就告訴他們。先不要說你需要什麼，等他們問你！' },
        { text: '你會說三種語言，也會寫英文。' },
        { text: '你很會做飯。' },
        { text: '你很高，可以拿很高的東西。' }
      ],
      extraCards: [{ text: '你會寫很漂亮的中文字。' }],
      reward: { id: 'route', emoji: '🧭', name: '路線' },
      vote: true,
      teacherNotes: {
        reference: '只要我們幫你拿東西，你就告訴我們港口在哪裡，好嗎？\n老闆：只要你們幫我做飯，我就告訴你們。',
        errors: '兩個主語的位置：只要我們……，你就……（「就」放在第二個主語後）。\n*只要我們幫你，就你告訴我們。',
        questions: '老闆需要什麼？你們怎麼知道的？\n誰的條件比較好？'
      }
    },
    {
      id: 'L5',
      title: '最後一艘船',
      type: 'strategy',
      time: 90,
      story: '你們知道港口在哪裡了！可是時間不多，最後一艘船三點就要走了。',
      task: '請把資訊告訴組員，選一個最好的方法去港口。',
      showPattern: false,
      pattern: '',
      example: '',
      hint: '只要我們……，就可以……以前到港口。',
      vocab: ['公車', '計程車', '走路'],
      maxPick: 1,
      items: [
        { id: 'walk', emoji: '🚶', name: '走路' },
        { id: 'bus', emoji: '🚌', name: '坐公車' },
        { id: 'taxi', emoji: '🚕', name: '坐計程車' },
        { id: 'shortcut', emoji: '🗺️', name: '走小路' }
      ],
      vars: [{ name: 'money', formula: '20*N+40' }],
      cards: [
        { text: '現在兩點二十分。船三點走。' },
        { text: '走路去港口要一個小時。' },
        { text: '坐公車要二十分鐘，一個人十五元。公車兩點半來。' },
        { text: '坐計程車要十分鐘。一輛車兩百元，只能坐四個人。' },
        { text: '我們還有{money}元。' },
        { text: '我們有地圖！走小路去港口只要三十分鐘。', requires: 'map' }
      ],
      extraCards: [],
      reward: { id: 'ticket', emoji: '🎫', name: '船票' },
      vote: true,
      teacherNotes: {
        reference: '本組 {N} 人，有 {money} 元。\n只要坐兩點半的公車，我們就可以三點以前到港口。\n只要走小路，我們就不用花錢。（有地圖的組才知道）',
        errors: '時間詞位置：*我們就可以到港口三點以前 → 三點以前到港口。\n本關不提供句型提示，注意學生是否仍能自行產出完整句型。',
        questions: '為什麼不坐計程車？\n有地圖的組，選擇有什麼不一樣？'
      }
    }
  ]
};
