-- AI 액션 기록: 기록 출처(직접/AI)와 실행 이력 (추가만, 기존 데이터 변경 없음)
BEGIN;
CREATE TYPE "ActionSource" AS ENUM ('MANUAL', 'AI');

ALTER TABLE "match_actions" ADD COLUMN "ai_run_id" INTEGER,
ADD COLUMN "source" "ActionSource" NOT NULL DEFAULT 'MANUAL';

CREATE TABLE "action_recording_runs" (
    "run_id" SERIAL NOT NULL,
    "match_id" INTEGER NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "prompt_version" VARCHAR(50) NOT NULL,
    "frame_fps" DOUBLE PRECISION NOT NULL,
    "frame_height" INTEGER NOT NULL,
    "video_url" VARCHAR(1000),
    "tokens_used" INTEGER,
    "action_count" INTEGER NOT NULL DEFAULT 0,
    "is_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "action_recording_runs_pkey" PRIMARY KEY ("run_id")
);

CREATE INDEX "action_recording_runs_match_id_idx" ON "action_recording_runs"("match_id");
CREATE INDEX "match_actions_ai_run_id_idx" ON "match_actions"("ai_run_id");

ALTER TABLE "match_actions" ADD CONSTRAINT "match_actions_ai_run_id_fkey" FOREIGN KEY ("ai_run_id") REFERENCES "action_recording_runs"("run_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "action_recording_runs" ADD CONSTRAINT "action_recording_runs_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("match_id") ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;
