-- Adds 100,000 generated leads to a database that the API has already created (migrated and seeded).
-- Used to check how the queries behave at scale; see "Duplicate detection at 100,000 leads" in the README.
--
-- Rows use the same storage formats as the API: enums as names, dates as UTC ISO-8601 text,
-- money as integer cents, version 1, and the normalized name/email/phone columns filled in.
-- Every 10th lead has an Albanian name with "ë" and "Ç", so the Unicode search has matches.
-- SQLite's lower() only lowercases A-Z, so the normalized name is written out explicitly.
-- Data mix: 4 sources, 40% New / 30% InProgress / 20% Won / 10% Lost, 1 in 7 leads unassigned,
-- 2 in 3 leads with a follow-up date (some past, some future), values from 0 to 9,999.99.
-- Every 50th lead reuses the previous lead's email and every 75th reuses a phone number
-- (in local format), so the duplicate check has real matches to find.

WITH RECURSIVE n(i) AS (
    SELECT 1
    UNION ALL
    SELECT i + 1 FROM n WHERE i < 100000
),
generated AS (
    SELECT
        i,
        CASE WHEN i % 50 = 0 THEN 'lead' || (i - 1) || '@example.com' ELSE 'lead' || i || '@example.com' END AS email,
        CASE WHEN i % 75 = 0 THEN printf('%06d', i - 2) ELSE printf('%06d', i) END AS phone_digits,
        CASE WHEN i % 75 = 0 THEN 1 ELSE 0 END AS local_format,
        CASE WHEN i % 10 = 0 THEN 'Lëndita Çeku ' || i ELSE 'Generated Lead ' || i END AS full_name,
        CASE WHEN i % 10 = 0 THEN 'lëndita çeku ' || i ELSE 'generated lead ' || i END AS normalized_full_name
    FROM n
)
INSERT INTO Leads (FullName, Email, Phone, Source, Status, AdvisorId, CreatedAt, NextFollowUpAt, Value,
                   NormalizedFullName, NormalizedEmail, NormalizedPhone, Version)
SELECT
    full_name,
    email,
    CASE WHEN local_format = 1 THEN '044 ' || phone_digits ELSE '+383 44 ' || phone_digits END,
    CASE i % 4 WHEN 0 THEN 'Website' WHEN 1 THEN 'Facebook' WHEN 2 THEN 'Google' ELSE 'Referral' END,
    CASE WHEN i % 10 < 4 THEN 'New' WHEN i % 10 < 7 THEN 'InProgress' WHEN i % 10 < 9 THEN 'Won' ELSE 'Lost' END,
    CASE WHEN i % 7 = 0 THEN NULL ELSE i % 3 + 1 END,
    strftime('%Y-%m-%dT%H:%M:%S', '2025-01-01', '+' || (i * 5) || ' minutes') || '.0000000Z',
    CASE WHEN i % 3 = 0 THEN NULL
         ELSE strftime('%Y-%m-%dT%H:%M:%S', '2026-06-01 09:00:00', '+' || (i % 400) || ' days') || '.0000000Z' END,
    (i * 7919) % 1000000,
    normalized_full_name,
    email,
    '38344' || phone_digits,
    1
FROM generated;
