<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();
header('Content-Type: application/json');

try {
    $course_id = $_GET['course_id'] ?? '';
    $batch = $_GET['batch'] ?? '';
    $month_year = $_GET['month_year'] ?? '';
    $fee_status = $_GET['fee_status'] ?? '';
    $search = $_GET['search'] ?? '';

    $allStudents = [];

    $fetchCourse = ($course_id === '' || $course_id === 'all' || is_numeric($course_id));
    $fetchLibrary = ($course_id === '' || $course_id === 'all' || $course_id === 'library');
    $fetchDegree = ($course_id === '' || $course_id === 'all' || is_numeric($course_id));

    // Helper: get unpaid months for a student
    function getUnpaidMonths($pdo, $table, $idCol, $studentId, $tid) {
        $result = ['months' => [], 'has_unpaid' => false];
        $stmt = $pdo->prepare("SELECT enroll_date FROM $table WHERE id = ? AND institute_id = $tid");
        $stmt->execute([$studentId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row || empty($row['enroll_date'])) return $result;

        $enroll = $row['enroll_date'];
        if ($enroll === '0000-00-00') return $result;

        try {
            $start = new DateTime($enroll);
            $start->modify('first day of this month');
            $now = new DateTime();
            if ($start > $now) return $result;
            $interval = new DateInterval('P1M');
            $period = new DatePeriod($start, $interval, $now);

            $paidMonths = [];
            $pStmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE $idCol = ? AND status = 'paid' AND institute_id = $tid");
            $pStmt->execute([$studentId]);
            while ($r = $pStmt->fetch(PDO::FETCH_ASSOC)) {
                $paidMonths[] = $r['month_year'];
            }

            $unpaid = [];
            foreach ($period as $dt) {
                $label = $dt->format('F Y');
                if (!in_array($label, $paidMonths)) {
                    $unpaid[] = $label;
                }
            }
            $result['months'] = $unpaid;
            $result['has_unpaid'] = count($unpaid) > 0;
        } catch (Exception $e) {
            // Skip date calculation errors
        }
        return $result;
    }

    // ---- Course students ----
    if ($fetchCourse) {
        $cWhere = '';
        $cParams = [];
        if (is_numeric($course_id)) {
            $cWhere .= " AND s.course_id = :cid";
            $cParams[':cid'] = (int)$course_id;
        }
        if ($batch !== '') {
            $cWhere .= " AND c.batch = :batch";
            $cParams[':batch'] = $batch;
        }
        if (!empty($search)) {
            $cWhere .= " AND (s.student_name LIKE :csearch OR s.father_name LIKE :csearch2)";
            $s = '%' . $search . '%';
            $cParams[':csearch'] = $s;
            $cParams[':csearch2'] = $s;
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
                COALESCE(s.base_fee, c.fees) AS base_fee,
                s.admission_fee,
                s.admission_waiver,
                (SELECT ft.month_year FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                (SELECT ft.status FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.institute_id = s.institute_id ORDER BY ft.created_at DESC LIMIT 1) AS last_status
            FROM students s
            JOIN courses c ON c.id = s.course_id AND c.institute_id = s.institute_id
            WHERE 1=1 AND s.institute_id = $tid $cWhere
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($cParams);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $info = getUnpaidMonths($pdo, 'students', 'student_id', $r['source_id'], $tid);
            $r['unpaid_months'] = $info['months'];
            $r['has_unpaid'] = $info['has_unpaid'];
        }
        unset($r);
        $allStudents = array_merge($allStudents, $rows);
    }

    // ---- Library students ----
    if ($fetchLibrary) {
        $lWhere = '';
        $lParams = [];
        if (!empty($search)) {
            $lWhere .= " AND (ls.student_name LIKE :lsearch OR ls.father_name LIKE :lsearch2)";
            $s = '%' . $search . '%';
            $lParams[':lsearch'] = $s;
            $lParams[':lsearch2'] = $s;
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
                ls.fees AS base_fee,
                ls.admission_fee,
                ls.admission_fee_waiver AS admission_waiver,
                (SELECT ft.month_year FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                (SELECT ft.status FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.institute_id = ls.institute_id ORDER BY ft.created_at DESC LIMIT 1) AS last_status
            FROM library_students ls
            WHERE 1=1 AND ls.institute_id = $tid $lWhere
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($lParams);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $info = getUnpaidMonths($pdo, 'library_students', 'library_student_id', $r['source_id'], $tid);
            $r['unpaid_months'] = $info['months'];
            $r['has_unpaid'] = $info['has_unpaid'];
        }
        unset($r);
        $allStudents = array_merge($allStudents, $rows);
    }

    // ---- Degree students ----
    if ($fetchDegree) {
        $dWhere = '';
        $dParams = [];
        if (is_numeric($course_id)) {
            $dpCheck = $pdo->prepare("SELECT COUNT(*) FROM degree_programs WHERE id = ? AND institute_id = $tid");
            $dpCheck->execute([(int)$course_id]);
            if ($dpCheck->fetchColumn() > 0) {
                $dWhere .= " AND ds.degree_program_id = :dpid";
                $dParams[':dpid'] = (int)$course_id;
            }
        }
        if (!empty($search)) {
            $dWhere .= " AND (ds.student_name LIKE :dsearch OR ds.father_name LIKE :dsearch2)";
            $s = '%' . $search . '%';
            $dParams[':dsearch'] = $s;
            $dParams[':dsearch2'] = $s;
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
                COALESCE(ds.base_fee, dp.fees) AS base_fee,
                ds.admission_fee,
                ds.admission_waiver,
                (SELECT ft.month_year FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id AND ft.status = 'paid' ORDER BY ft.created_at DESC LIMIT 1) AS last_paid_month,
                (SELECT ft.status FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.institute_id = ds.institute_id ORDER BY ft.created_at DESC LIMIT 1) AS last_status
            FROM degree_students ds
            JOIN degree_programs dp ON dp.id = ds.degree_program_id AND dp.institute_id = ds.institute_id
            WHERE 1=1 AND ds.institute_id = $tid $dWhere
        ";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($dParams);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $info = getUnpaidMonths($pdo, 'degree_students', 'degree_student_id', $r['source_id'], $tid);
            $r['unpaid_months'] = $info['months'];
            $r['has_unpaid'] = $info['has_unpaid'];
        }
        unset($r);
        $allStudents = array_merge($allStudents, $rows);
    }

    // Apply month_year filter
    if ($month_year !== '') {
        $filtered = [];
        foreach ($allStudents as $s) {
            if (in_array($month_year, $s['unpaid_months'])) {
                $filtered[] = $s;
            }
        }
        $allStudents = $filtered;
    }

    // Apply fee_status filter
    if ($fee_status !== '' && $fee_status !== 'all') {
        $filtered = [];
        foreach ($allStudents as $s) {
            if ($fee_status === 'unpaid' && $s['has_unpaid']) {
                $filtered[] = $s;
            } elseif ($fee_status === 'paid' && !$s['has_unpaid'] && !empty($s['last_paid_month'])) {
                $filtered[] = $s;
            }
        }
        $allStudents = $filtered;
    }

    echo json_encode([
        'success' => true,
        'students' => $allStudents,
        'total' => count($allStudents)
    ]);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
