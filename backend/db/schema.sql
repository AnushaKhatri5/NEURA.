CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  is_verified   BOOLEAN NOT NULL DEFAULT false,
  google_sub    VARCHAR(64) UNIQUE,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL CHECK (role IN ('student','teacher')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE course (
  id    SERIAL PRIMARY KEY,
  code  VARCHAR(20) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL
);

CREATE TABLE concept (
  id              SERIAL PRIMARY KEY,
  course_id       INT NOT NULL REFERENCES course(id) ON DELETE CASCADE,
  name            VARCHAR(150) NOT NULL,
  topic           VARCHAR(100),
  description     TEXT,
  exam_weight     NUMERIC(5,2) NOT NULL DEFAULT 0,   -- marks for exam mode
  course_priority SMALLINT NOT NULL DEFAULT 0,       -- used by the ranker
  objectives      TEXT,                              -- chapter content
  key_takeaways   TEXT,
  exam_tips       TEXT,
  UNIQUE (course_id, name)
);

CREATE TABLE concept_relation (
  id                 SERIAL PRIMARY KEY,
  prerequisite_id    INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  concept_id         INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  relation_type      VARCHAR(30) NOT NULL DEFAULT 'prerequisite',
  source             VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','llm_draft')),
  status             VARCHAR(10) NOT NULL DEFAULT 'approved' CHECK (status IN ('draft','approved','rejected')),
  CHECK (prerequisite_id <> concept_id),             -- no self-links
  UNIQUE (prerequisite_id, concept_id, relation_type)
);

CREATE TABLE question (
  id             SERIAL PRIMARY KEY,
  text           TEXT NOT NULL,
  options        JSONB NOT NULL,                     -- e.g. ["A..","B..","C..","D.."]
  correct_index  SMALLINT NOT NULL,
  difficulty     SMALLINT NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  hint           TEXT,
  explanation    TEXT
);

CREATE TABLE question_concept (
  question_id INT NOT NULL REFERENCES question(id) ON DELETE CASCADE,
  concept_id  INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  weight      NUMERIC(3,2) NOT NULL DEFAULT 1.0 CHECK (weight > 0 AND weight <= 1),
  PRIMARY KEY (question_id, concept_id)
);

-- Student state below

CREATE TABLE attempt (
  id                 SERIAL PRIMARY KEY,
  user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id        INT NOT NULL REFERENCES question(id),
  is_correct         BOOLEAN NOT NULL,
  hints_used         SMALLINT NOT NULL DEFAULT 0,
  time_taken_seconds INT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE mastery_state (
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id        INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  p_mastery         NUMERIC(5,4) NOT NULL DEFAULT 0.2 CHECK (p_mastery BETWEEN 0 AND 1),
  evidence_count    INT NOT NULL DEFAULT 0,
  last_practiced_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, concept_id)
);

CREATE TABLE mastery_history (
  id         SERIAL PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  p_mastery  NUMERIC(5,4) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE learning_resource (
  id         SERIAL PRIMARY KEY,
  concept_id INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  url        TEXT NOT NULL,
  kind       VARCHAR(30)
);

CREATE TABLE recommendation_feedback (
  id         SERIAL PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id INT NOT NULL REFERENCES concept(id) ON DELETE CASCADE,
  useful     BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for dashboards and graph traversal
CREATE INDEX idx_relation_concept      ON concept_relation(concept_id);
CREATE INDEX idx_relation_prereq       ON concept_relation(prerequisite_id);
CREATE INDEX idx_qc_concept            ON question_concept(concept_id);
CREATE INDEX idx_attempt_user_time     ON attempt(user_id, created_at);
CREATE INDEX idx_mastery_hist_user     ON mastery_history(user_id, concept_id, created_at);
CREATE INDEX idx_resource_concept      ON learning_resource(concept_id);
CREATE TABLE study_plan (
  id            SERIAL PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id     INT NOT NULL REFERENCES course(id),
  mode          VARCHAR(10) NOT NULL CHECK (mode IN ('exam','normal')),
  exam_date     DATE,                       -- only for exam mode
  minutes_per_day INT NOT NULL DEFAULT 120,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE plan_session (
  id              SERIAL PRIMARY KEY,
  plan_id         INT NOT NULL REFERENCES study_plan(id) ON DELETE CASCADE,
  concept_id      INT REFERENCES concept(id),   -- NULL for a mock exam
  session_date    DATE NOT NULL,
  duration_min    INT NOT NULL,
  technique       VARCHAR(40) NOT NULL,
  reason          TEXT,
  status          VARCHAR(10) NOT NULL DEFAULT 'planned'
                  CHECK (status IN ('planned','done','skipped')),
  google_event_id TEXT                          -- filled after calendar sync
);
CREATE TABLE teacher_invites (
  id         SERIAL PRIMARY KEY,
  code_hash  VARCHAR(64) NOT NULL UNIQUE,
  email      VARCHAR(255) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ
);
