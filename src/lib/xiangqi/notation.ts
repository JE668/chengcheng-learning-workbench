import { at, PIECE_NAMES, ROWS, type Board, type Move, type PieceType, type Side } from './board';

/**
 * 中国象棋记谱（中文记谱法）。
 *
 * 关键约定，课程里会被反复问到，所以写在最上面：
 *  · 红方用汉字 一~九，黑方用数字 1~9；
 *  · 红方的「一路」在棋手自己右手边 = 屏幕最右列 c=8；黑方相反，一路 = c=0；
 *  · 平 = 同一行左右走，记目标路数；
 *  · 进/退：车、炮、兵、帅记「走了几格」，马、相、仕记「落在哪一路」；
 *  · 同一路上有两个同种棋子时，用「前/后」代替路数，如「前车进一」。
 */

const RED_DIGITS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const BLACK_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function fileNumber(side: Side, c: number): number {
  return side === 'red' ? 9 - c : c + 1;
}

export function fileText(side: Side, c: number): string {
  const n = fileNumber(side, c);
  return side === 'red' ? RED_DIGITS[n - 1] : BLACK_DIGITS[n - 1];
}

export function countText(side: Side, n: number): string {
  const idx = Math.min(Math.max(n, 1), 9) - 1;
  return side === 'red' ? RED_DIGITS[idx] : BLACK_DIGITS[idx];
}

/** 马、相、仕只记落点路数；其余记走几格。 */
function recordsTarget(type: PieceType): boolean {
  return type === 'N' || type === 'B' || type === 'A';
}

/** 同一路上同种棋子的排序：红方越靠上（r 小）越「前」，黑方越靠下（r 大）越「前」。 */
function orderedOnFile(b: Board, side: Side, type: PieceType, c: number): number[] {
  const rows: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    const sq = b[r][c];
    if (sq && sq.side === side && sq.type === type) rows.push(r);
  }
  rows.sort((x, y) => (side === 'red' ? x - y : y - x));
  return rows;
}

/**
 * 把一步棋写成记谱字符串。
 * 返回的是「走这一步之前的盘面」对应的记谱，所以必须在落子前调用。
 */
export function moveToNotation(b: Board, m: Move): string {
  const piece = at(b, m.from);
  if (!piece) return '';
  const { side, type } = piece;
  const name = PIECE_NAMES[side][type];
  const peers = orderedOnFile(b, side, type, m.from.c);
  let head: string;
  if (peers.length >= 2 && (type === 'R' || type === 'C' || type === 'P' || type === 'N')) {
    const idx = peers.indexOf(m.from.r);
    const tag =
      peers.length === 2
        ? idx === 0
          ? '前'
          : '后'
        : idx === 0
          ? '前'
          : idx === peers.length - 1
            ? '后'
            : '中';
    head = tag + name;
  } else {
    head = name + fileText(side, m.from.c);
  }
  if (m.from.r === m.to.r) return head + '平' + fileText(side, m.to.c);
  const forward = side === 'red' ? m.to.r < m.from.r : m.to.r > m.from.r;
  const dir = forward ? '进' : '退';
  if (recordsTarget(type)) return head + dir + fileText(side, m.to.c);
  return head + dir + countText(side, Math.abs(m.to.r - m.from.r));
}

/** 依次走完一串着法，返回每步的记谱（第 i 条对应走第 i 步之前的盘面）。 */
export function notationList(
  start: Board,
  moves: Move[],
  apply: (b: Board, m: Move) => Board
): string[] {
  const out: string[] = [];
  let cur = start;
  for (const m of moves) {
    out.push(moveToNotation(cur, m));
    cur = apply(cur, m);
  }
  return out;
}

/** 记谱里那一串数字/汉字对应的路数，用于「按谱走」时的提示。 */
export function describeMove(b: Board, m: Move): string {
  const piece = at(b, m.from);
  if (!piece) return '';
  const name = PIECE_NAMES[piece.side][piece.type];
  const fromText = fileText(piece.side, m.from.c);
  const toText = fileText(piece.side, m.to.c);
  const steps = Math.abs(m.to.r - m.from.r);
  const verb = m.from.r === m.to.r ? '平移到' : '走到';
  const tail = m.from.r === m.to.r ? toText + ' 路' : toText + ' 路（' + steps + ' 格）';
  return name + ' 在 ' + fromText + ' 路，' + verb + ' ' + tail;
}
