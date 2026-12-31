# AI 액션 기록

유튜브 풀영상을 프레임으로 잘라 AI(Codex CLI `codex exec`)가 경기 액션을 기록하고, `match_actions`에 `source = AI`로 넣는다.
어떤 모델·설정으로 만든 기록인지는 `action_recording_runs`에 남고, 경기 상세 화면에 "AI(모델)가 경기 영상을 보고 기록" 안내가 붙는다.

기본 설정(2026-12-12 결정): `gpt-6.3-astra`, 초당 2프레임, 720p, 90초 조각, 4개 병렬, 프롬프트 v1.
경기당 약 600만 토큰, 약 20분 걸린다.

## 절차

작업 폴더는 `~/goalcrush-ai-work/<match_id>`이고, 환경 변수 `AI_ACTIONS_WORK`로 바꿀 수 있다. 영상이 커서 저장소 밖에 둔다.

1. `node scripts/ai-actions/prepare.mjs <match_id>`
   - 명단은 `player_match_stats`와 선수 등번호로 만든다. 결과는 `match.json`에 쓴다.
   - 풀영상을 받고, 접촉 시트(`sheets/`)를 만든다.
2. 접촉 시트와 영상을 보고 `match.json`의 TODO를 채운다.
   - `home.kit`과 `away.kit`: 상의 색
   - `periods`: 전반·후반의 킥오프부터 종료까지, 영상 기준 초. 하프타임과 승부차기는 넣지 않는다.
   - `home_attacks_right_first`: 전반에 홈팀이 화면 오른쪽(x=40) 골대를 향해 공격하면 true
   - 등번호가 비거나 그 시즌 등번호와 다르면 고친다.
3. `node scripts/ai-actions/run.mjs <match_id>`
   - 실패한 조각이 있으면 같은 명령을 다시 실행한다. 이미 받은 조각은 건너뛴다.
4. `node scripts/ai-actions/import.mjs <match_id>`로 미리 본다.
   - 액션 수, 제외된 수, 골 목록이 나온다. 골 목록이 DB 점수와 맞는지 확인한다.
5. `node scripts/ai-actions/import.mjs <match_id> --apply`로 저장한다.
   - 직접 기록이 있는 경기에도 넣을 수 있다. 출처(`source`)별로 따로 저장되고, 통계·평점·파워 랭킹은 직접 기록만 쓴다. 직접 기록이 없는 경기도 AI 기록으로 대신하지 않는다(2026-12-31 결정). 경기 상세 통계 탭 패스 네트워크에서 두 기록을 나란히 비교한다(2026-12-12 결정).
   - 다시 넣으려면 `--replace-ai`를 붙인다.
   - 사람이 검수한 뒤에는 `action_recording_runs.is_reviewed`를 true로 바꾼다.

## 기록 규칙

규칙은 `prompt.v1.md`에 있고, 기존 직접 기록 방식에 맞췄다.

드리블은 `import.mjs`가 5m 이상 몰고 가서 성공한 것만 남긴다. AI는 짧은 터치까지 드리블로 적어서, 거르지 않으면 직접 기록의 3배쯤 된다.

`prompt.v2.md`는 이 드리블 기준을 프롬프트에 넣은 판이다. 387경기 6조각 시험에서 드리블 수는 v1과 같게 맞았지만, 완전 일치는 84%로 v1+거르기(86~87%)보다 낮았다. 그래서 기본값으로 쓰지 않는다.

387·388경기를 직접 기록과 비교한 결과:

- 액션 순서 일치 83~86%
- 골 전부 일치
- 인터셉트·클리어는 선수 배분 오차가 30% 안팎이다.
