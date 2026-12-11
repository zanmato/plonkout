ALTER TABLE workouts ADD COLUMN legacy_id bigint;
ALTER TABLE workouts ADD CONSTRAINT workouts_user_id_legacy_id_key UNIQUE (user_id, legacy_id);
ALTER TABLE templates ADD COLUMN legacy_id bigint;
ALTER TABLE templates ADD CONSTRAINT templates_user_id_legacy_id_key UNIQUE (user_id, legacy_id);
