-- 같은 경기에 직접 기록(MANUAL)과 AI 기록(AI)을 함께 저장할 수 있게 고유 키에 source를 넣는다.
-- 새 인덱스를 먼저 만들고 옛 인덱스를 지운다(옛 코드도 그대로 동작: 새 키가 옛 키보다 넓음).
-- prisma db push 금지(channel_videos FK 차이) — 이 파일을 직접 실행.
CREATE UNIQUE INDEX IF NOT EXISTS match_actions_match_id_source_period_id_action_index_key
  ON public.match_actions USING btree (match_id, source, period_id, action_index);
DROP INDEX IF EXISTS public.match_actions_match_id_period_id_action_index_key;
