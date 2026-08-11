<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-migrate schema if missing columns (safe on any install state).
ensureStudentsSchema($pdo);
ensureLibrarySchema($pdo);
ensureDegreeSchema($pdo);
ensureFeeTransactionSchema($pdo);
ensureBatchSchema($pdo);

$inst = $pdo->prepare("SELECT name, institute_code FROM institutes WHERE id = ?");
$inst->execute([$tid]);
$institute = $inst->fetch();

try {
    // Students per course (this institute only)
    $courseStmt = $pdo->query("
        SELECT c.id, c.name, c.code, c.duration, c.fees, c.batch, c.students_per_batch,
               COUNT(s.id) AS total_students
        FROM courses c
        LEFT JOIN students s ON s.course_id = c.id AND s.institute_id = c.institute_id
        WHERE c.institute_id = $tid
        GROUP BY c.id
        ORDER BY c.name
    ");
    $courses = $courseStmt->fetchAll();

    // Library total members (library_students + library_members) — scoped
    $libStmt = $pdo->query("
        SELECT COUNT(*) AS total_members FROM (
            SELECT id FROM library_students WHERE institute_id = $tid
            UNION ALL
            SELECT student_id FROM library_members WHERE membership_status = 'active' AND institute_id = $tid
        ) AS lib_combined
    ");
    $library = $libStmt->fetch();

    // Fee stats from fee_transactions (this institute only)
    $feesStmt = $pdo->query("
        SELECT
            CASE WHEN ft.student_type = 'library' THEN 'Library' ELSE COALESCE(c.name, 'Courses') END AS source,
            COALESCE(SUM(ft.amount), 0) AS total_collected
        FROM fee_transactions ft
        LEFT JOIN students s ON s.id = ft.student_id AND ft.student_type = 'course' AND s.institute_id = ft.institute_id
        LEFT JOIN courses c ON c.id = s.course_id AND c.institute_id = s.institute_id
        WHERE ft.status = 'paid' AND ft.institute_id = $tid
        GROUP BY source
        ORDER BY source
    ");
    $feesBySource = $feesStmt->fetchAll();

    // Overall stats
    $currentMonth = date('F Y');
    $statsStmt = $pdo->query("
        SELECT
            (SELECT COUNT(*) FROM students WHERE institute_id = $tid) AS total_students,
            (SELECT COUNT(*) FROM courses WHERE institute_id = $tid) AS total_courses,
            (
                SELECT COUNT(*) FROM (
                    SELECT id FROM library_students WHERE institute_id = $tid
                    UNION ALL
                    SELECT student_id FROM library_members WHERE membership_status = 'active' AND institute_id = $tid
                ) AS lib_total
            ) AS library_members,
            (SELECT COALESCE(SUM(amount), 0) FROM fee_transactions WHERE status = 'paid' AND institute_id = $tid) AS total_revenue,
            (SELECT COUNT(*) FROM fee_transactions WHERE status = 'paid' AND institute_id = $tid) AS paid_count,
            (
                SELECT COALESCE(SUM(s.id IS NOT NULL AND ft.id IS NULL), 0) + COALESCE(SUM(ft.status = 'unpaid'), 0)
                FROM students s
                LEFT JOIN fee_transactions ft ON ft.student_id = s.id AND ft.student_type = 'course' AND ft.month_year = '" . $currentMonth . "' AND ft.institute_id = s.institute_id
                WHERE (s.status IS NULL OR s.status = 'active') AND s.institute_id = $tid
            ) +
            (
                SELECT COALESCE(SUM(ls.id IS NOT NULL AND ft.id IS NULL), 0) + COALESCE(SUM(ft.status = 'unpaid'), 0)
                FROM library_students ls
                LEFT JOIN fee_transactions ft ON ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.month_year = '" . $currentMonth . "' AND ft.institute_id = ls.institute_id
                WHERE (ls.status IS NULL OR ls.status = 'active') AND ls.institute_id = $tid
            ) AS unpaid_count,
            (SELECT COUNT(*) FROM library_students WHERE institute_id = $tid) AS lib_students_count
    ");
    $stats = $statsStmt->fetch();

    // Ensure totals have defaults
    if (!$stats) {
        $stats = [
            'total_students'     => 0,
            'total_courses'      => 0,
            'library_members'    => 0,
            'total_revenue'      => 0,
            'paid_count'         => 0,
            'unpaid_count'       => 0,
            'lib_students_count' => 0
        ];
    }

    echo json_encode([
        'success'        => true,
        'institute'      => $institute ?: ['name' => '', 'institute_code' => ''],
        'courses'        => $courses,
        'library'        => $library,
        'fees_by_source' => $feesBySource,
        'totals'         => $stats
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
}
