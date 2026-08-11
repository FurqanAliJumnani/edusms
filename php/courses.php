<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();
$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        case 'GET':
            $stmt = $pdo->query("
                SELECT c.*, COUNT(s.id) AS enrolled_students
                FROM courses c
                LEFT JOIN students s ON s.course_id = c.id AND s.institute_id = c.institute_id
                WHERE c.institute_id = $tid
                GROUP BY c.id
                ORDER BY c.name
            ");
            $courses = $stmt->fetchAll();

            foreach ($courses as &$c) {
                if ($c['timing_start']) $c['timing_start'] = substr($c['timing_start'], 0, 5);
                if ($c['timing_end']) $c['timing_end'] = substr($c['timing_end'], 0, 5);
            }
            unset($c);

            echo json_encode(['success' => true, 'courses' => $courses]);
            break;

        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['name']) || empty($input['code'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Course name and code are required.']);
                exit;
            }

            $stmt = $pdo->prepare("
                INSERT INTO courses (name, code, duration, timing_start, timing_end, fees, batch, students_per_batch, description)
                VALUES (:name, :code, :duration, :timing_start, :timing_end, :fees, :batch, :students_per_batch, :description)
            ");
            $stmt->execute([
                ':name'              => $input['name'],
                ':code'              => strtoupper($input['code']),
                ':duration'          => $input['duration'] ?? '',
                ':timing_start'      => !empty($input['timing_start']) ? $input['timing_start'] : null,
                ':timing_end'        => !empty($input['timing_end']) ? $input['timing_end'] : null,
                ':fees'              => $input['fees'] ?? 0,
                ':batch'             => $input['batch'] ?? '',
                ':students_per_batch'=> $input['students_per_batch'] ?? 20,
                ':description'       => $input['description'] ?? ''
            ]);

            echo json_encode(['success' => true, 'message' => 'Course added successfully.', 'id' => $pdo->lastInsertId()]);
            break;

        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Course ID is required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM courses WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            if ($stmt->rowCount()) {
                echo json_encode(['success' => true, 'message' => 'Course deleted.']);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Course not found.']);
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
