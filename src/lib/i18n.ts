export type Lang = "en" | "ja";

export const SITE_TITLE = "i am (not) a robot";
/** ≤ 200 chars — X / social cards */
export const SITE_DESCRIPTION =
  "Familiar CAPTCHAs, scored the way invisible bot detection scores you: not by your answers, but by how you move. Try to pass as a robot. Your tremor will give you away.";

const en = {
  lead: "Prove you are a robot.",
  rule: "Your answers don’t matter. How you move does.",
  sub: "5 checks · about 2 minutes",
  checkbox: "I am a robot",
  privacy: "Nothing leaves your device",
  start: "Tick the box to begin",
  about: "About",
  close: "Close",
  langLabel: "日本語",
  head: "Prove you are a robot",
  step: (i: number, n: number) => `${i} / ${n}`,
  verify: "VERIFY",
  skip: "SKIP",
  correct: "Correct",
  wrong: "Please try again.",
  checking: "Verifying…",
  cbNext: "Further verification required.",

  gridTitle: (what: string) => `Select all images with ${what}`,
  gridHint: "Click verify once there are none left.",
  things: { light: "traffic lights", bike: "bicycles", car: "cars" } as Record<string, string>,

  textTitle: "Type the characters you see",
  textHint: "Not case sensitive.",

  slideTitle: "Slide to complete the puzzle",
  slideHint: "Drag the slider to fit the piece.",

  rotTitle: "Rotate the image upright",
  rotHint: "Drag the slider until it stands straight.",

  // the reveal
  judging: "Calculating your score…",
  scoreLabel: "YOUR SCORE",
  human: "Very likely a human",
  bot: "Very likely a robot",
  denied: "Access denied.",
  welcome: "Access granted. Welcome, robot.",
  scoreNote: "Invisible bot detection rates every visit from 0.0 (robot) to 1.0 (human). This is how it would rate you.",
  watched: "We were watching the whole time.",
  stats: (moves: number, hes: number, pause: string) => `${moves.toLocaleString()} movements recorded · ${hes} hesitations · ${pause} s average pause`,
  portrait: "Your noise. Every line is your hand, replayed.",
  tellsTitle: "What gave you away",
  names: ["Checkbox", "Image grid", "Characters", "Slider", "Rotation"],
  tCheckbox: (px: string, ms: string) => `Hit ${px} px off-centre, held ${ms} ms`,
  tGrid: (ms: string, cv: string) => `Waited ${ms} ms, then tapped with ${cv}% uneven rhythm`,
  tText: (ms: string) => `Keystrokes wobbled by ±${ms} ms`,
  tSlide: (px: string, n: number) => `Stopped ${px} px off, changed direction ${n}×`,
  tRot: (deg: string, n: number) => `Stopped ${deg}° off, corrected ${n}×`,
  skipped: "Skipped",
  replay: "REPLAY",
  cert: "CERTIFICATE",
  save: "SAVE",
  certTitle: "CERTIFICATE OF NON-ROBOT",
  certTitleBot: "CERTIFICATE OF ROBOT",
  stampHuman: "HUMAN DETECTED",
  stampBot: "ROBOT VERIFIED",
  fig: "Fig. 1 — Your noise, as recorded",
  certBody: "The bearer attempted to pass as a robot and was identified by the following human noise:",
  share: "SHARE",
  again: "TRY AGAIN",
  copied: "COPIED",
  shareText: (s: string) => `My bot-detection score: ${s}. I tried to pass as a robot.`,

  aboutTitle: "About the work",
  statement: [
    "We tick “I’m not a robot” every day. But the checkbox is mostly theatre. Behind it, bot detection watches how we move: the path of the cursor, the pause before a click, the rhythm of our keys. Increasingly it needs no puzzle at all and scores every visit, invisibly, from 0.0 to 1.0.",
    "i am (not) a robot hands you the familiar puzzles and asks you to pass as a robot. The answers are easy. What is scored is everything else: the tremor, the hesitation, the overshoot, the uneven beat.",
    "Trying to act like a machine is the most human thing you can do here. The noise you cannot erase is what the system reads as you.",
  ],
  credits: "Everything is measured in your browser. Nothing is recorded on a server or sent anywhere; key values are never stored, only their timing. Not affiliated with any CAPTCHA provider.",
};

type Dict = typeof en;

