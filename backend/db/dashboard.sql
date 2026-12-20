-- 1. Attempts and accuracy per day for one student
SELECT a.created_at::date AS day,
       count(*) AS attempts,
       round(100.0 * avg(a.is_correct::int), 1) AS percent_correct
FROM attempt a
JOIN users u ON u.id = a.user_id
WHERE u.email = 'sim01@student.ku.edu.np'
GROUP BY day
ORDER BY day;
-- 2. Weakest concepts for one student (at least 3 attempts)
SELECT c.name,
       count(*) AS attempts,
       round(100.0 * avg(a.is_correct::int), 1) AS percent_correct
FROM attempt a
JOIN question_concept qc ON qc.question_id = a.question_id
JOIN concept c ON c.id = qc.concept_id
WHERE a.user_id = (SELECT id FROM users WHERE email = 'sim01@student.ku.edu.np')
GROUP BY c.name
HAVING count(*) >= 3
ORDER BY percent_correct
LIMIT 5;
-- 3. Commonly missed concepts across all students (at least 20 attempts)
SELECT c.name,
       count(*) AS attempts,
       round(100.0 * avg((NOT a.is_correct)::int), 1) AS percent_wrong
FROM attempt a
JOIN question_concept qc ON qc.question_id = a.question_id
JOIN concept c ON c.id = qc.concept_id
GROUP BY c.name
HAVING count(*) >= 20
ORDER BY percent_wrong DESC
LIMIT 10;
-- 4. Last 10 attempts for one student
SELECT a.created_at, q.text AS question, a.is_correct, a.hints_used
FROM attempt a
JOIN question q ON q.id = a.question_id
WHERE a.user_id = (SELECT id FROM users WHERE email = 'sim01@student.ku.edu.np')
ORDER BY a.created_at DESC
LIMIT 10;