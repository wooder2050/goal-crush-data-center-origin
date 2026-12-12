// 3단계: 조각별 AI 결과를 합쳐 match_actions에 source=AI로 넣는다. 기본은 미리 보기(쓰기 없음).
// 사용: node scripts/ai-actions/import.mjs <match_id> [--apply] [--replace-ai]
//   --apply       실제로 DB에 쓴다(실행 기록 1건 + 액션)
//   --replace-ai  이 경기의 기존 AI 기록(액션·실행 기록)을 지우고 새로 넣는다. 직접 기록은 건드리지 않음
// 직접 기록이 있는 경기에도 넣을 수 있다(출처별로 따로 저장 — 통계·평점은 직접 기록 기준, 화면에서 나란히 비교).
import fs from 'node:fs';
import path from 'node:path';

import { PrismaClient } from '@prisma/client';

import { chunks, matchIdArg, readConfig, workDir } from './common.mjs';

const TYPES = new Set([
  'PASS',
  'CROSS',
  'KICK_IN',
  'CORNER_KICK',
  'FREE_KICK',
  'GOAL_KICK',
  'SHOT',
  'DRIBBLE',
  'RECEIVE',
  'TACKLE',
  'INTERCEPTION',
  'CLEARANCE',
  'FOUL',
  'KEEPER_SAVE',
  'KEEPER_CLAIM',
  'KEEPER_PUNCH',
  'KEEPER_THROW',
  'PENALTY_KICK',
  'BAD_TOUCH',
  'CARD',
]);
const RESULTS = new Set([
  'SUCCESS',
  'FAIL',
  'OFFSIDE',
  'OWN_GOAL',
  'YELLOW_CARD',
  'RED_CARD',
  'GOAL',
]);
const PARTS = new Set(['FOOT', 'HEAD', 'OTHER']);
const SET_PIECES = new Set([
  'KICK_IN',
  'CORNER_KICK',
  'FREE_KICK',
  'GOAL_KICK',
  'PENALTY_KICK',
]);
const DRIBBLE_MIN = 5; // 드리블은 5m(좌표 5) 이상 몰고 가서 성공한 것만 남김 — 직접 기록 방식

