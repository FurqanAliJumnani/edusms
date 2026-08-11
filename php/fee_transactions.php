<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-add candidate_id column / extend student_type enum if missing
ensureFeeTransactionSchema($pdo);
$hasCandidateId = true;

// Ensure every active student has a current-month fee record (idempotent)
backfillCurrentFeeRecords($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        // ---------- GET ----------
        case 'GET':
            // Unpaid months for a student
            if (!empty($_GET['unpaid_months'])) {
                $studentType = $_GET['student_type'] ?? '';
                $studentId = (int)($_GET['student_id'] ?? 0);
                $libStudentId = (int)($_GET['library_student_id'] ?? 0);
                $degreeStudentId = (int)($_GET['degree_student_id'] ?? 0);
                $candidateId = (int)($_GET['candidate_id'] ?? 0);

                if (!in_array($studentType, ['course', 'library', 'degree', 'candidate'])) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'Invalid student_type.']);
                    exit;
                }

                $monthlyFee = 0;

                // Get enroll date and last paid month
                if ($studentType === 'course') {
                    $stmt = $pdo->prepare("SELECT enroll_date, completion_date, COALESCE(base_fee, (SELECT fees FROM courses WHERE id = course_id)) AS monthly_fee FROM students WHERE id = ? AND institute_id = $tid");
                    $stmt->execute([$studentId]);
                    $stu = $stmt->fetch();
                    if (!$stu) {
                        http_response_code(404);
                        echo json_encode(['success' => false, 'message' => 'Student not found.']);
                        exit;
                    }
                    $monthlyFee = (float)($stu['monthly_fee'] ?? 0);

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE student_id = ? AND student_type = 'course' AND institute_id = $tid AND status = 'paid' ORDER BY created_at DESC LIMIT 1");
                    $stmt->execute([$studentId]);
                    $lastPaid = $stmt->fetchColumn();

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE student_id = ? AND student_type = 'course' AND institute_id = $tid AND status = 'paid'");
                    $stmt->execute([$studentId]);
                    $paidMonths = $stmt->fetchAll(PDO::FETCH_COLUMN);
                } elseif ($studentType === 'library') {
                    $stmt = $pdo->prepare("SELECT enroll_date, fees AS monthly_fee FROM library_students WHERE id = ? AND institute_id = $tid");
                    $stmt->execute([$libStudentId]);
                    $stu = $stmt->fetch();
                    if (!$stu) {
                        http_response_code(404);
                        echo json_encode(['success' => false, 'message' => 'Library student not found.']);
                        exit;
                    }
                    $monthlyFee = (float)($stu['monthly_fee'] ?? 0);

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE library_student_id = ? AND student_type = 'library' AND institute_id = $tid AND status = 'paid' ORDER BY created_at DESC LIMIT 1");
                    $stmt->execute([$libStudentId]);
                    $lastPaid = $stmt->fetchColumn();

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE library_student_id = ? AND student_type = 'library' AND institute_id = $tid AND status = 'paid'");
                    $stmt->execute([$libStudentId]);
                    $paidMonths = $stmt->fetchAll(PDO::FETCH_COLUMN);
                } elseif ($studentType === 'degree') {
                    $stmt = $pdo->prepare("SELECT enroll_date, completion_date, COALESCE(base_fee, (SELECT fees FROM degree_programs WHERE id = degree_program_id)) AS monthly_fee FROM degree_students WHERE id = ? AND institute_id = $tid");
                    $stmt->execute([$degreeStudentId]);
                    $stu = $stmt->fetch();
                    if (!$stu) {
                        http_response_code(404);
                        echo json_encode(['success' => false, 'message' => 'Degree student not found.']);
                        exit;
                    }
                    $monthlyFee = (float)($stu['monthly_fee'] ?? 0);

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE degree_student_id = ? AND student_type = 'degree' AND institute_id = $tid AND status = 'paid' ORDER BY created_at DESC LIMIT 1");
                    $stmt->execute([$degreeStudentId]);
                    $lastPaid = $stmt->fetchColumn();

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE degree_student_id = ? AND student_type = 'degree' AND institute_id = $tid AND status = 'paid'");
                    $stmt->execute([$degreeStudentId]);
                    $paidMonths = $stmt->fetchAll(PDO::FETCH_COLUMN);
                } else {
                    // candidate
                    $stmt = $pdo->prepare("SELECT c.created_at AS enroll_date, SUM(cc.fees) AS monthly_fee FROM candidates c LEFT JOIN candidate_courses cc ON cc.candidate_id = c.id AND cc.institute_id = c.institute_id WHERE c.id = ? AND c.institute_id = $tid GROUP BY c.id");
                    $stmt->execute([$candidateId]);
                    $stu = $stmt->fetch();
                    if (!$stu) {
                        http_response_code(404);
                        echo json_encode(['success' => false, 'message' => 'Candidate not found.']);
                        exit;
                    }
                    $monthlyFee = (float)($stu['monthly_fee'] ?? 0);

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE candidate_id = ? AND student_type = 'candidate' AND institute_id = $tid AND status = 'paid' ORDER BY created_at DESC LIMIT 1");
                    $stmt->execute([$candidateId]);
                    $lastPaid = $stmt->fetchColumn();

                    $stmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE candidate_id = ? AND student_type = 'candidate' AND institute_id = $tid AND status = 'paid'");
                    $stmt->execute([$candidateId]);
                    $paidMonths = $stmt->fetchAll(PDO::FETCH_COLUMN);
                }

                $paidMonths = array_flip($paidMonths);

                // Start month: month after last paid, or enroll month
                if ($lastPaid) {
                    $start = new DateTime($lastPaid);
                    $start->modify('first day of next month');
                } else {
                    $enroll = $stu['enroll_date'] ?? '';
                    if (!$enroll || $enroll === '0000-00-00') {
                        $start = new DateTime();
                    } else {
                        $start = new DateTime($enroll);
                    }
                    $start->modify('first day of this month');
                }

                // End month: current month + 12 months future
                $end = new DateTime();
                $end->modify('+12 months');
                $end->modify('first day of this month');

                $months = [];
                $now = new DateTime();
                $now->modify('first day of this month');

                while ($start <= $end) {
                    $monthLabel = $start->format('F Y');
                    $isPast = $start < $now;
                    $isCurrent = $start->format('Ym') === $now->format('Ym');
                    $isPaid = isset($paidMonths[$monthLabel]);

                    if (!$isPaid) {
                        $months[] = [
                            'value'    => $monthLabel,
                            'label'    => $monthLabel . ($isPast ? ' (Overdue)' : ($isCurrent ? ' (Current)' : ' (Advance)')),
                            'overdue'  => $isPast,
                            'current'  => $isCurrent,
                            'advance'  => !$isPast && !$isCurrent
                        ];
                    }

                    $start->modify('first day of next month');
                }

                echo json_encode(['success' => true, 'months' => $months, 'monthly_fee' => $monthlyFee]);
                exit;
            }

            // Get batch transactions
            if (!empty($_GET['batch'])) {
                $batchId = $_GET['batch'];
                $stmt = $pdo->prepare("SELECT * FROM fee_transactions WHERE batch_id = ? AND institute_id = $tid ORDER BY month_year ASC");
                $stmt->execute([$batchId]);
                $rows = $stmt->fetchAll();
                echo json_encode(['success' => true, 'transactions' => $rows]);
                exit;
            }

            // Stats for current month
            if (!empty($_GET['stats'])) {
                $currentMonth = date('F Y');
                $stmt = $pdo->query("
                    SELECT
                        COALESCE(SUM(s.id IS NOT NULL AND ft.id IS NULL), 0) + COALESCE(SUM(ft.status = 'unpaid'), 0) AS course_unpaid,
                        COALESCE(SUM(ft.status = 'paid'), 0) AS course_paid
                    FROM students s
                    LEFT JOIN fee_transactions ft ON ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = '" . $currentMonth . "'
                    WHERE (s.status IS NULL OR s.status = 'active') AND s.institute_id = $tid
                ");
                $courseStats = $stmt->fetch();

                $stmt = $pdo->query("
                    SELECT
                        COALESCE(SUM(ls.id IS NOT NULL AND ft.id IS NULL), 0) + COALESCE(SUM(ft.status = 'unpaid'), 0) AS library_unpaid,
                        COALESCE(SUM(ft.status = 'paid'), 0) AS library_paid
                    FROM library_students ls
                    LEFT JOIN fee_transactions ft ON ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = '" . $currentMonth . "'
                    WHERE (ls.status IS NULL OR ls.status = 'active') AND ls.institute_id = $tid
                ");
                $libStats = $stmt->fetch();

                try {
                    $stmt = $pdo->query("
                        SELECT
                            COALESCE(SUM(ds.id IS NOT NULL AND ft.id IS NULL), 0) + COALESCE(SUM(ft.status = 'unpaid'), 0) AS degree_unpaid,
                            COALESCE(SUM(ft.status = 'paid'), 0) AS degree_paid
                        FROM degree_students ds
                        LEFT JOIN fee_transactions ft ON ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = '" . $currentMonth . "'
                        WHERE (ds.status IS NULL OR ds.status = 'active') AND ds.institute_id = $tid
                    ");
                    $degreeStats = $stmt->fetch();
                } catch (\Exception $e) {
                    $degreeStats = ['degree_unpaid' => 0, 'degree_paid' => 0];
                }

                $stats = array_merge($courseStats, $libStats, $degreeStats);

                if ($hasCandidateId) {
                    $stmt = $pdo->query("
                        SELECT
                            COALESCE(SUM(c.id IS NOT NULL AND ft.id IS NULL), 0) + COALESCE(SUM(ft.status = 'unpaid'), 0) AS candidate_unpaid,
                            COALESCE(SUM(ft.status = 'paid'), 0) AS candidate_paid
                        FROM candidates c
                        LEFT JOIN fee_transactions ft ON ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = '" . $currentMonth . "'
                        WHERE (c.status IS NULL OR c.status = 'active') AND c.institute_id = $tid
                    ");
                    $candidateStats = $stmt->fetch();
                    $stats = array_merge($stats, $candidateStats);
                } else {
                    $stats['candidate_unpaid'] = 0;
                    $stats['candidate_paid'] = 0;
                }

                echo json_encode([
                    'success' => true,
                    'month'   => $currentMonth,
                    'stats'   => $stats
                ]);
                exit;
            }

            // List recent transactions for debugging
            if (!empty($_GET['recent'])) {
                $stmt = $pdo->query("SELECT id, batch_id, student_type, month_year, amount, status, created_at FROM fee_transactions WHERE institute_id = $tid ORDER BY id DESC LIMIT 20");
                $rows = $stmt->fetchAll();
                echo json_encode(['success' => true, 'transactions' => $rows]);
                exit;
            }

            // Combined student list with latest fee transaction
            $filter = $_GET['filter'] ?? 'all';
            $search = $_GET['search'] ?? '';

            // Course students
            $courseStudents = [];
            if ($filter !== 'library') {
                $courseWhere = '';
                $courseParams = [];
                if ($filter !== 'all') {
                    $courseWhere = "AND s.course_id = :course_id";
                    $courseParams[':course_id'] = (int)$filter;
                }
                if (!empty($search)) {
                    $courseWhere .= " AND (s.student_name LIKE :search OR s.father_name LIKE :search2)";
                    $s = '%' . $search . '%';
                    $courseParams[':search'] = $s;
                    $courseParams[':search2'] = $s;
                }

                $sql = "
                    SELECT
                        s.id AS source_id,
                        'course' AS student_type,
                        s.student_name,
                        s.father_name,
                        s.current_education AS education,
                        s.parents_whatsapp_number,
                        c.name AS course_or_library,
                        s.duration,
                        s.enroll_date,
                        s.completion_date,
                        s.status AS status,
                        COALESCE(s.base_fee, c.fees) AS base_fee,
                        s.admission_fee,
                        s.admission_waiver,
                        (SELECT ft.month_year FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                        (SELECT ft.status FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_status,
                        (SELECT ft.amount FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_amount,
                        (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_recipient,
                        (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_depositor,
                        (SELECT ft.month_year FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_paid_month,
                        (SELECT ft.status FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_status,
                        c.id AS course_id,
                        (SELECT ft.id FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_transaction_id,
                        (SELECT ft.amount FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_amount,
                        (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_recipient,
                        (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_depositor
                    FROM students s
                    JOIN courses c ON c.id = s.course_id AND c.institute_id = s.institute_id
                    WHERE 1=1 AND s.institute_id = $tid $courseWhere
                ";
                $stmt = $pdo->prepare($sql);
                $stmt->execute($courseParams);
                $courseStudents = $stmt->fetchAll();
            }

            // Library students
            $libWhere = '';
            $libParams = [];
            if ($filter === 'library' || $filter === 'all') {
                if (!empty($search)) {
                    $libWhere = " AND (ls.student_name LIKE :lsearch OR ls.father_name LIKE :lsearch2)";
                    $s = '%' . $search . '%';
                    $libParams[':lsearch'] = $s;
                    $libParams[':lsearch2'] = $s;
                }

                $sql = "
                    SELECT
                        ls.id AS source_id,
                        'library' AS student_type,
                        ls.student_name,
                        ls.father_name,
                        ls.current_education AS education,
                        ls.whatsapp_number AS parents_whatsapp_number,
                        'Library' AS course_or_library,
                        '' AS duration,
                        ls.enroll_date,
                        NULL AS completion_date,
                        ls.status AS status,
                        ls.fees AS base_fee,
                        ls.admission_fee,
                        ls.admission_fee_waiver,
                        (SELECT ft.month_year FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                        (SELECT ft.status FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_status,
                        (SELECT ft.amount FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_amount,
                        (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_recipient,
                        (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_depositor,
                        (SELECT ft.month_year FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_paid_month,
                        (SELECT ft.status FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_status,
                        NULL AS course_id,
                        (SELECT ft.id FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_transaction_id,
                        (SELECT ft.amount FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_amount,
                        (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_recipient,
                        (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_depositor
                    FROM library_students ls
                    WHERE 1=1 AND ls.institute_id = $tid $libWhere
                ";
                $stmt = $pdo->prepare($sql);
                $stmt->execute($libParams);
                $libraryStudents = $stmt->fetchAll();
            } else {
                $libraryStudents = [];
            }

            // Degree students
            $degreeStudents = [];
            try {
                $degreeWhere = '';
                $degreeParams = [];
                if ($filter === 'all' || (is_numeric($filter) && $filter > 0)) {
                    $degreeWhere = '';
                    if (is_numeric($filter) && $filter > 0) {
                        $dpCheck = $pdo->prepare("SELECT COUNT(*) FROM degree_programs WHERE id = ? AND institute_id = $tid");
                        $dpCheck->execute([(int)$filter]);
                        if ($dpCheck->fetchColumn() > 0) {
                            $degreeWhere = "AND ds.degree_program_id = :degree_pid";
                            $degreeParams[':degree_pid'] = (int)$filter;
                        }
                    }
                    if (!empty($search)) {
                        $degreeWhere .= " AND (ds.student_name LIKE :dsearch OR ds.father_name LIKE :dsearch2)";
                        $s = '%' . $search . '%';
                        $degreeParams[':dsearch'] = $s;
                        $degreeParams[':dsearch2'] = $s;
                    }

                    $sql = "
                        SELECT
                            ds.id AS source_id,
                            'degree' AS student_type,
                            ds.student_name,
                            ds.father_name,
                            ds.current_education AS education,
                            ds.parents_whatsapp_number,
                            dp.name AS course_or_library,
                            ds.duration,
                            ds.enroll_date,
                            ds.completion_date,
                            ds.status AS status,
                            COALESCE(ds.base_fee, dp.fees) AS base_fee,
                            ds.admission_fee,
                            ds.admission_waiver,
                            (SELECT ft.month_year FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                            (SELECT ft.status FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_status,
                            (SELECT ft.amount FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_amount,
                            (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_recipient,
                            (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_depositor,
                            (SELECT ft.month_year FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_paid_month,
                            (SELECT ft.status FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_status,
                            NULL AS course_id,
                            (SELECT ft.id FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_transaction_id,
                            (SELECT ft.amount FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_amount,
                            (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_recipient,
                            (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_depositor
                        FROM degree_students ds
                        JOIN degree_programs dp ON dp.id = ds.degree_program_id AND dp.institute_id = ds.institute_id
                        WHERE 1=1 AND ds.institute_id = $tid $degreeWhere
                    ";
                    $stmt = $pdo->prepare($sql);
                    $stmt->execute($degreeParams);
                    $degreeStudents = $stmt->fetchAll();
                }
            } catch (\Exception $e) {
                $degreeStudents = [];
            }

            // Candidate students (multi-course)
            $candStudents = [];
            if ($hasCandidateId) {
                try {
                    $candSql = "SELECT c.id, c.student_name, c.father_name, c.current_education AS education, c.whatsapp_number AS parents_whatsapp_number, c.status AS status, GROUP_CONCAT(COALESCE(co.name, 'Library') SEPARATOR ', ') AS course_or_library, '' AS duration, c.created_at AS enroll_date, NULL AS completion_date, SUM(cc.fees) AS base_fee, c.admission_fee, c.admission_waiver,
                        (SELECT ft.month_year FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                        (SELECT ft.status FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_status,
                        (SELECT ft.amount FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_amount,
                        (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_recipient,
                        (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_depositor,
                        (SELECT ft.month_year FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_paid_month,
                        (SELECT ft.status FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_status,
                        NULL AS course_id,
                        (SELECT ft.id FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_transaction_id,
                        (SELECT ft.amount FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_amount,
                        (SELECT ft.recipient_name FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_recipient,
                        (SELECT ft.depositor_name FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.institute_id = c.institute_id AND ft.month_year = DATE_FORMAT(CURDATE(), '%M %Y') LIMIT 1) AS current_depositor
                        FROM candidates c LEFT JOIN candidate_courses cc ON cc.candidate_id = c.id AND cc.institute_id = c.institute_id LEFT JOIN courses co ON co.id = cc.course_id AND co.institute_id = cc.institute_id WHERE 1=1 AND c.institute_id = $tid";
                    $candParams = [];
                    if (!empty($search)) {
                        $candSql .= " AND (c.student_name LIKE :csearch OR c.father_name LIKE :csearch2)";
                        $cs = '%' . $search . '%';
                        $candParams[':csearch'] = $cs;
                        $candParams[':csearch2'] = $cs;
                    }
                    $candSql .= " GROUP BY c.id ORDER BY c.created_at DESC";
                    $cStmt = $pdo->prepare($candSql);
                    $cStmt->execute($candParams);
                    $candRows = $cStmt->fetchAll();
                    foreach ($candRows as $r) {
                        $candStudents[] = [
                            'source_id' => $r['id'],
                            'student_type' => 'candidate',
                            'student_name' => $r['student_name'],
                            'father_name' => $r['father_name'] ?? '',
                            'education' => $r['education'] ?? '',
                            'parents_whatsapp_number' => $r['parents_whatsapp_number'] ?? '',
                            'course_or_library' => $r['course_or_library'] ?? 'Multiple',
                            'duration' => '',
                            'enroll_date' => $r['enroll_date'] ?? '',
                            'completion_date' => null,
                            'base_fee' => (float)($r['base_fee'] ?? 0),
                            'admission_fee' => (float)($r['admission_fee'] ?? 0),
                            'admission_waiver' => (float)($r['admission_waiver'] ?? 0),
                            'last_paid_month' => $r['last_paid_month'] ?? null,
                            'last_status' => $r['last_status'] ?? null,
                            'last_amount' => $r['last_amount'] ?? null,
                            'last_recipient' => $r['last_recipient'] ?? null,
                            'last_depositor' => $r['last_depositor'] ?? null,
                            'current_paid_month' => $r['current_paid_month'] ?? null,
                            'current_status' => $r['current_status'] ?? null,
                            'course_id' => $r['course_id'] ?? null,
                            'current_transaction_id' => $r['current_transaction_id'] ?? null,
                            'current_amount' => $r['current_amount'] ?? null,
                            'current_recipient' => $r['current_recipient'] ?? null,
                            'current_depositor' => $r['current_depositor'] ?? null
                        ];
                    }
                } catch (\Exception $e) {
                    $candStudents = [];
                }
            }

            $combined = array_merge($courseStudents, $libraryStudents, $degreeStudents, $candStudents);

            echo json_encode([
                'success' => true,
                'students' => $combined
            ]);
            break;

        // ---------- POST: create fee transaction(s) ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Invalid input.']);
                exit;
            }

            if (empty($input['student_type'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'student_type is required.']);
                exit;
            }

            $studentId = null;
            $libraryStudentId = null;
            $degreeStudentId = null;
            $candidateId = null;
            if ($input['student_type'] === 'course') {
                $studentId = $input['student_id'] ?? null;
                if (!$studentId) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'student_id is required for course type.']);
                    exit;
                }
            } elseif ($input['student_type'] === 'library') {
                $libraryStudentId = $input['library_student_id'] ?? null;
                if (!$libraryStudentId) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'library_student_id is required for library type.']);
                    exit;
                }
            } elseif ($input['student_type'] === 'degree') {
                $degreeStudentId = $input['degree_student_id'] ?? null;
                if (!$degreeStudentId) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'degree_student_id is required for degree type.']);
                    exit;
                }
            } else {
                $candidateId = $input['candidate_id'] ?? null;
                if (!$candidateId) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'candidate_id is required for candidate type.']);
                    exit;
                }
            }

            $months = $input['months'] ?? [];
            if (empty($months)) {
                // Single month (backward compatible)
                if (!empty($input['month_year'])) {
                    $months = [$input['month_year']];
                } else {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'months or month_year is required.']);
                    exit;
                }
            }

            // Generate batch_id for grouping
            $batchId = $input['batch_id'] ?? null;
            if (!$batchId) {
                $batchId = 'BATCH-' . date('YmdHis') . '-' . substr(uniqid(), -6);
            }

            $amount = (float)($input['amount'] ?? 0);
            $singleAmount = $amount / count($months);
            $status = $input['status'] ?? 'paid';
            $recipientName = $input['recipient_name'] ?? '';
            $depositorName = $input['depositor_name'] ?? '';

            if (!$recipientName && $status === 'paid') {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Recipient name is required for paid transactions.']);
                exit;
            }

            $inserted = 0;
            $ids = [];

            // Check which columns exist
            static $hasBatchCol = null;
            static $hasDegreeCol = null;
            static $hasCandidateCol = null;
            if ($hasBatchCol === null) {
                try {
                    $chk = $pdo->query("SHOW COLUMNS FROM fee_transactions LIKE 'batch_id'");
                    $hasBatchCol = (bool)$chk->fetch();
                } catch (\Exception $e) { $hasBatchCol = false; }
            }
            if ($hasDegreeCol === null) {
                try {
                    $chk = $pdo->query("SHOW COLUMNS FROM fee_transactions LIKE 'degree_student_id'");
                    $hasDegreeCol = (bool)$chk->fetch();
                } catch (\Exception $e) { $hasDegreeCol = false; }
            }
            if ($hasCandidateCol === null) {
                try {
                    $chk = $pdo->query("SHOW COLUMNS FROM fee_transactions LIKE 'candidate_id'");
                    $hasCandidateCol = (bool)$chk->fetch();
                } catch (\Exception $e) { $hasCandidateCol = false; }
            }

            $cols = ['student_id', 'library_student_id', 'student_type', 'month_year', 'amount', 'status', 'recipient_name', 'depositor_name'];
            $vals = [':student_id', ':library_student_id', ':student_type', ':month_year', ':amount', ':status', ':recipient_name', ':depositor_name'];
            $upd  = ['month_year = VALUES(month_year)', 'amount = VALUES(amount)', 'status = VALUES(status)', 'recipient_name = VALUES(recipient_name)', 'depositor_name = VALUES(depositor_name)', 'created_at = CURRENT_TIMESTAMP'];
            if ($hasBatchCol) {
                $cols[] = 'batch_id'; $vals[] = ':batch_id';
                $upd[] = 'batch_id = VALUES(batch_id)';
            }
            if ($hasDegreeCol) {
                $cols[] = 'degree_student_id'; $vals[] = ':degree_student_id';
            }
            if ($hasCandidateCol) {
                $cols[] = 'candidate_id'; $vals[] = ':candidate_id';
            }
            $colList = implode(', ', $cols);
            $valList = implode(', ', $vals);
            $updSet = implode(', ', $upd);

            $upsertStmt = $pdo->prepare("
                INSERT INTO fee_transactions ($colList)
                VALUES ($valList)
                ON DUPLICATE KEY UPDATE $updSet
            ");

            foreach ($months as $m) {
                $mAmt = $input['single_amount'] ?? $singleAmount;
                $params = [
                    ':student_id'           => $studentId,
                    ':library_student_id'   => $libraryStudentId,
                    ':student_type'         => $input['student_type'],
                    ':month_year'           => $m,
                    ':amount'               => $mAmt,
                    ':status'               => $status,
                    ':recipient_name'       => $recipientName,
                    ':depositor_name'       => $depositorName
                ];
                if ($hasBatchCol) {
                    $params[':batch_id'] = $batchId;
                }
                if ($hasDegreeCol) {
                    $params[':degree_student_id'] = $degreeStudentId;
                }
                if ($hasCandidateCol) {
                    $params[':candidate_id'] = $candidateId;
                }
                $upsertStmt->execute($params);
                $ids[] = $pdo->lastInsertId();
                $inserted++;
            }

            echo json_encode([
                'success'  => true,
                'message'  => "$inserted month(s) saved.",
                'batch_id' => $batchId,
                'ids'      => $ids
            ]);
            break;

        // ---------- DELETE: remove fee transaction ----------
        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Transaction ID required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM fee_transactions WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            if ($stmt->rowCount()) {
                echo json_encode(['success' => true, 'message' => 'Transaction deleted.']);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Transaction not found.']);
            }
            break;

        default:
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
}
