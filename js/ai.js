// 井字棋規則與不敗 AI(Minimax)
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function checkWinner(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { mark: board[a], line };
    }
  }
  return null;
}

function isFull(board) { return board.every(v => v !== null); }

// 電腦(O)追求最高分,玩家(X)追求最低分;越早獲勝分數越高
function minimax(board, isComputerTurn, depth) {
  const w = checkWinner(board);
  if (w) return w.mark === 'O' ? 10 - depth : depth - 10;
  if (isFull(board)) return 0;

  let best = isComputerTurn ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = isComputerTurn ? 'O' : 'X';
    const score = minimax(board, !isComputerTurn, depth + 1);
    board[i] = null;
    best = isComputerTurn ? Math.max(best, score) : Math.min(best, score);
  }
  return best;
}

// 回傳電腦(O)的最佳落子位置;同分時隨機挑一個,每局才不會都一樣
function bestMove(board) {
  let bestScore = -Infinity, moves = [];
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = 'O';
    const score = minimax(board, false, 1);
    board[i] = null;
    if (score > bestScore) { bestScore = score; moves = [i]; }
    else if (score === bestScore) moves.push(i);
  }
  return moves[Math.floor(Math.random() * moves.length)];
}
