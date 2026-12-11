// 게임 캔버스에 그리는 PNG를 data URI로 묶어 js/asset_embed.js를 다시 만든다.
//   node tools/embed_assets.mjs
// 왜: index.html을 file:// 로 열면 브라우저가 PNG 파일을 '다른 출처'로 취급해, 그 그림을 그린 캔버스가
// 오염(taint)된다. 오염된 캔버스는 WebGL 텍스처로 올릴 수 없어 화면 후처리 셰이더(js/post.js)가 꺼진다.
// data URI로 불러온 그림은 오염시키지 않는다. 스프라이트 시트 PNG를 바꾸면 이 스크립트를 다시 실행할 것.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 게임 캔버스(#game)에 그려지는 그림만. HUD 캔버스용 UI 조각은 셰이더를 거치지 않으므로 넣지 않는다
// 연호 · 병사 — tools/build_sprite_sheets.py가 asset/player_v3.png · asset/enemy.png로 만든다
const FILES = ['asset/player_sheet.png', 'asset/enemy_sheet.png'];

const lines = FILES.map((f) => {
  const b64 = fs.readFileSync(path.join(root, f)).toString('base64');
  return `  ${JSON.stringify(f)}: 'data:image/png;base64,${b64}',`;
});
const out = `'use strict';
// 자동 생성 파일 — 손으로 고치지 말고 \`node tools/embed_assets.mjs\`로 다시 만든다.
// file:// 로 열어도 게임 캔버스가 오염되지 않도록 PNG를 data URI로 넣어 둔다 (js/post.js 셰이더가 화면을 읽을 수 있게)
const ASSET_EMBED = {
${lines.join('\n')}
};
`;
fs.writeFileSync(path.join(root, 'js/asset_embed.js'), out);
console.log('js/asset_embed.js', (out.length / 1024).toFixed(0) + ' KB', FILES.length + ' files');
