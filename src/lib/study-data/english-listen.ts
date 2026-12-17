/**
 * 英语听力的两份数据（听音选图 / 首音辨析）。
 * 从 EnglishListen.tsx 移出：客户端渲染与服务端题库（study-quiz-bank）共用同一份。
 */

export const LISTEN_PICS: { word: string; emoji: string }[] = [
  // 动物
  { word: 'cat', emoji: '🐱' },
  { word: 'dog', emoji: '🐶' },
  { word: 'fish', emoji: '🐟' },
  { word: 'bird', emoji: '🐦' },
  { word: 'pig', emoji: '🐷' },
  { word: 'cow', emoji: '🐮' },
  { word: 'duck', emoji: '🦆' },
  { word: 'rabbit', emoji: '🐰' },
  { word: 'monkey', emoji: '🐵' },
  { word: 'bear', emoji: '🐻' },
  { word: 'tiger', emoji: '🐯' },
  { word: 'panda', emoji: '🐼' },
  { word: 'elephant', emoji: '🐘' },
  { word: 'frog', emoji: '🐸' },
  { word: 'sheep', emoji: '🐑' },
  // 食物
  { word: 'apple', emoji: '🍎' },
  { word: 'banana', emoji: '🍌' },
  { word: 'orange', emoji: '🍊' },
  { word: 'grape', emoji: '🍇' },
  { word: 'egg', emoji: '🥚' },
  { word: 'milk', emoji: '🥛' },
  { word: 'bread', emoji: '🍞' },
  { word: 'cake', emoji: '🍰' },
  { word: 'ice cream', emoji: '🍦' },
  { word: 'candy', emoji: '🍬' },
  // 自然
  { word: 'sun', emoji: '☀️' },
  { word: 'moon', emoji: '🌙' },
  { word: 'star', emoji: '⭐' },
  { word: 'rain', emoji: '🌧️' },
  { word: 'tree', emoji: '🌳' },
  { word: 'flower', emoji: '🌻' },
  // 交通
  { word: 'car', emoji: '🚗' },
  { word: 'bus', emoji: '🚌' },
  { word: 'bike', emoji: '🚲' },
  { word: 'plane', emoji: '✈️' },
  { word: 'boat', emoji: '⛵' },
  { word: 'train', emoji: '🚂' },
  // 生活用品
  { word: 'book', emoji: '📖' },
  { word: 'ball', emoji: '⚽' },
  { word: 'cup', emoji: '🥤' },
  { word: 'hat', emoji: '🎩' },
  { word: 'shoe', emoji: '👟' },
  { word: 'bag', emoji: '🎒' },
  { word: 'pen', emoji: '🖊️' },
  { word: 'clock', emoji: '🕐' },
  { word: 'key', emoji: '🔑' },
  { word: 'door', emoji: '🚪' },
  { word: 'chair', emoji: '🪑' },
  { word: 'bed', emoji: '🛏️' },
  { word: 'house', emoji: '🏠' },
];

export const INITIAL_GROUPS: [string, string, string][][] = [
  [
    ['bat', '🦇', 'b'],
    ['cat', '🐱', 'c'],
    ['hat', '🎩', 'h'],
  ],
  [
    ['pen', '🖊️', 'p'],
    ['hen', '🐔', 'h'],
    ['ten', '🔟', 't'],
  ],
  [
    ['sun', '☀️', 's'],
    ['bun', '🥯', 'b'],
    ['run', '🏃', 'r'],
  ],
  [
    ['dog', '🐶', 'd'],
    ['log', '🪵', 'l'],
    ['frog', '🐸', 'fr'],
  ],
  [
    ['car', '🚗', 'c'],
    ['star', '⭐', 'st'],
    ['jar', '🫙', 'j'],
  ],
  [
    ['book', '📖', 'b'],
    ['cook', '👨‍🍳', 'c'],
    ['hook', '🪝', 'h'],
  ],
  [
    ['cake', '🍰', 'c'],
    ['lake', '🏞️', 'l'],
    ['snake', '🐍', 'sn'],
  ],
  [
    ['bed', '🛏️', 'b'],
    ['red', '🟥', 'r'],
    ['bread', '🍞', 'br'],
  ],
  [
    ['mouse', '🐭', 'm'],
    ['house', '🏠', 'h'],
    ['blouse', '👚', 'bl'],
  ],
  [
    ['ball', '⚽', 'b'],
    ['wall', '🧱', 'w'],
    ['hall', '🏛️', 'h'],
  ],
  [
    ['fish', '🐟', 'f'],
    ['dish', '🍽️', 'd'],
    ['wish', '🌠', 'w'],
  ],
  [
    ['rain', '🌧️', 'r'],
    ['train', '🚂', 'tr'],
    ['chain', '⛓️', 'ch'],
  ],
  [
    ['bee', '🐝', 'b'],
    ['tree', '🌳', 'tr'],
    ['three', '3️⃣', 'th'],
  ],
  [
    ['goat', '🐐', 'g'],
    ['boat', '⛵', 'b'],
    ['coat', '🧥', 'c'],
  ],
  [
    ['moon', '🌙', 'm'],
    ['spoon', '🥄', 'sp'],
    ['balloon', '🎈', 'b'],
  ],
  [
    ['king', '🤴', 'k'],
    ['ring', '💍', 'r'],
    ['wing', '🪽', 'w'],
  ],
  [
    ['box', '📦', 'b'],
    ['fox', '🦊', 'f'],
    ['rocks', '🪨', 'r'],
  ],
  [
    ['cap', '🧢', 'c'],
    ['map', '🗺️', 'm'],
    ['nap', '😴', 'n'],
  ],
  [
    ['light', '💡', 'l'],
    ['kite', '🪁', 'k'],
    ['night', '🌃', 'n'],
  ],
  [
    ['duck', '🦆', 'd'],
    ['truck', '🚚', 'tr'],
    ['sock', '🧦', 's'],
  ],
];
