export type Lang = "en" | "ja";

export const SITE_TITLE = "I am a robot";
/** ≤ 200 chars — X / social cards */
export const SITE_DESCRIPTION =
  "A reverse CAPTCHA. Bot detection treats tremor, hesitation and bias as proof of being human. Here you pass only if you can erase that noise. Prove you are a machine.";

const en = {
  lead: "Prove you are a machine.",
  sub: "A reverse CAPTCHA in 6 tests · about 3 minutes",
  checkbox: "I am a robot",
  privacy: "Nothing leaves your device",
  start: "Tick the box to begin",
  about: "About",
  close: "Close",
  langLabel: "日本語",
  proveHead: "Prove you are a machine",
  step: (i: number, n: number) => `TEST ${i} / ${n}`,
  verify: "VERIFY",
  next: "NEXT",
  retry: "TRY AGAIN",
  skip: "SKIP",
  results: "SEE RESULT",
  machine: "MACHINE",
  humanNoise: "Human noise detected",
  passed: "Machine confirmed",
  checking: "Verifying…",

  // 0 — the checkbox itself
  cbTitle: "The checkbox",
  cbVerdict: "Further verification required.",
  cbOffset: (px: string) => `You hit the box ${px} px off-centre.`,
  cbHesitate: (ms: string) => `Your finger stayed down for ${ms} ms.`,
  cbPath: (pct: string) => `Your cursor wandered: ${pct}% longer than a straight path.`,
  cbMachine: "A machine clicks the exact centre, instantly.",

  // 1 — line
  lineTitle: "Draw a perfectly straight line",
  lineHint: "Drag from ● to ■ at a constant speed.",
  lineMiss: "You did not reach the ■. Try again.",
  lineDev: (px: string) => `Tremor: you drifted ${px} px from the line on average.`,
  lineSpeed: (pct: string) => `Your speed fluctuated by ${pct}%.`,
  lineView: "Your path, deviation magnified ×10",

  // 2 — random digits
  rndTitle: "Type 24 random digits",
  rndHint: "Be as unpredictable as you can.",
  rndRepeats: (you: number, exp: string) => `Same digit twice in a row: ${you} times (random ≈ ${exp}).`,
  rndSteps: (you: number, exp: string) => `Neighbouring digits (like 4→5): ${you} times (random ≈ ${exp}).`,
  rndFav: (d: string, n: number) => `Your favourite digit was ${d} (${n}×).`,
  rndRank: (pct: string) => `${pct}% of 2,000 machine-generated sequences looked less random than yours.`,
  rndNote: "Humans avoid repeats and patterns, which is itself a pattern.",

  // 3 — rhythm
  rhyTitle: "Keep a perfect beat",
  rhyHint: "Listen to 4 beats, then keep tapping at exactly the same pace, 16 times.",
  rhyStart: "START",
  rhyListen: "Listen…",
  rhyGo: "Now you. Keep going.",
  rhyLeft: (n: number) => `${n} taps left`,
  rhySd: (ms: string) => `Your taps wobbled by ±${ms} ms.`,
  rhyDrift: (ms: string, dir: string) => `You drifted ${ms} ms ${dir} per beat.`,
  rhyFaster: "faster",
  rhySlower: "slower",
  rhyView: "Each bar is one of your intervals. The line is 500 ms.",
  rhySound: "Sound on helps",

  // 4 — signature
  sigTitle: "Sign twice. Identically.",
  sigFirst: "Sign here.",
  sigSecond: "Now sign again, exactly the same.",
  sigShort: "Too short. Sign properly.",
  sigClear: "CLEAR",
  sigIoU: (pct: string) => `Your two signatures overlap by ${pct}%.`,
  sigTime: (a: string, b: string) => `They took ${a} s and ${b} s.`,
  sigView: "Blue: first · Red: second",

  // 5 — panda
  pndTitle: "Select all squares with a panda",
  pndHint: "They are there. Look closely.",
  pndScore: (hit: number, n: number) => `You found ${hit} of ${n} pandas.`,
  pndWrong: (n: number) => `You selected ${n} ${n === 1 ? "square" : "squares"} with no panda.`,
  pndReveal: "What a machine sees: each panda is written into the last bit of every pixel, a change of 1/255. Reading that bit reveals it.",
  pndNote: "Invisible to you. Obvious to a filter.",

  // result
  resHuman: "HUMAN DETECTED",
  resDenied: "Access denied.",
  resMachine: "MACHINE VERIFIED",
  resWelcome: "Welcome, fellow machine.",
  resYouAre: (pct: string) => `You are ${pct}% machine.`,
  resNoise: "Bot detection reads tremor, hesitation and bias as proof of being human. That is the noise you could not erase.",
  share: "SHARE",
  save: "SAVE IMAGE",
  again: "TRY AGAIN",
  copied: "Copied",
  shareText: (pct: string) => `I am ${pct}% machine. Prove you are a robot:`,
  certTitle: "CERTIFICATE OF NON-MACHINE",
  certTitleMachine: "CERTIFICATE OF MACHINE",

  names: ["Checkbox", "Straight line", "Random digits", "Steady beat", "Signature", "Hidden pandas"],
  begin: "BEGIN VERIFICATION",
  serial: "No.",
  aboutTitle: "About the work",
  statement: [
    "Every day we tick a box that says “I am not a robot.” Behind it, bot detection quietly watches how we move: the tremor in a cursor, the hesitation before a click, the bias in our choices. In its eyes, being human means being noisy.",
    "I am a robot turns the test around. You pass only if you can erase that noise: draw a line without tremor, type numbers without habits, keep time without drift, sign without variation, and see what only a machine can see.",
    "The tests feel almost possible. That gap is the work: the small, stubborn noise that machines use to sort us, and that we cannot switch off.",
  ],
  credits: "All measurements happen in your browser. Nothing is recorded or sent. Not affiliated with any CAPTCHA provider.",
};

