// 2단계: 영상을 조각으로 잘라 AI(codex exec)에 넣고 조각별 JSON을 받는다. 이미 받은 조각은 건너뜀.
// 사용: node scripts/ai-actions/run.mjs <match_id>
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { chunks, HERE, matchIdArg, readConfig, workDir } from './common.mjs';

const matchId = matchIdArg();
const cfg = readConfig(matchId);
if (JSON.stringify(cfg).includes('TODO'))
  throw new Error('match.json에 TODO가 남아 있음');
const dir = workDir(matchId);
const out = path.join(dir, 'out');
fs.mkdirSync(out, { recursive: true });
const template = fs.readFileSync(
  path.join(HERE, `prompt.${cfg.prompt_version}.md`),
  'utf8'
);

const roster = (team) =>
  cfg.roster
    .filter((r) => r.team_id === team.team_id)
    .map(
      (r) => `${r.name} #${r.number ?? '?'}${r.position === 'GK' ? ' GK' : ''}`
    )
    .join(', ');
const H = cfg.home.label,
  A = cfg.away.label;
const direction = (period) => {
  const homeRight = (period === 1) === cfg.home_attacks_right_first;
  const [left, right] = homeRight ? [H, A] : [A, H];
  return `${period === 1 ? '전반' : '후반'}: ${left} 골대가 x=0 쪽, ${right} 골대가 x=40 쪽(${H}는 x가 ${homeRight ? '커지는' : '작아지는'} 방향으로 공격).`;
};
const fill = (s, map) =>
  Object.entries(map).reduce((acc, [k, v]) => acc.split(k).join(v), s);

const promptFor = (c, n) =>
  fill(template, {
    __N__: String(n),
    __PERIOD__: c.period === 1 ? '전반' : '후반',
    __HOME__: H,
    __AWAY__: A,
    __HOME_KIT__: cfg.home.kit,
    __AWAY_KIT__: cfg.away.kit,
    __HOME_ROSTER__: roster(cfg.home),
    __AWAY_ROSTER__: roster(cfg.away),
    __DIRECTION__: direction(c.period),
  });

async function runChunk(c) {
  const of = path.join(out, `out_${c.idx}.json`);
  if (fs.existsSync(of) && fs.statSync(of).size > 0) return;
  const fd = path.join(dir, `frames_${c.idx}`);
  fs.mkdirSync(fd, { recursive: true });
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-ss',
    String(c.start),
    '-t',
    String(c.dur),
    '-i',
    path.join(dir, 'full.mp4'),
    '-vf',
    `fps=${cfg.fps},scale=-2:${cfg.height}`,
    '-q:v',
    '3',
    path.join(fd, 'f_%03d.jpg'),
  ]);
  const imgs = fs
    .readdirSync(fd)
    .filter((f) => f.endsWith('.jpg'))
    .sort()
    .map((f) => path.join(fd, f));
  const prompt = promptFor(c, imgs.length);
  const log = path.join(out, `log_${c.idx}.txt`);
  const t0 = Date.now();
  // 작업 폴더를 프레임 폴더로 두어 AI가 다른 파일을 보지 않게 함
  const code = await new Promise((res) => {
    const p = spawn(
      'codex',
      [
        'exec',
        '--skip-git-repo-check',
        '-C',
        fd,
        '-m',
        cfg.model,
        '-s',
        'read-only',
        '-o',
        of,
        '-i',
        imgs.join(','),
        '-',
      ],
      { stdio: ['pipe', fs.openSync(log, 'w'), fs.openSync(log, 'a')] }
    );
    p.stdin.end(prompt);
    p.on('close', res);
  });
  const tok = (fs
    .readFileSync(log, 'utf8')
    .match(/tokens used\s*\n\s*([\d,]+)/) || [])[1];
  const rec = {
    idx: c.idx,
    period: c.period,
    start: c.start,
    dur: c.dur,
    exit: code,
    sec: Math.round((Date.now() - t0) / 1000),
    tokens: tok ? Number(tok.replace(/,/g, '')) : null,
  };
  fs.appendFileSync(
    path.join(out, 'progress.jsonl'),
    JSON.stringify(rec) + '\n'
  );
  console.log(
    `조각 ${c.idx} exit=${code} ${rec.sec}s ${rec.tokens ?? '?'} tokens`
  );
  fs.rmSync(fd, { recursive: true, force: true });
}

const list = chunks(cfg);
// --prompt-only: 첫 조각에 들어갈 프롬프트만 보여 주고 끝냄(설정 점검용)
if (process.argv.includes('--prompt-only')) {
  console.log(promptFor(list[0], 180));
  process.exit(0);
}
let next = 0;
await Promise.all(
  Array.from({ length: cfg.parallel }, async () => {
    while (next < list.length) await runChunk(list[next++]);
  })
);
const missing = list.filter(
  (c) => !fs.existsSync(path.join(out, `out_${c.idx}.json`))
);
console.log(
  missing.length
    ? `실패 조각: ${missing.map((c) => c.idx).join(',')} — 다시 실행하면 그 조각만 돔`
    : `전체 ${list.length}조각 완료`
);
