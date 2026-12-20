-- 1. Attempts and accuracy per day for one student
SELECT a.created_at::date AS day,
       count(*) AS attempts,
       round(100.0 * avg(a.is_correct::int), 1) AS percent_correct
FROM attempt a
JOIN users u ON u.id = a.user_id
WHERE u.email = 'sim01@student.ku.edu.np'
GROUP BY day
ORDER BY day;