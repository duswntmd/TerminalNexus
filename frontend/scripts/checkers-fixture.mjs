// 서버 체커 규칙(CheckersRules.java)이 화면 규칙(engine.js)과 같은지 대조할 기보 만들기.
// 정해진 씨앗으로 무작위 대국을 두고, 수마다 둘 수 있는 수 목록을 적어 둔다.
// node frontend/scripts/checkers-fixture.mjs > src/test/resources/checkers/games.json
import { newGame, legalMoves, playMove } from '../src/pages/play/checkers/engine.js';

let seed = 20261219;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const key = (m) => `${m.from}:${m.path.join(',')}`;
const games = [];
for (let g = 0; g < 40; g++) {
  let game = newGame();
  const plies = [];
  while (game.status === 'PLAYING' && plies.length < 200) {
    const legal = legalMoves(game.board, game.turn);
    const m = legal[Math.floor(rand() * legal.length)];
    plies.push({ legal: legal.map(key).sort(), move: { from: m.from, path: m.path } });
    game = playMove(game, m);
  }
  games.push({ plies, status: game.status, winner: game.winner, reason: game.reason });
}
process.stdout.write(JSON.stringify(games));
