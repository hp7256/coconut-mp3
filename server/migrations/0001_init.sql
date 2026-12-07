-- cocoNut MP3 설치 집계
-- 기기마다 한 줄 (기기 번호는 프로그램이 처음 켤 때 만든 무작위 번호. 개인정보 없음)

CREATE TABLE IF NOT EXISTS devices (
    id          TEXT PRIMARY KEY,
    first_day   TEXT NOT NULL,
    last_day    TEXT NOT NULL,
    ver         TEXT NOT NULL,
    os          TEXT NOT NULL,
    country     TEXT NOT NULL DEFAULT '',
    days        INTEGER NOT NULL DEFAULT 1
);

-- 날짜(한국 날짜)마다 켠 기기 (같은 날 여러 번 켜도 한 줄)
CREATE TABLE IF NOT EXISTS daily (
    day         TEXT NOT NULL,
    id          TEXT NOT NULL,
    ver         TEXT NOT NULL,
    PRIMARY KEY (day, id)
);

CREATE INDEX IF NOT EXISTS idx_devices_first ON devices (first_day);
CREATE INDEX IF NOT EXISTS idx_devices_last ON devices (last_day);
