<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

ensureOfficeWorkSchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {

        // ---------- GET ----------
        case 'GET':
            if (!empty($_GET['id'])) {
                $stmt = $pdo->prepare("SELECT * FROM office_work WHERE id = ? AND institute_id = $tid");
                $stmt->execute([(int)$_GET['id']]);
                $row = $stmt->fetch();
                if (!$row) {
                    http_response_code(404);
                    echo json_encode(['success' => false, 'message' => 'Office work not found.']);
                    exit;
                }
                echo json_encode(['success' => true, 'office_work' => $row]);
                exit;
            }
            $rows = $pdo->query("SELECT * FROM office_work WHERE institute_id = $tid ORDER BY name")->fetchAll();
            echo json_encode(['success' => true, 'office_work' => $rows]);
            break;

        // ---------- POST ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (empty($input) || empty($input['name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Name is required.']);
                exit;
            }
            $stmt = $pdo->prepare("INSERT INTO office_work (name, description) VALUES (:n, :d)");
            $stmt->execute([
                ':n' => $input['name'],
                ':d' => $input['description'] ?? ''
            ]);
            echo json_encode(['success' => true, 'message' => 'Office work added.', 'id' => $pdo->lastInsertId()]);
            break;

        // ---------- PUT ----------
        case 'PUT':
            $input = json_decode(file_get_contents('php://input'), true);
            if (empty($input) || empty($input['id']) || empty($input['name'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'ID and name are required.']);
                exit;
            }
            $stmt = $pdo->prepare("UPDATE office_work SET name = :n, description = :d WHERE id = :id AND institute_id = $tid");
            $stmt->execute([
                ':id' => (int)$input['id'],
                ':n' => $input['name'],
                ':d' => $input['description'] ?? ''
            ]);
            echo json_encode(['success' => true, 'message' => 'Office work updated.']);
            break;

        // ---------- DELETE ----------
        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'ID required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM office_work WHERE id = ? AND institute_id = $tid");
            $stmt->execute([(int)$id]);
            echo json_encode(['success' => true, 'message' => 'Office work deleted.']);
            break;

        default:
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
}