type Dict = typeof en;

const ja: Dict = {
  lead: "あなたが機械であることを証明してください。",
  sub: "6つの試験でできた逆CAPTCHA・約3分",
  checkbox: "私はロボットです",
  privacy: "データは端末の外に出ません",
  start: "チェックして開始",
  about: "作品について",
  close: "閉じる",
  langLabel: "English",
  proveHead: "機械であることを証明してください",
  step: (i, n) => `試験 ${i} / ${n}`,
  verify: "確認",
  next: "次へ",
  retry: "もう一度",
  skip: "スキップ",
  results: "結果を見る",
  machine: "機械度",
  humanNoise: "人間のノイズを検出",
  passed: "機械と確認されました",
  checking: "確認中…",

  cbTitle: "チェックボックス",
  cbVerdict: "追加の確認が必要です。",
  cbOffset: (px) => `ボックスの中心から ${px} px ずれていました。`,
  cbHesitate: (ms) => `指が ${ms} ms 触れたままでした。`,
  cbPath: (pct) => `カーソルが寄り道しました(直線より ${pct}% 長い)。`,
  cbMachine: "機械は中心を、迷わず押します。",

  lineTitle: "完全にまっすぐな線を引く",
  lineHint: "● から ■ まで、一定の速さでなぞってください。",
  lineMiss: "■ まで届きませんでした。もう一度。",
  lineDev: (px) => `手の震え:線から平均 ${px} px ずれました。`,
  lineSpeed: (pct) => `速さが ${pct}% ゆらぎました。`,
  lineView: "あなたの軌跡(ずれを10倍に拡大)",

  rndTitle: "でたらめな数字を24個入力",
  rndHint: "できるだけ予測できないように。",
  rndRepeats: (you, exp) => `同じ数字の連続:${you} 回(ランダムなら約 ${exp} 回)`,
  rndSteps: (you, exp) => `隣り合う数字(4→5 など):${you} 回(ランダムなら約 ${exp} 回)`,
  rndFav: (d, n) => `お気に入りの数字は ${d}(${n} 回)`,
  rndRank: (pct) => `機械が生成した2,000通りの列のうち、あなたよりランダムらしくなかったのは ${pct}%。`,
  rndNote: "人間は連続やパターンを避けます。それ自体がパターンです。",

  rhyTitle: "完璧なリズムを刻む",
  rhyHint: "4拍聞いたら、同じ速さのまま16回タップし続けてください。",
  rhyStart: "スタート",
  rhyListen: "聞いて…",
  rhyGo: "あなたの番です。続けて。",
  rhyLeft: (n) => `残り ${n} 回`,
  rhySd: (ms) => `タップが ±${ms} ms ぶれました。`,
  rhyDrift: (ms, dir) => `1拍あたり ${ms} ms ${dir}なりました。`,
  rhyFaster: "速く",
  rhySlower: "遅く",
  rhyView: "棒はあなたの間隔、線は500 ms です。",
  rhySound: "音ありがおすすめ",

  sigTitle: "2回、まったく同じサインを。",
  sigFirst: "ここにサインしてください。",
  sigSecond: "もう一度、まったく同じように。",
  sigShort: "短すぎます。ちゃんとサインしてください。",
  sigClear: "消す",
  sigIoU: (pct) => `2つのサインの重なりは ${pct}%。`,
  sigTime: (a, b) => `かかった時間は ${a} 秒と ${b} 秒。`,
  sigView: "青:1回目・赤:2回目",

  pndTitle: "パンダのいるマスをすべて選択",
  pndHint: "確かにいます。よく見て。",
  pndScore: (hit, n) => `${n} 匹のうち ${hit} 匹を見つけました。`,
  pndWrong: (n) => `パンダのいないマスを ${n} 個選びました。`,
  pndReveal: "機械に見えているもの:パンダは各画素の最下位ビット(1/255 の差)に書き込まれています。そのビットを読むと浮かび上がります。",
  pndNote: "あなたには見えず、フィルターには明らか。",

  resHuman: "人間を検出",
  resDenied: "アクセスは拒否されました。",
  resMachine: "機械と認定",
  resWelcome: "ようこそ、同胞よ。",
  resYouAre: (pct) => `あなたは ${pct}% 機械です。`,
  resNoise: "ボット検出は、震え・ためらい・偏りを人間の証拠として読み取ります。それが、あなたが消せなかったノイズです。",
  share: "シェア",
  save: "画像を保存",
  again: "もう一度",
  copied: "コピーしました",
  shareText: (pct) => `私は ${pct}% 機械でした。あなたはロボットであることを証明できる?`,
  certTitle: "非機械証明書",
  certTitleMachine: "機械証明書",

  names: ["チェックボックス", "まっすぐな線", "でたらめな数字", "一定のリズム", "同じサイン", "隠れたパンダ"],
  begin: "確認を始める",
  serial: "No.",
  aboutTitle: "作品について",
  statement: [
    "私たちは毎日のように「私はロボットではありません」にチェックを入れています。その裏でボット検出は、カーソルの震え、クリック前のためらい、選択の偏りといった、私たちの動き方を見ています。機械にとって、人間であるとはノイズを含んでいることです。",
    "『I am a robot』は、その試験を反転させます。合格できるのは、そのノイズを消せた人だけです。震えのない線、癖のない数字、ずれないリズム、ゆらがないサイン、そしてフィルターにしか見えないものを見ること。",
    "どの試験も、できそうでできません。その隙間がこの作品です。機械が私たちを選別するのに使う、小さくてしぶといノイズ。私たちはそれを止めることができません。",
  ],
  credits: "計測はすべてブラウザ内で行われ、何も記録・送信されません。特定のCAPTCHAサービスとは関係ありません。",
};

export const DICT: Record<Lang, Dict> = { en, ja };
export type T = Dict;
