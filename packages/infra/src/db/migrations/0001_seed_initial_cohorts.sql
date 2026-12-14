-- 개발 요청서의 초기 기수. src/db/seed.ts의 initialCohorts와 같은 값이며 test/db/seed.test.ts가 일치를 확인한다.
-- 관리자가 이후 고친 이름·순서를 덮어쓰지 않도록 이미 있는 id는 건너뛴다.
INSERT INTO "cohorts" ("id", "label", "sort_order") VALUES
	('hej-1', 'Hej 1기 (2026)', 1),
	('hej-2', 'Hej 2기 (2027)', 2)
ON CONFLICT ("id") DO NOTHING;
