<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();
ensureBatchSchema($pdo);

// Auto-migrate schema if missing columns
ensureStudentsSchema($pdo);
ensureLibrarySchema($pdo);
ensureDegreeSchema($pdo);
ensureFeeTransactionSchema($pdo);
ensureCandidatesSchema($pdo);

// Auto-create tables on first access
try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS candidates (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_name VARCHAR(255) NOT NULL,
        father_name VARCHAR(255) DEFAULT '',
        current_education VARCHAR(255) DEFAULT '',
        age INT DEFAULT 0,
        whatsapp_number VARCHAR(50) DEFAULT '',
        parents_whatsapp_number VARCHAR(50) DEFAULT '',
        address TEXT,
        admission_fee DECIMAL(10,2) DEFAULT 0,
        admission_waiver DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS candidate_courses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        candidate_id INT NOT NULL,
        course_id INT DEFAULT NULL,
        is_library TINYINT(1) DEFAULT 0,
        fees DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Setup error: ' . $e->getMessage()]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

try {

    // ---------- GET single record for editing ----------
    if ($method === 'GET' && $action === 'get') {
        $id = (int)($_GET['id'] ?? 0);
        $source = $_GET['source'] ?? '';
        if (!$id || !$source) {
            echo json_encode(['success' => false, 'message' => 'ID and source required.']);
            exit;
        }
        $data = null;
        if ($source === 'course') {
            $stmt = $pdo->prepare("SELECT s.*, c.name AS course_name, c.code AS course_code, c.fees AS course_fees FROM students s JOIN courses c ON c.id = s.course_id AND c.institute_id = s.institute_id WHERE s.id = ? AND s.institute_id = $tid");
            $stmt->execute([$id]);
            $r = $stmt->fetch();
            if ($r) {
                $data = [
                    'id' => $r['id'], 'source' => 'course',
                    'student_name' => $r['student_name'], 'father_name' => $r['father_name'] ?? '',
                    'current_education' => $r['current_education'] ?? '', 'age' => (int)($r['age'] ?? 0),
                    'whatsapp_number' => $r['whatsapp_number'] ?? '',
                    'parents_whatsapp_number' => $r['parents_whatsapp_number'] ?? '',
                    'address' => $r['address'] ?? '',
                    'admission_fee' => (float)($r['admission_fee'] ?? 0),
                    'admission_waiver' => (float)($r['admission_waiver'] ?? 0),
                    'base_fee' => (float)($r['base_fee'] ?? 0),
                    'course_id' => (int)$r['course_id'],
                    'batch_id' => $r['batch_id'] ? (int)$r['batch_id'] : null,
                    'enroll_date' => $r['enroll_date'] ?? '',
                    'completion_date' => $r['completion_date'] ?? '',
                    'status' => $r['status'] ?? 'active',
                    'courses' => [['course_id' => (int)$r['course_id'], 'is_library' => 0, 'fees' => (float)($r['base_fee'] ?: $r['course_fees'])]]
                ];
            }
        } elseif ($source === 'library') {
            $stmt = $pdo->prepare("SELECT * FROM library_students WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            $r = $stmt->fetch();
            if ($r) {
                $data = [
                    'id' => $r['id'], 'source' => 'library',
                    'student_name' => $r['student_name'], 'father_name' => $r['father_name'] ?? '',
                    'current_education' => $r['current_education'] ?? '', 'age' => 0,
                    'whatsapp_number' => $r['whatsapp_number'] ?? '',
                    'parents_whatsapp_number' => '', 'address' => '',
                    'admission_fee' => (float)($r['admission_fee'] ?? 0),
                    'admission_waiver' => (float)($r['admission_fee_waiver'] ?? 0),
                    'base_fee' => (float)($r['fees'] ?? 0),
                    'enroll_date' => $r['enroll_date'] ?? '',
                    'status' => $r['status'] ?? 'active',
                    'courses' => [['is_library' => 1, 'fees' => (float)($r['fees'] ?? 0)]]
                ];
            }
        } elseif ($source === 'degree') {
            $stmt = $pdo->prepare("SELECT ds.*, dp.name AS prog_name, dp.fees AS prog_fees FROM degree_students ds JOIN degree_programs dp ON dp.id = ds.degree_program_id AND dp.institute_id = ds.institute_id WHERE ds.id = ? AND ds.institute_id = $tid");
            $stmt->execute([$id]);
            $r = $stmt->fetch();
            if ($r) {
                $data = [
                    'id' => $r['id'], 'source' => 'degree',
                    'student_name' => $r['student_name'], 'father_name' => $r['father_name'] ?? '',
                    'current_education' => $r['current_education'] ?? '', 'age' => 0,
                    'whatsapp_number' => $r['whatsapp_number'] ?? '',
                    'parents_whatsapp_number' => $r['parents_whatsapp_number'] ?? '',
                    'address' => $r['address'] ?? '',
                    'admission_fee' => (float)($r['admission_fee'] ?? 0),
                    'admission_waiver' => (float)($r['admission_waiver'] ?? 0),
                    'base_fee' => (float)($r['base_fee'] ?? 0),
                    'course_id' => (int)$r['degree_program_id'],
                    'enroll_date' => $r['enroll_date'] ?? '',
                    'completion_date' => $r['completion_date'] ?? '',
                    'status' => $r['status'] ?? 'active',
                    'courses' => [['course_id' => (int)$r['degree_program_id'], 'is_library' => 0, 'fees' => (float)($r['base_fee'] ?: $r['prog_fees'])]]
                ];
            }
        } elseif ($source === 'candidate') {
            $stmt = $pdo->prepare("SELECT c.* FROM candidates c WHERE c.id = ? AND c.institute_id = $tid");
            $stmt->execute([$id]);
            $r = $stmt->fetch();
            if ($r) {
                $cStmt = $pdo->prepare("SELECT cc.id, cc.course_id, cc.is_library, cc.fees, IFNULL(co.name, 'Library') AS course_name, IFNULL(co.code, 'LIB') AS course_code FROM candidate_courses cc LEFT JOIN courses co ON co.id = cc.course_id AND co.institute_id = cc.institute_id WHERE cc.candidate_id = ? AND cc.institute_id = $tid");
                $cStmt->execute([$id]);
                $courses = $cStmt->fetchAll();
                $data = [
                    'id' => $r['id'], 'source' => 'candidate',
                    'student_name' => $r['student_name'], 'father_name' => $r['father_name'] ?? '',
                    'current_education' => $r['current_education'] ?? '', 'age' => (int)($r['age'] ?? 0),
                    'whatsapp_number' => $r['whatsapp_number'] ?? '',
                    'parents_whatsapp_number' => $r['parents_whatsapp_number'] ?? '',
                    'address' => $r['address'] ?? '',
                    'admission_fee' => (float)($r['admission_fee'] ?? 0),
                    'admission_waiver' => (float)($r['admission_waiver'] ?? 0),
                    'base_fee' => 0,
                    'enroll_date' => $r['enroll_date'] ?? '',
                    'status' => $r['status'] ?? 'active',
                    'courses' => array_map(function ($c) {
                        return ['id' => (int)$c['id'], 'course_id' => $c['course_id'] ? (int)$c['course_id'] : null, 'is_library' => (int)$c['is_library'], 'fees' => (float)$c['fees'], 'course_name' => $c['course_name'], 'course_code' => $c['course_code']];
                    }, $courses)
                ];
            }
        }
        echo json_encode(['success' => !!$data, 'data' => $data]);
        exit;
    }

    // ---------- POST: update status only ----------
    if ($method === 'POST' && $action === 'status') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = (int)($input['id'] ?? 0);
        $source = $input['source'] ?? '';
        $status = in_array($input['status'] ?? '', ['active', 'completed', 'left']) ? $input['status'] : '';
        $tables = ['course' => 'students', 'library' => 'library_students', 'degree' => 'degree_students', 'candidate' => 'candidates'];
        if (!$id || !isset($tables[$source]) || !$status) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => 'ID, source and valid status required.']);
            exit;
        }
        $stmt = $pdo->prepare("UPDATE {$tables[$source]} SET status = :st WHERE id = :id AND institute_id = $tid");
        $stmt->execute([':st' => $status, ':id' => $id]);
        echo json_encode(['success' => true, 'message' => 'Status updated to ' . $status . '.']);
        exit;
    }

    // ---------- Delete single record ----------
    if ($method === 'DELETE' && !empty($_GET['action']) && $_GET['action'] === 'delete') {
        $id = (int)($_GET['id'] ?? 0);
        $source = $_GET['source'] ?? '';
        if (!$id || !$source) {
            echo json_encode(['success' => false, 'message' => 'ID and source required.']);
            exit;
        }
        $table = '';
        $feeCol = '';
        if ($source === 'course') { $table = 'students'; $feeCol = 'student_id'; }
        elseif ($source === 'library') { $table = 'library_students'; $feeCol = 'library_student_id'; }
        elseif ($source === 'degree') { $table = 'degree_students'; $feeCol = 'degree_student_id'; }
        elseif ($source === 'candidate') {
            $pdo->prepare("DELETE FROM candidate_courses WHERE candidate_id = ? AND institute_id = $tid")->execute([$id]);
            $pdo->prepare("DELETE FROM fee_transactions WHERE candidate_id = ? AND student_type = 'candidate' AND institute_id = $tid")->execute([$id]);
            $stmt = $pdo->prepare("DELETE FROM candidates WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            echo json_encode(['success' => true, 'message' => 'Deleted.']);
            exit;
        }
        if ($table) {
            if ($feeCol) {
                $pdo->prepare("DELETE FROM fee_transactions WHERE {$feeCol} = ? AND student_type = ? AND institute_id = $tid")->execute([$id, $source]);
            }
            $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            echo json_encode(['success' => true, 'message' => 'Deleted.']);
            exit;
        }
        echo json_encode(['success' => false, 'message' => 'Invalid source.']);
        exit;
    }

    switch ($method) {
        // ---------- GET ----------
        case 'GET':
            $filter = $_GET['course_id'] ?? '';
            $search = $_GET['search'] ?? '';

            // Build unified data from all sources
            $all = [];

            // 1. Course students (students table)
            $sSql = "SELECT s.id, 'course' AS source, s.student_name, s.father_name, s.current_education, s.age, s.whatsapp_number, s.parents_whatsapp_number, s.address, s.enroll_date AS created_at, s.course_id, s.batch_id, s.status, c.name AS course_name, c.code AS course_code, b.batch_name, COALESCE(s.base_fee, c.fees) AS fees FROM students s JOIN courses c ON c.id = s.course_id AND c.institute_id = s.institute_id LEFT JOIN batches b ON b.id = s.batch_id AND b.institute_id = s.institute_id";
            $sWhere = ["s.institute_id = $tid"]; $sParams = [];
            if (is_numeric($filter) && $filter > 0) {
                $sWhere[] = "s.course_id = :s_course_id";
                $sParams[':s_course_id'] = (int)$filter;
            }
            if (!empty($_GET['batch_id']) && is_numeric($_GET['batch_id']) && (int)$_GET['batch_id'] > 0) {
                $sWhere[] = "s.batch_id = :s_batch";
                $sParams[':s_batch'] = (int)$_GET['batch_id'];
            }
            if (!empty($search)) {
                $sWhere[] = "(s.student_name LIKE :s_search OR s.father_name LIKE :s_search2 OR s.whatsapp_number LIKE :s_search3)";
                $ss = '%' . $search . '%';
                $sParams[':s_search'] = $ss; $sParams[':s_search2'] = $ss; $sParams[':s_search3'] = $ss;
            }
            if ($sWhere) $sSql .= " WHERE " . implode(" AND ", $sWhere);
            $sSql .= " ORDER BY s.created_at DESC";
            $sStmt = $pdo->prepare($sSql);
            $sStmt->execute($sParams);
            foreach ($sStmt->fetchAll() as $r) {
                $all[] = [
                    'id'         => $r['id'],
                    'source'     => 'course',
                    'student_name' => $r['student_name'],
                    'father_name'  => $r['father_name'] ?? '',
                    'current_education' => $r['current_education'] ?? '',
                    'age'        => (int)($r['age'] ?? 0),
                    'whatsapp_number' => $r['whatsapp_number'] ?? '',
                    'parents_whatsapp_number' => $r['parents_whatsapp_number'] ?? '',
                    'address'    => $r['address'] ?? '',
                    'created_at' => $r['created_at'],
                    'status'     => $r['status'] ?? 'active',
                    'batch_id'   => $r['batch_id'] ? (int)$r['batch_id'] : null,
                    'batch_name' => $r['batch_name'] ?? '',
                    'courses'    => [['course_id' => (int)$r['course_id'], 'is_library' => 0, 'fees' => (float)($r['fees'] ?? 0), 'course_name' => $r['course_name'], 'course_code' => $r['course_code']]],
                    'courses_display' => $r['course_name']
                ];
            }

            // 2. Library students
            if ($filter !== 'course' && !(is_numeric($filter) && $filter > 0)) {
                $lSql = "SELECT ls.id, 'library' AS source, ls.student_name, ls.father_name, ls.current_education, 0 AS age, ls.whatsapp_number, '' AS parents_whatsapp_number, '' AS address, ls.enroll_date AS created_at, ls.status, ls.fees FROM library_students ls";
                $lWhere = ["ls.institute_id = $tid"]; $lParams = [];
                if (!empty($search)) {
                    $lWhere[] = "(ls.student_name LIKE :l_search OR ls.father_name LIKE :l_search2 OR ls.whatsapp_number LIKE :l_search3)";
                    $ls = '%' . $search . '%';
                    $lParams[':l_search'] = $ls; $lParams[':l_search2'] = $ls; $lParams[':l_search3'] = $ls;
                }
                if ($lWhere) $lSql .= " WHERE " . implode(" AND ", $lWhere);
                $lSql .= " ORDER BY ls.created_at DESC";
                $lStmt = $pdo->prepare($lSql);
                $lStmt->execute($lParams);
                foreach ($lStmt->fetchAll() as $r) {
                    $all[] = [
                        'id'         => $r['id'],
                        'source'     => 'library',
                        'student_name' => $r['student_name'],
                        'father_name'  => $r['father_name'] ?? '',
                        'current_education' => $r['current_education'] ?? '',
                        'age'        => 0,
                        'whatsapp_number' => $r['whatsapp_number'] ?? '',
                        'parents_whatsapp_number' => '',
                        'address'    => '',
                        'created_at' => $r['created_at'],
                        'status'     => $r['status'] ?? 'active',
                        'courses'    => [['course_id' => null, 'is_library' => 1, 'fees' => (float)($r['fees'] ?? 0), 'course_name' => 'Library', 'course_code' => 'LIB']],
                        'courses_display' => 'Library'
                    ];
                }
            }

            // 3. Degree students
            if ($filter !== 'course' && $filter !== 'library') {
                $dSql = "SELECT ds.id, 'degree' AS source, ds.student_name, ds.father_name, ds.current_education, 0 AS age, ds.parents_whatsapp_number AS whatsapp_number, '' AS parents_whatsapp_number2, '' AS address, ds.enroll_date AS created_at, ds.status, dp.name AS prog_name, dp.id AS prog_id, COALESCE(ds.base_fee, dp.fees) AS fees FROM degree_students ds JOIN degree_programs dp ON dp.id = ds.degree_program_id AND dp.institute_id = ds.institute_id";
                $dWhere = ["ds.institute_id = $tid"]; $dParams = [];
                if (is_numeric($filter) && $filter > 0) {
                    $dWhere[] = "ds.degree_program_id = :d_prog_id";
                    $dParams[':d_prog_id'] = (int)$filter;
                }
                if (!empty($search)) {
                    $dWhere[] = "(ds.student_name LIKE :d_search OR ds.father_name LIKE :d_search2)";
                    $ds = '%' . $search . '%';
                    $dParams[':d_search'] = $ds; $dParams[':d_search2'] = $ds;
                }
                if ($dWhere) $dSql .= " WHERE " . implode(" AND ", $dWhere);
                $dSql .= " ORDER BY ds.created_at DESC";
                $dStmt = $pdo->prepare($dSql);
                $dStmt->execute($dParams);
                foreach ($dStmt->fetchAll() as $r) {
                    $all[] = [
                        'id'         => $r['id'],
                        'source'     => 'degree',
                        'student_name' => $r['student_name'],
                        'father_name'  => $r['father_name'] ?? '',
                        'current_education' => $r['current_education'] ?? '',
                        'age'        => 0,
                        'whatsapp_number' => $r['whatsapp_number'] ?? '',
                        'parents_whatsapp_number' => '',
                        'address'    => '',
                        'created_at' => $r['created_at'],
                        'status'     => $r['status'] ?? 'active',
                        'courses'    => [['course_id' => (int)$r['prog_id'], 'is_library' => 0, 'fees' => (float)($r['fees'] ?? 0), 'course_name' => $r['prog_name'], 'course_code' => 'DEG']],
                        'courses_display' => $r['prog_name']
                    ];
                }
            }

            // 4. Candidates (multi-course)
            $cSql = "SELECT c.*, GROUP_CONCAT(
                        JSON_OBJECT('id', cc.id, 'course_id', cc.course_id, 'is_library', cc.is_library, 'fees', cc.fees, 'course_name', IFNULL(co.name, 'Library'), 'course_code', IFNULL(co.code, 'LIB'))
                    ) AS courses_json
                    FROM candidates c
                    LEFT JOIN candidate_courses cc ON cc.candidate_id = c.id AND cc.institute_id = c.institute_id
                    LEFT JOIN courses co ON co.id = cc.course_id AND co.institute_id = cc.institute_id";
            $cWhere = ["c.institute_id = $tid"]; $cParams = [];
            if ($filter === 'library') {
                $cWhere[] = "cc.is_library = 1";
            } elseif (is_numeric($filter) && $filter > 0) {
                $cWhere[] = "cc.course_id = :c_course_id";
                $cParams[':c_course_id'] = (int)$filter;
            }
            if (!empty($search)) {
                $cWhere[] = "(c.student_name LIKE :c_search OR c.father_name LIKE :c_search2 OR c.whatsapp_number LIKE :c_search3)";
                $cs = '%' . $search . '%';
                $cParams[':c_search'] = $cs; $cParams[':c_search2'] = $cs; $cParams[':c_search3'] = $cs;
            }
            if ($cWhere) $cSql .= " WHERE " . implode(" AND ", $cWhere);
            $cSql .= " GROUP BY c.id ORDER BY c.created_at DESC";
            $cStmt = $pdo->prepare($cSql);
            $cStmt->execute($cParams);
            foreach ($cStmt->fetchAll() as $r) {
                $courses = [];
                if ($r['courses_json']) {
                    $raw = '[' . $r['courses_json'] . ']';
                    $parsed = json_decode($raw, true);
                    if (is_array($parsed)) $courses = $parsed;
                }
                $names = [];
                foreach ($courses as $cc) $names[] = $cc['course_name'] ?? 'Library';
                $all[] = [
                    'id'         => $r['id'],
                    'source'     => 'candidate',
                    'student_name' => $r['student_name'],
                    'father_name'  => $r['father_name'] ?? '',
                    'current_education' => $r['current_education'] ?? '',
                    'age'        => (int)($r['age'] ?? 0),
                    'whatsapp_number' => $r['whatsapp_number'] ?? '',
                    'parents_whatsapp_number' => $r['parents_whatsapp_number'] ?? '',
                    'address'    => $r['address'] ?? '',
                    'admission_fee' => (float)($r['admission_fee'] ?? 0),
                    'admission_waiver' => (float)($r['admission_waiver'] ?? 0),
                    'created_at' => $r['created_at'],
                    'status'     => $r['status'] ?? 'active',
                    'courses'    => $courses,
                    'courses_display' => implode(', ', $names)
                ];
            }

            // Sort by created_at DESC
            usort($all, function ($a, $b) { return strcmp($b['created_at'] ?? '', $a['created_at'] ?? ''); });

            echo json_encode(['success' => true, 'candidates' => $all]);
            break;

        // ---------- POST: add ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['student_name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student name is required.']);
                exit;
            }

            $courses = $input['courses'] ?? [];
            $isLibrary = !empty($courses) && count($courses) === 1 && !empty($courses[0]['is_library']);
            $isSingleCourse = !empty($courses) && count($courses) === 1 && empty($courses[0]['is_library']);
            $baseFee = (float)($input['base_fee'] ?? 0);
            $enrollDate = $input['enroll_date'] ?? date('Y-m-d');
            $completionDate = $input['completion_date'] ?? '';

            // Route to appropriate table
            if ($isSingleCourse) {
                // Save to students table (single course enrollment)
                $courseId = (int)$courses[0]['course_id'];
                $fee = $baseFee ?: ((float)($courses[0]['fees'] ?? 0));

                // Validate batch belongs to this course
                $batchId = null;
                if (!empty($input['batch_id'])) {
                    $bc = $pdo->prepare("SELECT COUNT(*) FROM batches WHERE id = ? AND course_id = ? AND institute_id = $tid");
                    $bc->execute([(int)$input['batch_id'], $courseId]);
                    if ($bc->fetchColumn() > 0) $batchId = (int)$input['batch_id'];
                }

                // Duplicate check
                $dc = $pdo->prepare("SELECT COUNT(*) FROM students WHERE student_name = :sn AND father_name = :fn AND course_id = :ci AND institute_id = $tid");
                $dc->execute([':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '', ':ci' => $courseId]);
                if ($dc->fetchColumn() > 0) {
                    echo json_encode(['success' => false, 'message' => 'Student already enrolled in this course.']);
                    exit;
                }

                $stmt = $pdo->prepare("INSERT INTO students (student_name, father_name, current_education, age, whatsapp_number, parents_whatsapp_number, address, admission_fee, admission_waiver, base_fee, course_id, batch_id, enroll_date, completion_date, status) VALUES (:sn, :fn, :ce, :age, :wn, :pw, :adr, :af, :aw, :bf, :ci, :bi, :ed, :cd, :st)");
                $stmt->execute([
                    ':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '',
                    ':ce' => $input['current_education'] ?? '', ':age' => (int)($input['age'] ?? 0),
                    ':wn' => $input['whatsapp_number'] ?? '', ':pw' => $input['parents_whatsapp_number'] ?? '',
                    ':adr' => $input['address'] ?? '',
                    ':af' => (float)($input['admission_fee'] ?? 0), ':aw' => (float)($input['admission_waiver'] ?? 0),
                    ':bf' => $baseFee, ':ci' => $courseId, ':bi' => $batchId,
                    ':ed' => $enrollDate, ':cd' => $completionDate,
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active'
                ]);
                $sid = $pdo->lastInsertId();
                createInitialFeeRecord($pdo, 'student_id', $sid, $baseFee ?: $fee);
                echo json_encode(['success' => true, 'message' => 'Student added to course.', 'id' => $sid]);
                break;

            } elseif ($isLibrary) {
                // Save to library_students table
                $fee = $baseFee ?: ((float)($courses[0]['fees'] ?? 0));

                $stmt = $pdo->prepare("INSERT INTO library_students (student_name, father_name, current_education, whatsapp_number, fees, admission_fee, admission_fee_waiver, enroll_date, status) VALUES (:sn, :fn, :ce, :wn, :fee, :af, :aw, :ed, :st)");
                $stmt->execute([
                    ':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '',
                    ':ce' => $input['current_education'] ?? '', ':wn' => $input['whatsapp_number'] ?? '',
                    ':fee' => $fee,
                    ':af' => (float)($input['admission_fee'] ?? 0), ':aw' => (float)($input['admission_waiver'] ?? 0),
                    ':ed' => $enrollDate,
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active'
                ]);
                $lid = $pdo->lastInsertId();
                createInitialFeeRecord($pdo, 'library_student_id', $lid, $fee);
                echo json_encode(['success' => true, 'message' => 'Student added to library.', 'id' => $lid]);
                break;

            } else {
                // Multi-course or mix → save to candidates table
                $pdo->beginTransaction();
                try {
                    $stmt = $pdo->prepare("INSERT INTO candidates (student_name, father_name, current_education, age, whatsapp_number, parents_whatsapp_number, address, admission_fee, admission_waiver, status) VALUES (:student_name, :father_name, :current_education, :age, :whatsapp_number, :parents_whatsapp_number, :address, :admission_fee, :admission_waiver, :st)");
                    $stmt->execute([
                        ':student_name' => $input['student_name'],
                        ':father_name' => $input['father_name'] ?? '',
                        ':current_education' => $input['current_education'] ?? '',
                        ':age' => (int)($input['age'] ?? 0),
                        ':whatsapp_number' => $input['whatsapp_number'] ?? '',
                        ':parents_whatsapp_number' => $input['parents_whatsapp_number'] ?? '',
                        ':address' => $input['address'] ?? '',
                        ':admission_fee' => (float)($input['admission_fee'] ?? 0),
                        ':admission_waiver' => (float)($input['admission_waiver'] ?? 0),
                        ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active'
                    ]);
                    $candidateId = $pdo->lastInsertId();

                    $totalMonthly = 0;
                    $cStmt = $pdo->prepare("INSERT INTO candidate_courses (candidate_id, course_id, is_library, fees) VALUES (:candidate_id, :course_id, :is_library, :fees)");
                    foreach ($courses as $course) {
                        $cStmt->execute([
                            ':candidate_id' => $candidateId,
                            ':course_id' => !empty($course['is_library']) ? null : ((int)($course['course_id'] ?? 0) ?: null),
                            ':is_library' => !empty($course['is_library']) ? 1 : 0,
                            ':fees' => (float)($course['fees'] ?? 0)
                        ]);
                        $totalMonthly += (float)($course['fees'] ?? 0);
                    }

                    createInitialFeeRecord($pdo, 'candidate_id', $candidateId, $baseFee ?: $totalMonthly);

                    $pdo->commit();
                    echo json_encode(['success' => true, 'message' => 'Student added with multiple courses.', 'id' => $candidateId]);
                } catch (Exception $e) {
                    $pdo->rollBack();
                    throw $e;
                }
            }
            break;

        // ---------- PUT: update ----------
        case 'PUT':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['id'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student ID is required.']);
                exit;
            }
            $source = $input['source'] ?? 'candidate';
            $id = (int)$input['id'];
            $convert = !empty($input['convert_to_candidate']);

            // If converting from another source to candidate, delete old record and create candidate
            if ($convert) {
                // Delete old record
                $oldTable = '';
                if ($source === 'course') $oldTable = 'students';
                elseif ($source === 'library') $oldTable = 'library_students';
                elseif ($source === 'degree') $oldTable = 'degree_students';
                if ($oldTable) {
                    $pdo->prepare("DELETE FROM $oldTable WHERE id = ? AND institute_id = $tid")->execute([$id]);
                }

                // Insert new candidate record
                $stmt = $pdo->prepare("INSERT INTO candidates (student_name, father_name, current_education, age, whatsapp_number, parents_whatsapp_number, address, admission_fee, admission_waiver, status) VALUES (:sn, :fn, :ce, :age, :wn, :pw, :adr, :af, :aw, :st)");
                $stmt->execute([
                    ':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '',
                    ':ce' => $input['current_education'] ?? '', ':age' => (int)($input['age'] ?? 0),
                    ':wn' => $input['whatsapp_number'] ?? '', ':pw' => $input['parents_whatsapp_number'] ?? '',
                    ':adr' => $input['address'] ?? '',
                    ':af' => (float)($input['admission_fee'] ?? 0), ':aw' => (float)($input['admission_waiver'] ?? 0),
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active'
                ]);
                $candidateId = $pdo->lastInsertId();

                // Insert courses
                $totalMonthly = 0;
                if (!empty($input['courses']) && is_array($input['courses'])) {
                    $cStmt = $pdo->prepare("INSERT INTO candidate_courses (candidate_id, course_id, is_library, fees) VALUES (:cid, :coid, :lib, :fee)");
                    foreach ($input['courses'] as $course) {
                        $cStmt->execute([
                            ':cid' => $candidateId,
                            ':coid' => !empty($course['is_library']) ? null : ((int)($course['course_id'] ?? 0) ?: null),
                            ':lib' => !empty($course['is_library']) ? 1 : 0,
                            ':fee' => (float)($course['fees'] ?? 0)
                        ]);
                        $totalMonthly += (float)($course['fees'] ?? 0);
                    }
                }
                createInitialFeeRecord($pdo, 'candidate_id', $candidateId, (float)($input['base_fee'] ?? 0) ?: $totalMonthly);

                echo json_encode(['success' => true, 'message' => 'Student converted and updated.']);
                break;
            }

            // Update students table for course source
            if ($source === 'course') {
                $courseId = (int)($input['course_id'] ?? ($input['courses'][0]['course_id'] ?? 0));
                $batchId = null;
                if (!empty($input['batch_id'])) {
                    $bc = $pdo->prepare("SELECT COUNT(*) FROM batches WHERE id = ? AND course_id = ? AND institute_id = $tid");
                    $bc->execute([(int)$input['batch_id'], $courseId]);
                    if ($bc->fetchColumn() > 0) $batchId = (int)$input['batch_id'];
                }
                $stmt = $pdo->prepare("UPDATE students SET student_name=:sn, father_name=:fn, current_education=:ce, age=:age, whatsapp_number=:wn, parents_whatsapp_number=:pw, address=:adr, admission_fee=:af, admission_waiver=:aw, base_fee=:bf, course_id=:ci, batch_id=:bi, enroll_date=:ed, completion_date=:cd, status=:st WHERE id=:id AND institute_id = $tid");
                $stmt->execute([
                    ':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '',
                    ':ce' => $input['current_education'] ?? '', ':age' => (int)($input['age'] ?? 0),
                    ':wn' => $input['whatsapp_number'] ?? '', ':pw' => $input['parents_whatsapp_number'] ?? '',
                    ':adr' => $input['address'] ?? '',
                    ':af' => (float)($input['admission_fee'] ?? 0), ':aw' => (float)($input['admission_waiver'] ?? 0),
                    ':bf' => (float)($input['base_fee'] ?? 0), ':ci' => $courseId, ':bi' => $batchId,
                    ':ed' => $input['enroll_date'] ?? '', ':cd' => $input['completion_date'] ?? '',
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active',
                    ':id' => $id
                ]);
                echo json_encode(['success' => true, 'message' => 'Student updated.']);
                break;
            }

            // Update library_students table
            if ($source === 'library') {
                $stmt = $pdo->prepare("UPDATE library_students SET student_name=:sn, father_name=:fn, current_education=:ce, whatsapp_number=:wn, fees=:fee, admission_fee=:af, admission_fee_waiver=:aw, enroll_date=:ed, status=:st WHERE id=:id AND institute_id = $tid");
                $stmt->execute([
                    ':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '',
                    ':ce' => $input['current_education'] ?? '', ':wn' => $input['whatsapp_number'] ?? '',
                    ':fee' => (float)($input['base_fee'] ?? 0),
                    ':af' => (float)($input['admission_fee'] ?? 0), ':aw' => (float)($input['admission_waiver'] ?? 0),
                    ':ed' => $input['enroll_date'] ?? '',
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active',
                    ':id' => $id
                ]);
                echo json_encode(['success' => true, 'message' => 'Student updated.']);
                break;
            }

            // Update degree_students table
            if ($source === 'degree') {
                $stmt = $pdo->prepare("UPDATE degree_students SET student_name=:sn, father_name=:fn, current_education=:ce, whatsapp_number=:wn, parents_whatsapp_number=:pw, address=:adr, admission_fee=:af, admission_waiver=:aw, base_fee=:bf, degree_program_id=:pi, enroll_date=:ed, completion_date=:cd, status=:st WHERE id=:id AND institute_id = $tid");
                $stmt->execute([
                    ':sn' => $input['student_name'], ':fn' => $input['father_name'] ?? '',
                    ':ce' => $input['current_education'] ?? '', ':wn' => $input['whatsapp_number'] ?? '',
                    ':pw' => $input['parents_whatsapp_number'] ?? '', ':adr' => $input['address'] ?? '',
                    ':af' => (float)($input['admission_fee'] ?? 0), ':aw' => (float)($input['admission_waiver'] ?? 0),
                    ':bf' => (float)($input['base_fee'] ?? 0), ':pi' => (int)($input['course_id'] ?? 0),
                    ':ed' => $input['enroll_date'] ?? '', ':cd' => $input['completion_date'] ?? '',
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active',
                    ':id' => $id
                ]);
                echo json_encode(['success' => true, 'message' => 'Student updated.']);
                break;
            }

            // candidate source - same-table update
            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare("UPDATE candidates SET student_name = :student_name, father_name = :father_name, current_education = :current_education, age = :age, whatsapp_number = :whatsapp_number, parents_whatsapp_number = :parents_whatsapp_number, address = :address, admission_fee = :admission_fee, admission_waiver = :admission_waiver, status = :st WHERE id = :id AND institute_id = $tid");
                $stmt->execute([
                    ':student_name' => $input['student_name'],
                    ':father_name' => $input['father_name'] ?? '',
                    ':current_education' => $input['current_education'] ?? '',
                    ':age' => (int)($input['age'] ?? 0),
                    ':whatsapp_number' => $input['whatsapp_number'] ?? '',
                    ':parents_whatsapp_number' => $input['parents_whatsapp_number'] ?? '',
                    ':address' => $input['address'] ?? '',
                    ':admission_fee' => (float)($input['admission_fee'] ?? 0),
                    ':admission_waiver' => (float)($input['admission_waiver'] ?? 0),
                    ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'left']) ? $input['status'] : 'active',
                    ':id' => $id
                ]);

                $pdo->prepare("DELETE FROM candidate_courses WHERE candidate_id = ? AND institute_id = $tid")->execute([$id]);

                if (!empty($input['courses']) && is_array($input['courses'])) {
                    $cStmt = $pdo->prepare("INSERT INTO candidate_courses (candidate_id, course_id, is_library, fees) VALUES (:candidate_id, :course_id, :is_library, :fees)");
                    foreach ($input['courses'] as $course) {
                        $cStmt->execute([
                            ':candidate_id' => $id,
                            ':course_id' => !empty($course['is_library']) ? null : ((int)($course['course_id'] ?? 0) ?: null),
                            ':is_library' => !empty($course['is_library']) ? 1 : 0,
                            ':fees' => (float)($course['fees'] ?? 0)
                        ]);
                    }
                }

                $pdo->commit();
                echo json_encode(['success' => true, 'message' => 'Student updated successfully.']);
            } catch (Exception $e) {
                $pdo->rollBack();
                throw $e;
            }
            break;

        // ---------- DELETE (all sources) ----------
        case 'DELETE':
            $id = (int)($_GET['id'] ?? 0);
            $source = $_GET['source'] ?? 'candidate';
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student ID is required.']);
                exit;
            }
            $map = [
                'course'    => ['table' => 'students',            'fee_col' => 'student_id'],
                'library'   => ['table' => 'library_students',    'fee_col' => 'library_student_id'],
                'degree'    => ['table' => 'degree_students',     'fee_col' => 'degree_student_id'],
                'candidate' => ['table' => 'candidates',          'fee_col' => 'candidate_id']
            ];
            if (!isset($map[$source])) {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => 'Invalid source.']);
                exit;
            }
            $t = $map[$source];
            $pdo->prepare("DELETE FROM fee_transactions WHERE {$t['fee_col']} = ? AND student_type = ? AND institute_id = $tid")->execute([$id, $source]);
            if ($source === 'candidate') {
                $pdo->prepare("DELETE FROM candidate_courses WHERE candidate_id = ? AND institute_id = $tid")->execute([$id]);
            }
            $stmt = $pdo->prepare("DELETE FROM {$t['table']} WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            if ($stmt->rowCount()) {
                echo json_encode(['success' => true, 'message' => 'Student deleted.']);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Student not found.']);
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
