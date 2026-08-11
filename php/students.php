<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-migrate schema if missing columns
ensureStudentsSchema($pdo);
ensureBatchSchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        // ---------- GET: list students (with optional search & course filter) ----------
        case 'GET':
            $where  = [];
            $params = [];

            if (!empty($_GET['course_id'])) {
                $where[]  = "s.course_id = :course_id";
                $params[':course_id'] = (int)$_GET['course_id'];
            }

            if (!empty($_GET['batch_id']) && is_numeric($_GET['batch_id']) && (int)$_GET['batch_id'] > 0) {
                $where[]  = "s.batch_id = :batch_id";
                $params[':batch_id'] = (int)$_GET['batch_id'];
            }

            if (!empty($_GET['search'])) {
                $where[]  = "(s.student_name LIKE :search OR s.whatsapp_number LIKE :search2 OR s.father_name LIKE :search3)";
                $search   = '%' . $_GET['search'] . '%';
                $params[':search']  = $search;
                $params[':search2'] = $search;
                $params[':search3'] = $search;
            }

            $sql = "SELECT s.*, c.name AS course_name, c.code AS course_code, b.batch_name
                    FROM students s
                    JOIN courses c ON c.id = s.course_id AND c.institute_id = s.institute_id
                    LEFT JOIN batches b ON b.id = s.batch_id AND b.institute_id = s.institute_id
                    WHERE s.institute_id = $tid";
            if ($where) {
                $sql .= " AND " . implode(" AND ", $where);
            }
            $sql .= " ORDER BY s.created_at DESC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $students = $stmt->fetchAll();

            echo json_encode(['success' => true, 'students' => $students]);
            break;

        // ---------- POST: add single student or batch ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Invalid input.']);
                exit;
            }

            // Batch insert
            if (isset($input['batch']) && is_array($input['batch'])) {
                $stmt = $pdo->prepare("
                    INSERT INTO students
                        (student_name, father_name, current_education, age, whatsapp_number,
                         parents_whatsapp_number, address, course_id, batch_id, duration,
                         admission_fee, admission_waiver, base_fee, enroll_date, completion_date)
                    VALUES
                        (:student_name, :father_name, :current_education, :age, :whatsapp_number,
                         :parents_whatsapp_number, :address, :course_id, :batch_id, :duration,
                         :admission_fee, :admission_waiver, :base_fee, :enroll_date, :completion_date)
                ");

                $inserted = 0;
                $errors   = [];

                foreach ($input['batch'] as $idx => $row) {
                    if (empty($row['student_name']) || empty($row['course_id'])) {
                        $errors[] = "Row $idx: missing required fields (student_name, course_id)";
                        continue;
                    }
                    // Validate batch belongs to course
                    $batchId = null;
                    if (!empty($row['batch_id'])) {
                        $bc = $pdo->prepare("SELECT COUNT(*) FROM batches WHERE id = ? AND course_id = ? AND institute_id = $tid");
                        $bc->execute([(int)$row['batch_id'], (int)$row['course_id']]);
                        if ($bc->fetchColumn() > 0) $batchId = (int)$row['batch_id'];
                    }
                    // Duplicate check
                    $dc = $pdo->prepare("SELECT COUNT(*) FROM students WHERE student_name = :sn AND father_name = :fn AND course_id = :cid AND institute_id = $tid");
                    $dc->execute([
                        ':sn'  => $row['student_name'],
                        ':fn'  => $row['father_name'] ?? '',
                        ':cid' => (int)$row['course_id']
                    ]);
                    if ($dc->fetchColumn() > 0) {
                        $errors[] = "Row $idx: duplicate â€” '" . $row['student_name'] . "' already enrolled in this course.";
                        continue;
                    }
                    try {
                        $stmt->execute([
                            ':student_name'            => $row['student_name'],
                            ':father_name'             => $row['father_name'] ?? '',
                            ':current_education'       => $row['current_education'] ?? '',
                            ':age'                     => (int)($row['age'] ?? 0),
                            ':whatsapp_number'         => $row['whatsapp_number'] ?? '',
                            ':parents_whatsapp_number' => $row['parents_whatsapp_number'] ?? '',
                            ':address'                 => $row['address'] ?? '',
                            ':course_id'               => (int)$row['course_id'],
                            ':batch_id'                => $batchId,
                            ':duration'                => $row['duration'] ?? '',
                            ':admission_fee'           => (float)($row['admission_fee'] ?? 0),
                            ':admission_waiver'        => (float)($row['admission_waiver'] ?? 0),
                            ':base_fee'                => isset($row['base_fee']) && $row['base_fee'] !== '' ? (float)$row['base_fee'] : null,
                            ':enroll_date'             => $row['enroll_date'] ?? null,
                            ':completion_date'         => $row['completion_date'] ?? null
                        ]);
                        $inserted++;
                        $sid = $pdo->lastInsertId();
                        createInitialFeeRecord($pdo, 'student_id', $sid, $row['base_fee'] ?? 0);
                    } catch (PDOException $e) {
                        $errors[] = "Row $idx: " . $e->getMessage();
                    }
                }

                echo json_encode([
                    'success'  => true,
                    'message'  => "$inserted student(s) added.",
                    'inserted' => $inserted,
                    'errors'   => $errors
                ]);
                exit;
            }

            // Single insert
            if (empty($input['student_name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student name is required.']);
                exit;
            }

            // Validate batch belongs to course
            $batchId = null;
            if (!empty($input['batch_id'])) {
                $bc = $pdo->prepare("SELECT COUNT(*) FROM batches WHERE id = ? AND course_id = ? AND institute_id = $tid");
                $bc->execute([(int)$input['batch_id'], (int)$input['course_id']]);
                if ($bc->fetchColumn() > 0) $batchId = (int)$input['batch_id'];
            }

            // Duplicate check: same name + father name + course
            $dupCheck = $pdo->prepare("SELECT COUNT(*) FROM students WHERE student_name = :sn AND father_name = :fn AND course_id = :cid AND institute_id = $tid");
            $dupCheck->execute([
                ':sn'  => $input['student_name'],
                ':fn'  => $input['father_name'] ?? '',
                ':cid' => (int)$input['course_id']
            ]);
            if ($dupCheck->fetchColumn() > 0) {
                http_response_code(409);
                echo json_encode(['success' => false, 'message' => 'A student with the same name and father name is already enrolled in this course.']);
                exit;
            }

            $stmt = $pdo->prepare("
                INSERT INTO students
                    (student_name, father_name, current_education, age, whatsapp_number,
                     parents_whatsapp_number, address, course_id, batch_id, duration,
                     admission_fee, admission_waiver, base_fee, enroll_date, completion_date)
                VALUES
                    (:student_name, :father_name, :current_education, :age, :whatsapp_number,
                     :parents_whatsapp_number, :address, :course_id, :batch_id, :duration,
                     :admission_fee, :admission_waiver, :base_fee, :enroll_date, :completion_date)
            ");
            $stmt->execute([
                ':student_name'            => $input['student_name'],
                ':father_name'             => $input['father_name'] ?? '',
                ':current_education'       => $input['current_education'] ?? '',
                ':age'                     => (int)($input['age'] ?? 0),
                ':whatsapp_number'         => $input['whatsapp_number'] ?? '',
                ':parents_whatsapp_number' => $input['parents_whatsapp_number'] ?? '',
                ':address'                 => $input['address'] ?? '',
                ':course_id'               => (int)$input['course_id'],
                ':batch_id'                => $batchId,
                ':duration'                => $input['duration'] ?? '',
                ':admission_fee'           => (float)($input['admission_fee'] ?? 0),
                ':admission_waiver'        => (float)($input['admission_waiver'] ?? 0),
                ':base_fee'                => isset($input['base_fee']) && $input['base_fee'] !== '' ? (float)$input['base_fee'] : null,
                ':enroll_date'             => $input['enroll_date'] ?? null,
                ':completion_date'         => $input['completion_date'] ?? null
            ]);

            $sid = $pdo->lastInsertId();
            createInitialFeeRecord($pdo, 'student_id', $sid, $input['base_fee'] ?? 0);

            echo json_encode(['success' => true, 'message' => 'Student added successfully.', 'id' => $sid]);
            break;

        // ---------- DELETE: remove student ----------
        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student ID is required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM students WHERE id = ? AND institute_id = $tid");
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