const matchId = matchIdArg();
const apply = process.argv.includes('--apply');
const replaceAi = process.argv.includes('--replace-ai');
const cfg = readConfig(matchId);
const out = path.join(workDir(matchId), 'out');
const progress = fs
  .readFileSync(path.join(out, 'progress.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse);
const tokens = Object.values(
  Object.fromEntries(progress.map((p) => [p.idx, p.tokens || 0]))
).reduce((a, b) => a + b, 0);

const num = (v) =>
  v === null || v === undefined || v === '' || Number.isNaN(Number(v))
    ? null
    : Number(v);
const clamp = (v, hi) => (v === null ? null : Math.min(hi, Math.max(0, v)));
const byTeamNum = new Map(
  cfg.roster.map((r) => [`${r.team_id}:${r.number}`, r])
);
const byName = new Map(cfg.roster.map((r) => [r.name, r]));
const skipped = {
  unknown_player: 0,
  bad_type: 0,
  short_dribble: 0,
  failed_dribble: 0,
};
const rows = [];
const list = chunks(cfg);
const missing = list.filter(
  (c) => !fs.existsSync(path.join(out, `out_${c.idx}.json`))
);
if (missing.length)
  throw new Error(
    `결과 없는 조각: ${missing.map((c) => c.idx).join(',')} — run.mjs 다시 실행`
  );
const periodStart = Object.fromEntries(
  cfg.periods.map((p) => [p.period, p.start])
);

for (const c of list) {
  const s = fs.readFileSync(path.join(out, `out_${c.idx}.json`), 'utf8');
  const i = s.indexOf('['),
    j = s.lastIndexOf(']');
  const arr = i >= 0 ? JSON.parse(s.slice(i, j + 1)) : [];
  for (const a of arr) {
    if (!a || typeof a !== 'object') continue;
    const type = String(a.action_type || '').toUpperCase();
    let result = String(a.result || '').toUpperCase();
    if (!TYPES.has(type) || !RESULTS.has(result)) {
      skipped.bad_type++;
      continue;
    }
    const teamId = String(a.team || '').includes(cfg.home.label)
      ? cfg.home.team_id
      : String(a.team || '').includes(cfg.away.label)
        ? cfg.away.team_id
        : null;
    const p =
      (teamId && byTeamNum.get(`${teamId}:${num(a.number)}`)) ||
      byName.get(a.player);
    if (!p) {
      skipped.unknown_player++;
      continue;
    }
    const sx = clamp(num(a.start_x), 40),
      sy = clamp(num(a.start_y), 20);
    const ex = clamp(num(a.end_x), 40),
      ey = clamp(num(a.end_y), 20);
    if (type === 'DRIBBLE') {
      if (result !== 'SUCCESS') {
        skipped.failed_dribble++;
        continue;
      }
      if (
        sx === null ||
        ex === null ||
        Math.hypot(ex - sx, (ey ?? sy ?? 0) - (sy ?? 0)) < DRIBBLE_MIN
      ) {
        skipped.short_dribble++;
        continue;
      }
    }
    rows.push({
      period_id: c.period,
      // 실제 경기 시간(그 구간 킥오프부터 초)
      time_seconds:
        Math.round((c.start - periodStart[c.period] + (num(a.t) ?? 0)) * 10) /
        10,
      player_id: p.player_id,
      team_id: p.team_id,
      action_type: type,
      result,
      body_part: PARTS.has(String(a.body_part || '').toUpperCase())
        ? String(a.body_part).toUpperCase()
        : null,
      start_x: sx ?? 20,
      start_y: sy ?? 10,
      end_x: ex,
      end_y: ey,
      is_set_piece: SET_PIECES.has(type),
      description:
        num(a.confidence) !== null ? `AI 확신도 ${num(a.confidence)}` : null,
    });
  }
}
rows.sort(
  (a, b) => a.period_id - b.period_id || a.time_seconds - b.time_seconds
);
const counter = {};
for (const r of rows)
  r.action_index = counter[r.period_id] = (counter[r.period_id] || 0) + 1;

const summary = {};
for (const r of rows)
  summary[r.action_type] = (summary[r.action_type] || 0) + 1;
const goals = rows
  .filter((r) => r.result === 'GOAL' || r.result === 'OWN_GOAL')
  .map(
    (r) =>
      `${r.period_id}H ${Math.floor(r.time_seconds / 60)}분 ${cfg.roster.find((p) => p.player_id === r.player_id).name}${r.result === 'OWN_GOAL' ? '(자책)' : ''}`
  );
console.log({
  match_id: matchId,
  actions: rows.length,
  tokens,
  skipped,
  summary,
  goals,
});

const prisma = new PrismaClient();
const m = await prisma.match.findUnique({
  where: { match_id: matchId },
  select: { home_score: true, away_score: true, is_sides_swapped: true },
});
console.log(`DB 점수 ${m.home_score}:${m.away_score} / 위 골 목록과 대조`);
const existing = await prisma.matchAction.groupBy({
  by: ['source'],
  where: { match_id: matchId },
  _count: true,
});
const hasManual = existing.some((e) => e.source === 'MANUAL');
const hasAi = existing.some((e) => e.source === 'AI');
if (!apply) {
  console.log(
    '미리 보기만 함. 쓰려면 --apply',
    existing.length ? existing : ''
  );
  await prisma.$disconnect();
  process.exit(0);
}
if (hasManual)
  console.log('직접 기록이 있는 경기 — AI 기록을 따로(source=AI) 함께 저장');
if (hasAi && !replaceAi)
  throw new Error('이미 AI 기록이 있음 — 바꾸려면 --replace-ai');

const swapped = !cfg.home_attacks_right_first;
// 직접 기록이 있으면 경기의 진영 정보(is_sides_swapped)는 직접 기록 기준이라 바꾸지 않고,
// 방향이 다르면 AI 좌표를 뒤집어(x→40-x, y→20-y) 직접 기록과 같은 기준에 맞춘다
const mirror = hasManual && m.is_sides_swapped !== swapped;
if (mirror) {
  for (const r of rows) {
    r.start_x = 40 - r.start_x;
    r.start_y = 20 - r.start_y;
    if (r.end_x !== null) r.end_x = 40 - r.end_x;
    if (r.end_y !== null) r.end_y = 20 - r.end_y;
  }
  console.log('AI 좌표를 직접 기록 진영 기준으로 뒤집음');
}
await prisma.$transaction(
  async (tx) => {
    if (replaceAi) {
      await tx.matchAction.deleteMany({
        where: { match_id: matchId, source: 'AI' },
      });
      await tx.actionRecordingRun.deleteMany({ where: { match_id: matchId } });
    }
    const run = await tx.actionRecordingRun.create({
      data: {
        match_id: matchId,
        model: cfg.model,
        prompt_version: cfg.prompt_version,
        frame_fps: cfg.fps,
        frame_height: cfg.height,
        video_url: cfg.video_url,
        tokens_used: tokens,
        action_count: rows.length,
        notes: `조각 ${list.length}개(${cfg.chunk_sec}초), 제외 ${JSON.stringify(skipped)}`,
      },
    });
    await tx.matchAction.createMany({
      data: rows.map((r) => ({
        ...r,
        match_id: matchId,
        source: 'AI',
        ai_run_id: run.run_id,
      })),
    });
    // 좌표는 화면 기준이라 전반 공격 방향을 경기 정보에 맞춰 둔다
    if (!hasManual && m.is_sides_swapped !== swapped) {
      await tx.match.update({
        where: { match_id: matchId },
        data: { is_sides_swapped: swapped },
      });
      console.log(`is_sides_swapped ${m.is_sides_swapped} → ${swapped}`);
    }
    console.log(`저장: 실행 ${run.run_id}, 액션 ${rows.length}건`);
  },
  { timeout: 60000 }
);
await prisma.$disconnect();
