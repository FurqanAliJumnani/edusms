<?php
require_once __DIR__ . '/db.php';
$tid = requireTenant();
ensureBatchSchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    // ---------- POST: mark a batch completed (also completes its active students) ----------
    if ($method === 'POST' && ($_GET['action'] ?? '') === 'complete') {
        $id = (int)($_GET['id'] ?? 0);
        if (!$id) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => 'Batch ID is required.']);
            exit;
        }
        $chk = $pdo->prepare("SELECT id, batch_name FROM batches WHERE id = ? AND institute_id = $tid");
        $chk->execute([$id]);
        if (!$chk->fetch()) {
            http_response_code(404);
            echo json_encode(['success' => false, 'message' => 'Batch not found.']);
            exit;
        }
        $pdo->prepare("UPDATE batches SET status = 'completed' WHERE id = ? AND institute_id = $tid")->execute([$id]);
        $upd = $pdo->prepare("UPDATE students SET status = 'completed', completion_date = COALESCE(completion_date, CURDATE()) WHERE batch_id = ? AND institute_id = $tid AND (status IS NULL OR status = 'active')");
        $upd->execute([$id]);
        echo json_encode(['success' => true, 'message' => 'Batch marked completed. ' . $upd->rowCount() . ' student(s) marked completed.']);
        exit;
    }

    switch ($method) {
        // ---------- GET: list batches (optionally per course) ----------
        case 'GET':
            $courseId = (int)($_GET['course_id'] ?? 0);
            $sql = "SELECT b.*, c.name AS course_name, c.code AS course_code,
                        (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.institute_id = b.institute_id) AS enrolled,
                        (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.institute_id = b.institute_id AND (s.status IS NULL OR s.status = 'active')) AS active_count
                    FROM batches b
                    JOIN courses c ON c.id = b.course_id AND c.institute_id = b.institute_id
                    WHERE b.institute_id = $tid";
            $params = [];
            if ($courseId) {
                $sql .= " AND b.course_id = :cid";
                $params[':cid'] = $courseId;
            }
            $sql .= " ORDER BY b.course_id, b.id";
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $batches = $stmt->fetchAll();
            foreach ($batches as &$b) {
                if ($b['timing_start']) $b['timing_start'] = substr($b['timing_start'], 0, 5);
                if ($b['timing_end']) $b['timing_end'] = substr($b['timing_end'], 0, 5);
                $b['enrolled'] = (int)$b['enrolled'];
                $b['active_count'] = (int)$b['active_count'];
            }
            unset($b);
            echo json_encode(['success' => true, 'batches' => $batches]);
            break;

        // ---------- POST: create batch ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['course_id']) || empty($input['batch_name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Course and batch name are required.']);
                exit;
            }
            $stmt = $pdo->prepare("INSERT INTO batches (course_id, batch_name, start_date, end_date, duration, timing_start, timing_end, students_per_batch, status) VALUES (:ci, :bn, :sd, :ed, :du, :ts, :te, :spb, :st)");
            $stmt->execute([
                ':ci' => (int)$input['course_id'],
                ':bn' => $input['batch_name'],
                ':sd' => $input['start_date'] ?? null,
                ':ed' => $input['end_date'] ?? null,
                ':du' => $input['duration'] ?? '',
                ':ts' => !empty($input['timing_start']) ? $input['timing_start'] : null,
                ':te' => !empty($input['timing_end']) ? $input['timing_end'] : null,
                ':spb' => (int)($input['students_per_batch'] ?? 20),
                ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'upcoming']) ? $input['status'] : 'active'
            ]);
            echo json_encode(['success' => true, 'message' => 'Batch added.', 'id' => $pdo->lastInsertId()]);
            break;

        // ---------- PUT: update batch ----------
        case 'PUT':
            $input = json_decode(file_get_contents('php://input'), true);
            $id = (int)($_GET['id'] ?? ($input['id'] ?? 0));
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Batch ID is required.']);
                exit;
            }
            $stmt = $pdo->prepare("UPDATE batches SET batch_name = :bn, start_date = :sd, end_date = :ed, duration = :du, timing_start = :ts, timing_end = :te, students_per_batch = :spb, status = :st WHERE id = :id AND institute_id = $tid");
            $stmt->execute([
                ':bn' => $input['batch_name'] ?? 'Batch',
                ':sd' => $input['start_date'] ?? null,
                ':ed' => $input['end_date'] ?? null,
                ':du' => $input['duration'] ?? '',
                ':ts' => !empty($input['timing_start']) ? $input['timing_start'] : null,
                ':te' => !empty($input['timing_end']) ? $input['timing_end'] : null,
                ':spb' => (int)($input['students_per_batch'] ?? 20),
                ':st' => in_array($input['status'] ?? 'active', ['active', 'completed', 'upcoming']) ? $input['status'] : 'active',
                ':id' => $id
            ]);
            echo json_encode(['success' => true, 'message' => 'Batch updated.']);
            break;

        // ---------- DELETE: remove batch (students become unassigned) ----------
        case 'DELETE':
            $id = (int)($_GET['id'] ?? 0);
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Batch ID is required.']);
                exit;
            }
            $pdo->prepare("UPDATE students SET batch_id = NULL WHERE batch_id = ? AND institute_id = $tid")->execute([$id]);
            $stmt = $pdo->prepare("DELETE FROM batches WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            echo json_encode(['success' => true, 'message' => 'Batch deleted. Its students are now Unassigned.']);
            break;

        default:
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
}
