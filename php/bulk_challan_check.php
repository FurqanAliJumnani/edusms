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
                c.batch,
                s.duration,
                s.enroll_date,
                s.completion_date,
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
        $courseStudents = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($courseStudents as &$cs) {
            $cs['unpaid_months'] = [];
            $cs['has_unpaid'] = false;
            if (!empty($cs['enroll_date'])) {
                $start = new DateTime($cs['enroll_date']);
                $start->modify('first day of this month');
                $now = new DateTime();
                $interval = new DateInterval('P1M');
                $period = new DatePeriod($start, $interval, $now);
                $paidMonths = [];
                $pStmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE student_id = ? AND student_type = 'course' AND status = 'paid' AND institute_id = $tid");
                $pStmt->execute([$cs['source_id']]);
                while ($row = $pStmt->fetch(PDO::FETCH_ASSOC)) {
                    $paidMonths[] = $row['month_year'];
                }
                $unpaid = [];
                foreach ($period as $dt) {
                    $label = $dt->format('F Y');
                    if (!in_array($label, $paidMonths)) {
                        $unpaid[] = $label;
                    }
                }
                $cs['unpaid_months'] = $unpaid;
                $cs['has_unpaid'] = count($unpaid) > 0;
            }
        }
        unset($cs);
        $allStudents = array_merge($allStudents, $courseStudents);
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
                '' AS batch,
                '' AS duration,
                ls.enroll_date,
                NULL AS completion_date,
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
        $libraryStudents = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($libraryStudents as &$ls) {
            $ls['unpaid_months'] = [];
            $ls['has_unpaid'] = false;
            if (!empty($ls['enroll_date'])) {
                $start = new DateTime($ls['enroll_date']);
                $start->modify('first day of this month');
                $now = new DateTime();
                $interval = new DateInterval('P1M');
                $period = new DatePeriod($start, $interval, $now);
                $paidMonths = [];
                $pStmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE library_student_id = ? AND student_type = 'library' AND status = 'paid' AND institute_id = $tid");
                $pStmt->execute([$ls['source_id']]);
                while ($row = $pStmt->fetch(PDO::FETCH_ASSOC)) {
                    $paidMonths[] = $row['month_year'];
                }
                $unpaid = [];
                foreach ($period as $dt) {
                    $label = $dt->format('F Y');
                    if (!in_array($label, $paidMonths)) {
                        $unpaid[] = $label;
                    }
                }
                $ls['unpaid_months'] = $unpaid;
                $ls['has_unpaid'] = count($unpaid) > 0;
            }
        }
        unset($ls);
        $allStudents = array_merge($allStudents, $libraryStudents);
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
                '' AS batch,
                ds.duration,
                ds.enroll_date,
                ds.completion_date,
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
        $degreeStudents = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($degreeStudents as &$ds) {
            $ds['unpaid_months'] = [];
            $ds['has_unpaid'] = false;
            if (!empty($ds['enroll_date'])) {
                $start = new DateTime($ds['enroll_date']);
                $start->modify('first day of this month');
                $now = new DateTime();
                $interval = new DateInterval('P1M');
                $period = new DatePeriod($start, $interval, $now);
                $paidMonths = [];
                $pStmt = $pdo->prepare("SELECT month_year FROM fee_transactions WHERE degree_student_id = ? AND student_type = 'degree' AND status = 'paid' AND institute_id = $tid");
                $pStmt->execute([$ds['source_id']]);
                while ($row = $pStmt->fetch(PDO::FETCH_ASSOC)) {
                    $paidMonths[] = $row['month_year'];
                }
                $unpaid = [];
                foreach ($period as $dt) {
                    $label = $dt->format('F Y');
                    if (!in_array($label, $paidMonths)) {
                        $unpaid[] = $label;
                    }
                }
                $ds['unpaid_months'] = $unpaid;
                $ds['has_unpaid'] = count($unpaid) > 0;
            }
        }
        unset($ds);
        $allStudents = array_merge($allStudents, $degreeStudents);
    }

    // Apply month_year filter
    if ($month_year !== '') {
        $allStudents = array_filter($allStudents, function ($s) use ($month_year) {
            return in_array($month_year, $s['unpaid_months']);
        });
        $allStudents = array_values($allStudents);
    }

    // Apply fee_status filter
    if ($fee_status !== '' && $fee_status !== 'all') {
        $allStudents = array_filter($allStudents, function ($s) use ($fee_status) {
            if ($fee_status === 'unpaid') return $s['has_unpaid'];
            if ($fee_status === 'paid') return !$s['has_unpaid'] && !empty($s['last_paid_month']);
            return true;
        });
        $allStudents = array_values($allStudents);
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