const ja: Dict = {
  lead: "ロボットであることを証明してください。",
  rule: "答えは関係ありません。見ているのは、あなたの動き方です。",
  sub: "5つの確認・約2分",
  checkbox: "私はロボットです",
  privacy: "データは端末の外に出ません",
  start: "チェックして開始",
  about: "作品について",
  close: "閉じる",
  langLabel: "English",
  head: "ロボットであることを証明してください",
  step: (i, n) => `${i} / ${n}`,
  verify: "確認",
  skip: "スキップ",
  correct: "正解",
  wrong: "もう一度お試しください。",
  checking: "確認中…",
  cbNext: "追加の確認が必要です。",

  gridTitle: (what) => `${what}の画像をすべて選択してください`,
  gridHint: "なくなったら「確認」を押してください。",
  things: { light: "信号機", bike: "自転車", car: "車" },

  textTitle: "表示されている文字を入力してください",
  textHint: "大文字・小文字は区別しません。",

  slideTitle: "スライドしてパズルを完成させてください",
  slideHint: "スライダーを動かしてピースをはめてください。",

  rotTitle: "画像をまっすぐに回転させてください",
  rotHint: "まっすぐ立つまでスライダーを動かしてください。",

  judging: "スコアを計算しています…",
  scoreLabel: "あなたのスコア",
  human: "人間の可能性が非常に高い",
  bot: "ロボットの可能性が非常に高い",
  denied: "アクセスは拒否されました。",
  welcome: "アクセスを許可します。ようこそ、ロボット。",
  scoreNote: "見えないボット検出は、すべての訪問を0.0(ロボット)〜1.0(人間)で採点しています。これがあなたの点数です。",
  watched: "私たちは、ずっと見ていました。",
  stats: (moves, hes, pause) => `記録した動き ${moves.toLocaleString()} 回・ためらい ${hes} 回・平均 ${pause} 秒の停止`,
  portrait: "あなたのノイズ。すべての線は、あなたの手の再生です。",
  tellsTitle: "人間だとバレた理由",
  names: ["チェックボックス", "画像の選択", "文字入力", "スライダー", "回転"],
  tCheckbox: (px, ms) => `中心から ${px} px ずれ、${ms} ms 押し続けた`,
  tGrid: (ms, cv) => `${ms} ms 迷ってから、${cv}% ばらついたリズムで選んだ`,
  tText: (ms) => `キー入力の間隔が ±${ms} ms ぶれた`,
  tSlide: (px, n) => `${px} px ずれて止まり、${n} 回向きを変えた`,
  tRot: (deg, n) => `${deg}° ずれて止まり、${n} 回修正した`,
  skipped: "スキップ",
  replay: "再生",
  cert: "証明書",
  save: "保存",
  certTitle: "非ロボット証明書",
  certTitleBot: "ロボット証明書",
  stampHuman: "人間を検出",
  stampBot: "ロボットと認定",
  fig: "図1 記録されたあなたのノイズ",
  certBody: "本証明書の所持者はロボットとして通過を試みたが、以下の人間のノイズにより識別された。",
  share: "シェア",
  again: "もう一度",
  copied: "コピーしました",
  shareText: (s) => `私のボット判定スコアは ${s}。ロボットのフリをしてみた。`,

  aboutTitle: "作品について",
  statement: [
    "私たちは毎日のように「私はロボットではありません」にチェックを入れています。しかしそのチェックボックスは、半ば演出にすぎません。その裏でボット検出は、カーソルの軌跡、クリック前の間、キーを打つリズムといった、私たちの動き方を見ています。最近ではパズルさえ出さずに、すべての訪問を0.0から1.0で、見えないまま採点しています。",
    "『i am (not) a robot』は、見慣れたパズルを差し出し、ロボットのフリをして通過するよう求めます。答えは簡単です。採点されるのは、それ以外のすべてです。震え、ためらい、行き過ぎ、不揃いなリズム。",
    "機械のように振る舞おうとすることこそが、ここで最も人間らしい行為です。消せないノイズこそ、システムがあなたとして読み取っているものなのです。",
  ],
  credits: "計測はすべてブラウザ内で行います。サーバーへの記録や送信は一切しません。キー入力は内容を保存せず、タイミングだけを使います。特定のCAPTCHAサービスとは関係ありません。",
};

export const DICT: Record<Lang, Dict> = { en, ja };
export type T = Dict;
