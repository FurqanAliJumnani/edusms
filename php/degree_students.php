<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-migrate schema if missing columns
ensureDegreeSchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        case 'GET':
            $where  = [];
            $params = [];
            $where[] = 'ds.institute_id = ' . (int)$tid;

            if (!empty($_GET['degree_program_id'])) {
                $where[]  = "ds.degree_program_id = :pid";
                $params[':pid'] = (int)$_GET['degree_program_id'];
            }

            if (!empty($_GET['search'])) {
                $where[]  = "(ds.student_name LIKE :search OR ds.whatsapp_number LIKE :search2 OR ds.father_name LIKE :search3)";
                $s = '%' . $_GET['search'] . '%';
                $params[':search']  = $s;
                $params[':search2'] = $s;
                $params[':search3'] = $s;
            }

            $sql = "SELECT ds.*, dp.name AS program_name, dp.code AS program_code
                    FROM degree_students ds
                    JOIN degree_programs dp ON dp.id = ds.degree_program_id AND dp.institute_id = ds.institute_id";
            if ($where) {
                $sql .= " WHERE " . implode(" AND ", $where);
            }
            $sql .= " ORDER BY ds.created_at DESC";

            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $students = $stmt->fetchAll();

            echo json_encode(['success' => true, 'students' => $students]);
            break;

        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Invalid input.']);
                exit;
            }

            if (isset($input['batch']) && is_array($input['batch'])) {
                $stmt = $pdo->prepare("
                    INSERT INTO degree_students
                        (student_name, father_name, current_education, age, whatsapp_number,
                         parents_whatsapp_number, address, degree_program_id, duration,
                         admission_fee, admission_waiver, base_fee, enroll_date, completion_date)
                    VALUES
                        (:student_name, :father_name, :current_education, :age, :whatsapp_number,
                         :parents_whatsapp_number, :address, :degree_program_id, :duration,
                         :admission_fee, :admission_waiver, :base_fee, :enroll_date, :completion_date)
                ");

                $inserted = 0;
                $errors   = [];

                foreach ($input['batch'] as $idx => $row) {
                    if (empty($row['student_name']) || empty($row['degree_program_id'])) {
                        $errors[] = "Row $idx: missing required fields";
                        continue;
                    }
                    $dc = $pdo->prepare("SELECT COUNT(*) FROM degree_students WHERE student_name = :sn AND father_name = :fn AND degree_program_id = :pid AND institute_id = $tid");
                    $dc->execute([
                        ':sn'  => $row['student_name'],
                        ':fn'  => $row['father_name'] ?? '',
                        ':pid' => (int)$row['degree_program_id']
                    ]);
                    if ($dc->fetchColumn() > 0) {
                        $errors[] = "Row $idx: duplicate — '" . $row['student_name'] . "' already enrolled.";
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
                            ':degree_program_id'       => (int)$row['degree_program_id'],
                            ':duration'                => $row['duration'] ?? '',
                            ':admission_fee'           => (float)($row['admission_fee'] ?? 0),
                            ':admission_waiver'        => (float)($row['admission_waiver'] ?? 0),
                            ':base_fee'                => isset($row['base_fee']) && $row['base_fee'] !== '' ? (float)$row['base_fee'] : null,
                            ':enroll_date'             => $row['enroll_date'] ?? null,
                            ':completion_date'         => $row['completion_date'] ?? null
                        ]);
                        $inserted++;
                        $did = $pdo->lastInsertId();
                        createInitialFeeRecord($pdo, 'degree_student_id', $did, $row['base_fee'] ?? 0);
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

            if (empty($input['student_name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student name is required.']);
                exit;
            }

            $dupCheck = $pdo->prepare("SELECT COUNT(*) FROM degree_students WHERE student_name = :sn AND father_name = :fn AND degree_program_id = :pid AND institute_id = $tid");
            $dupCheck->execute([
                ':sn'  => $input['student_name'],
                ':fn'  => $input['father_name'] ?? '',
                ':pid' => (int)$input['degree_program_id']
            ]);
            if ($dupCheck->fetchColumn() > 0) {
                http_response_code(409);
                echo json_encode(['success' => false, 'message' => 'Duplicate student in this program.']);
                exit;
            }

            $stmt = $pdo->prepare("
                INSERT INTO degree_students
                    (student_name, father_name, current_education, age, whatsapp_number,
                     parents_whatsapp_number, address, degree_program_id, duration,
                     admission_fee, admission_waiver, base_fee, enroll_date, completion_date)
                VALUES
                    (:student_name, :father_name, :current_education, :age, :whatsapp_number,
                     :parents_whatsapp_number, :address, :degree_program_id, :duration,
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
                ':degree_program_id'       => (int)$input['degree_program_id'],
                ':duration'                => $input['duration'] ?? '',
                ':admission_fee'           => (float)($input['admission_fee'] ?? 0),
                ':admission_waiver'        => (float)($input['admission_waiver'] ?? 0),
                ':base_fee'                => isset($input['base_fee']) && $input['base_fee'] !== '' ? (float)$input['base_fee'] : null,
                ':enroll_date'             => $input['enroll_date'] ?? null,
                ':completion_date'         => $input['completion_date'] ?? null
            ]);

            $did = $pdo->lastInsertId();
            createInitialFeeRecord($pdo, 'degree_student_id', $did, $input['base_fee'] ?? 0);

            echo json_encode(['success' => true, 'message' => 'Student added.', 'id' => $did]);
            break;

        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'ID required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM degree_students WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            if ($stmt->rowCount()) {
                echo json_encode(['success' => true, 'message' => 'Deleted.']);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Not found.']);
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
