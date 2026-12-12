// 1단계: 경기 정보·명단으로 match.json을 만들고, 풀영상을 받아 킥오프를 찾을 접촉 시트를 만든다.
// 사용: node scripts/ai-actions/prepare.mjs <match_id>
// 그다음 match.json의 TODO(상의 색·전후반 시작/끝 초·전반 공격 방향)를 채운다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';

import { matchIdArg, workDir } from './common.mjs';

const matchId = matchIdArg();
const prisma = new PrismaClient();
const m = await prisma.match.findUnique({
  where: { match_id: matchId },
  include: { home_team: true, away_team: true },
});
if (!m) throw new Error(`경기 ${matchId} 없음`);
if (!m.full_video_url)
  throw new Error(`경기 ${matchId}에 풀영상 주소(full_video_url) 없음`);
const existing = await prisma.matchAction.groupBy({
  by: ['source'],
  where: { match_id: matchId },
  _count: true,
});
const stats = await prisma.playerMatchStats.findMany({
  where: { match_id: matchId },
  include: { player: true },
});
await prisma.$disconnect();

const dir = workDir(matchId);
fs.mkdirSync(dir, { recursive: true });
const cfgPath = path.join(dir, 'match.json');
const label = (t) => t.team_name.replace(/^FC\s*/, '').replace(/\s+/g, '');
const cfg = {
  match_id: matchId,
  video_url: m.full_video_url,
  model: 'gpt-6.3-astra',
  prompt_version: 'v1',
  fps: 2,
  height: 720,
  chunk_sec: 90,
  parallel: 4,
  home: {
    team_id: m.home_team_id,
    label: label(m.home_team),
    kit: 'TODO 상의 색',
  },
  away: {
    team_id: m.away_team_id,
    label: label(m.away_team),
    kit: 'TODO 상의 색',
  },
  roster: stats.map((s) => ({
    player_id: s.player_id,
    team_id: s.team_id,
    name: s.player.name,
    number: s.player.jersey_number,
    position: s.position,
  })),
  // 영상 기준 초. 전반 킥오프~전반 종료, 후반 킥오프~경기 종료(승부차기 제외)
  periods: [
    { period: 1, start: 'TODO', end: 'TODO' },
    { period: 2, start: 'TODO', end: 'TODO' },
  ],
  // 전반에 홈팀이 화면 오른쪽(x=40) 골대를 향해 공격하면 true
  home_attacks_right_first: 'TODO',
  db_is_sides_swapped: m.is_sides_swapped,
};
if (fs.existsSync(cfgPath)) {
  console.log(`${cfgPath} 이미 있음 — 덮어쓰지 않음`);
} else {
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2));
  console.log(`작성: ${cfgPath}`);
}
if (existing.length) console.log('주의: 이미 액션 기록이 있음', existing);
if (cfg.roster.some((r) => r.number == null))
  console.log('주의: 등번호 없는 선수 있음');

const video = path.join(dir, 'full.mp4');
if (!fs.existsSync(video)) {
  execFileSync(
    'yt-dlp',
    [
      '--no-update',
      '-f',
      'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720]',
      '--merge-output-format',
      'mp4',
      '-o',
      video,
      m.full_video_url,
    ],
    { stdio: 'inherit' }
  );
}
// 10초마다 한 장, 5x6 = 5분짜리 접촉 시트
const sheets = path.join(dir, 'sheets');
fs.mkdirSync(sheets, { recursive: true });
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  video,
  '-vf',
  'fps=1/10,scale=320:-1,tile=5x6',
  path.join(sheets, 'sheet_%02d.jpg'),
]);
console.log(
  `접촉 시트: ${sheets} (시트 n번 = 영상 (n-1)*300초부터, 칸마다 10초)`
);
