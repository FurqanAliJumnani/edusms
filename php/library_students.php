<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-migrate: add admission_fee column if missing
ensureLibrarySchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        // ---------- GET: list all library students ----------
        case 'GET':
            $stmt = $pdo->query("SELECT * FROM library_students WHERE institute_id = $tid ORDER BY created_at DESC");
            $students = $stmt->fetchAll();

            // Format times
            foreach ($students as &$s) {
                if ($s['arrival_time']) $s['arrival_time'] = substr($s['arrival_time'], 0, 5);
                if ($s['leave_time'])  $s['leave_time']  = substr($s['leave_time'], 0, 5);
            }
            unset($s);

            echo json_encode(['success' => true, 'students' => $students]);
            break;

        // ---------- POST: add new library student ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['student_name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Student name is required.']);
                exit;
            }

            $stmt = $pdo->prepare("
                INSERT INTO library_students
                    (student_name, father_name, contact_number, cnic, whatsapp_number,
                     address, current_education, purpose, arrival_time, leave_time,
                     fees, enroll_date, admission_fee, admission_fee_waiver)
                VALUES
                    (:student_name, :father_name, :contact_number, :cnic, :whatsapp_number,
                     :address, :current_education, :purpose, :arrival_time, :leave_time,
                     :fees, :enroll_date, :admission_fee, :admission_fee_waiver)
            ");
            $stmt->execute([
                ':student_name'         => $input['student_name'],
                ':father_name'          => $input['father_name'] ?? '',
                ':contact_number'       => $input['contact_number'] ?? '',
                ':cnic'                 => $input['cnic'] ?? '',
                ':whatsapp_number'      => $input['whatsapp_number'] ?? '',
                ':address'              => $input['address'] ?? '',
                ':current_education'    => $input['current_education'] ?? '',
                ':purpose'              => $input['purpose'] ?? '',
                ':arrival_time'         => !empty($input['arrival_time']) ? $input['arrival_time'] : null,
                ':leave_time'           => !empty($input['leave_time']) ? $input['leave_time'] : null,
                ':fees'                 => (float)($input['fees'] ?? 0),
                ':enroll_date'          => $input['enroll_date'] ?? null,
                ':admission_fee'        => (float)($input['admission_fee'] ?? 0),
                ':admission_fee_waiver' => (float)($input['admission_fee_waiver'] ?? 0)
            ]);

            $lid = $pdo->lastInsertId();
            createInitialFeeRecord($pdo, 'library_student_id', $lid, $input['fees'] ?? 0);

            echo json_encode(['success' => true, 'message' => 'Library student added.', 'id' => $lid]);
            break;

        // ---------- DELETE: remove library student ----------
        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'ID required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM library_students WHERE id = ? AND institute_id = $tid");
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
