<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

try {
    $stmt = $pdo->query("
        SELECT
            lm.id,
            s.student_name,
            c.name AS course_name,
            lm.join_date,
            lm.membership_status
        FROM library_members lm
        JOIN students s ON s.id = lm.student_id AND s.institute_id = lm.institute_id
        JOIN courses c  ON c.id  = s.course_id AND c.institute_id = s.institute_id
        WHERE lm.institute_id = $tid
        ORDER BY lm.join_date DESC
    ");
    $members = $stmt->fetchAll();

    echo json_encode([
        'success' => true,
        'members' => $members
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
