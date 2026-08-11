<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        case 'GET':
            $id = $_GET['id'] ?? null;

            if ($id) {
                $stmt = $pdo->prepare("
                    SELECT dp.*, COUNT(ds.id) AS enrolled_students
                    FROM degree_programs dp
                    LEFT JOIN degree_students ds ON ds.degree_program_id = dp.id AND ds.institute_id = dp.institute_id
                    WHERE dp.id = ? AND dp.institute_id = $tid
                    GROUP BY dp.id
                ");
                $stmt->execute([$id]);
                $program = $stmt->fetch();
                if (!$program) {
                    http_response_code(404);
                    echo json_encode(['success' => false, 'message' => 'Program not found.']);
                    exit;
                }

                $stmt = $pdo->prepare("SELECT * FROM degree_fee_components WHERE degree_program_id = ? AND institute_id = $tid ORDER BY id");
                $stmt->execute([$id]);
                $program['fee_components'] = $stmt->fetchAll();

                $stmt = $pdo->prepare("SELECT * FROM degree_installments WHERE degree_program_id = ? AND institute_id = $tid ORDER BY installment_number");
                $stmt->execute([$id]);
                $program['installments'] = $stmt->fetchAll();

                echo json_encode(['success' => true, 'program' => $program]);
            } else {
                $stmt = $pdo->query("
                    SELECT dp.*, COUNT(ds.id) AS enrolled_students
                    FROM degree_programs dp
                    LEFT JOIN degree_students ds ON ds.degree_program_id = dp.id AND ds.institute_id = dp.institute_id
                    WHERE dp.institute_id = $tid
                    GROUP BY dp.id
                    ORDER BY dp.name
                ");
                $programs = $stmt->fetchAll();
                echo json_encode(['success' => true, 'programs' => $programs]);
            }
            break;

        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['name']) || empty($input['code'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Program name and code are required.']);
                exit;
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare("
                    INSERT INTO degree_programs (name, code, duration, fees, description, status, fee_structure_type)
                    VALUES (:name, :code, :duration, :fees, :description, :status, :fee_structure_type)
                ");
                $stmt->execute([
                    ':name'               => $input['name'],
                    ':code'               => strtoupper($input['code']),
                    ':duration'           => $input['duration'] ?? '',
                    ':fees'               => $input['fees'] ?? 0,
                    ':description'        => $input['description'] ?? '',
                    ':status'             => $input['status'] ?? 'active',
                    ':fee_structure_type' => $input['fee_structure_type'] ?? 'basic'
                ]);
                $programId = $pdo->lastInsertId();

                if (!empty($input['fee_components']) && is_array($input['fee_components'])) {
                    $compStmt = $pdo->prepare("INSERT INTO degree_fee_components (degree_program_id, component_name, amount) VALUES (?, ?, ?)");
                    foreach ($input['fee_components'] as $comp) {
                        if (!empty($comp['name']) && (float)($comp['amount'] ?? 0) > 0) {
                            $compStmt->execute([$programId, $comp['name'], (float)$comp['amount']]);
                        }
                    }
                }

                if (!empty($input['installments']) && is_array($input['installments'])) {
                    $instStmt = $pdo->prepare("INSERT INTO degree_installments (degree_program_id, installment_number, amount, due_date) VALUES (?, ?, ?, ?)");
                    foreach ($input['installments'] as $inst) {
                        if (!empty($inst['number']) && (float)($inst['amount'] ?? 0) > 0) {
                            $instStmt->execute([$programId, (int)$inst['number'], (float)$inst['amount'], $inst['due_date'] ?? null]);
                        }
                    }
                }

                $pdo->commit();
                echo json_encode(['success' => true, 'message' => 'Degree program added.', 'id' => $programId]);
            } catch (Exception $e) {
                $pdo->rollBack();
                http_response_code(500);
                echo json_encode(['success' => false, 'message' => 'Failed: ' . $e->getMessage()]);
            }
            break;

        case 'PUT':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty($input['id'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Program ID is required.']);
                exit;
            }

            $pdo->beginTransaction();
            try {
                $stmt = $pdo->prepare("
                    UPDATE degree_programs SET
                        name = :name, code = :code, duration = :duration,
                        fees = :fees, description = :description,
                        status = :status, fee_structure_type = :fee_structure_type
                    WHERE id = :id AND institute_id = $tid
                ");
                $stmt->execute([
                    ':id'                 => (int)$input['id'],
                    ':name'               => $input['name'],
                    ':code'               => strtoupper($input['code']),
                    ':duration'           => $input['duration'] ?? '',
                    ':fees'               => $input['fees'] ?? 0,
                    ':description'        => $input['description'] ?? '',
                    ':status'             => $input['status'] ?? 'active',
                    ':fee_structure_type' => $input['fee_structure_type'] ?? 'basic'
                ]);

                $pdo->prepare("DELETE FROM degree_fee_components WHERE degree_program_id = ? AND institute_id = $tid")->execute([(int)$input['id']]);
                if (!empty($input['fee_components']) && is_array($input['fee_components'])) {
                    $compStmt = $pdo->prepare("INSERT INTO degree_fee_components (degree_program_id, component_name, amount) VALUES (?, ?, ?)");
                    foreach ($input['fee_components'] as $comp) {
                        if (!empty($comp['name']) && (float)($comp['amount'] ?? 0) > 0) {
                            $compStmt->execute([(int)$input['id'], $comp['name'], (float)$comp['amount']]);
                        }
                    }
                }

                $pdo->prepare("DELETE FROM degree_installments WHERE degree_program_id = ? AND institute_id = $tid")->execute([(int)$input['id']]);
                if (!empty($input['installments']) && is_array($input['installments'])) {
                    $instStmt = $pdo->prepare("INSERT INTO degree_installments (degree_program_id, installment_number, amount, due_date) VALUES (?, ?, ?, ?)");
                    foreach ($input['installments'] as $inst) {
                        if (!empty($inst['number']) && (float)($inst['amount'] ?? 0) > 0) {
                            $instStmt->execute([(int)$input['id'], (int)$inst['number'], (float)$inst['amount'], $inst['due_date'] ?? null]);
                        }
                    }
                }

                $pdo->commit();
                echo json_encode(['success' => true, 'message' => 'Program updated.']);
            } catch (Exception $e) {
                $pdo->rollBack();
                http_response_code(500);
                echo json_encode(['success' => false, 'message' => 'Failed: ' . $e->getMessage()]);
            }
            break;

        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'ID required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM degree_programs WHERE id = ? AND institute_id = $tid");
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
