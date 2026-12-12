// AI 액션 기록 공통: 작업 폴더·설정 파일
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const WORK_ROOT =
  process.env.AI_ACTIONS_WORK || path.join(os.homedir(), 'goalcrush-ai-work');
export const HERE = path.dirname(new URL(import.meta.url).pathname);

export function workDir(matchId) {
  return path.join(WORK_ROOT, String(matchId));
}

export function readConfig(matchId) {
  const f = path.join(workDir(matchId), 'match.json');
  if (!fs.existsSync(f))
    throw new Error(`${f} 없음 — 먼저 prepare.mjs ${matchId}`);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

export function matchIdArg() {
  const id = Number(process.argv[2]);
  if (!Number.isInteger(id)) {
    console.error('사용: node scripts/ai-actions/<스크립트> <match_id> [옵션]');
    process.exit(1);
  }
  return id;
}

/** 경기 구간을 chunk_sec초 조각으로 나눔 → [{idx, period, start, dur}] */
export function chunks(cfg) {
  const out = [];
  for (const p of cfg.periods) {
    for (let s = p.start; s < p.end; s += cfg.chunk_sec) {
      out.push({
        idx: String(out.length).padStart(2, '0'),
        period: p.period,
        start: s,
        dur: Math.min(cfg.chunk_sec, p.end - s),
      });
    }
  }
  return out;
}
