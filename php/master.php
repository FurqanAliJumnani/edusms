<?php
require_once __DIR__ . '/db.php';

requireMasterAdmin();

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {
        case 'GET':
            $inst = $pdo->query("
                SELECT i.*,
                    (SELECT COUNT(*) FROM admins a WHERE a.institute_id = i.id) AS admin_count,
                    (SELECT COUNT(*) FROM students s WHERE s.institute_id = i.id) AS students_count,
                    (SELECT COUNT(*) FROM library_students l WHERE l.institute_id = i.id) AS lib_count,
                    (SELECT COUNT(*) FROM degree_students d WHERE d.institute_id = i.id) AS deg_count,
                    (SELECT COALESCE(SUM(ft.amount), 0) FROM fee_transactions ft WHERE ft.institute_id = i.id AND ft.status = 'paid') AS revenue
                FROM institutes i
                ORDER BY i.id
            ")->fetchAll();

            $students = 0;
            $active = 0;
            $suspended = 0;
            $deleted = 0;
            foreach ($inst as $x) {
                $students += (int)$x['students_count'] + (int)$x['lib_count'] + (int)$x['deg_count'];
                if ($x['status'] === 'active') $active++;
                elseif ($x['status'] === 'suspended') $suspended++;
                elseif ($x['status'] === 'deleted') $deleted++;
            }

            echo json_encode([
                'success'    => true,
                'institutes' => $inst,
                'total'      => [
                    'institutes' => count($inst),
                    'active'     => $active,
                    'suspended'  => $suspended,
                    'deleted'    => $deleted,
                    'students'   => $students
                ]
            ]);
            break;

        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);
            if (!$input || empty(trim($input['name'] ?? ''))) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Institute name is required.']);
                exit;
            }

            $name  = trim($input['name']);
            $email = trim($input['contact_email'] ?? '');
            $phone = trim($input['contact_phone'] ?? '');
            $addr  = trim($input['address'] ?? '');
            $plan  = trim($input['subscription_plan'] ?? 'Free');
            $adminUsername = trim($input['admin_username'] ?? '');
            $adminPassword = trim($input['admin_password'] ?? '');

            do {
                $code = 'INS-' . strtoupper(substr(md5(uniqid('', true)), 0, 6));
                $dup = $pdo->prepare("SELECT COUNT(*) FROM institutes WHERE institute_code = ?");
                $dup->execute([$code]);
            } while ((int)$dup->fetchColumn() > 0);

            if (!$adminUsername) {
                $adminUsername = 'admin_' . strtolower(substr(preg_replace('/[^A-Za-z0-9]/', '', $code), 4));
            }
            if (!$adminPassword) $adminPassword = 'admin123';

            $pdo->beginTransaction();
            try {
                $pdo->prepare("INSERT INTO institutes (institute_code, name, address, contact_email, contact_phone, subscription_plan, status)
                               VALUES (?, ?, ?, ?, ?, ?, 'active')")
                    ->execute([$code, $name, $addr, $email, $phone, $plan]);
                $iid = (int)$pdo->lastInsertId();

                $dupA = $pdo->prepare("SELECT COUNT(*) FROM admins WHERE username = ?");
                $dupA->execute([$adminUsername]);
                if ((int)$dupA->fetchColumn() > 0) {
                    $adminUsername .= substr(strtolower($code), -4);
                }

                $pdo->prepare("INSERT INTO admins (username, password, full_name, role, institute_id, status)
                               VALUES (?, ?, ?, 'Super Admin', ?, 'active')")
                    ->execute([$adminUsername, password_hash($adminPassword, PASSWORD_DEFAULT), $name, $iid]);
                $pdo->commit();

                echo json_encode([
                    'success'   => true,
                    'message'   => 'Institute created.',
                    'institute' => [
                        'id'              => $iid,
                        'institute_code'  => $code,
                        'name'            => $name,
                        'admin_username'  => $adminUsername,
                        'admin_password'  => $adminPassword
                    ]
                ]);
            } catch (Exception $e) {
                $pdo->rollBack();
                http_response_code(500);
                echo json_encode(['success' => false, 'message' => 'Failed: ' . $e->getMessage()]);
            }
            break;

        case 'PUT':
            $input = json_decode(file_get_contents('php://input'), true);
            $id = (int)($input['id'] ?? 0);
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Institute ID is required.']);
                exit;
            }

            $fields = [];
            $params = [];
            if (isset($input['name']))               { $fields[] = "name = ?";               $params[] = trim($input['name']); }
            if (isset($input['contact_email']))      { $fields[] = "contact_email = ?";      $params[] = trim($input['contact_email']); }
            if (isset($input['contact_phone']))      { $fields[] = "contact_phone = ?";      $params[] = trim($input['contact_phone']); }
            if (isset($input['address']))            { $fields[] = "address = ?";            $params[] = trim($input['address']); }
            if (isset($input['subscription_plan']))  { $fields[] = "subscription_plan = ?";  $params[] = trim($input['subscription_plan']); }
            if (isset($input['status'])) {
                $status = $input['status'];
                if (!in_array($status, ['active', 'suspended', 'deleted'], true)) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'Invalid status.']);
                    exit;
                }
                $fields[] = "status = ?";
                $params[] = $status;
            }
            if (!$fields) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Nothing to update.']);
                exit;
            }
            $params[] = $id;
            $pdo->prepare("UPDATE institutes SET " . implode(', ', $fields) . " WHERE id = ?")->execute($params);
            echo json_encode(['success' => true, 'message' => 'Institute updated.']);
            break;

        case 'DELETE':
            $id = (int)($_GET['id'] ?? 0);
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Institute ID is required.']);
                exit;
            }
            $pdo->prepare("UPDATE institutes SET status = 'deleted' WHERE id = ?")->execute([$id]);
            echo json_encode(['success' => true, 'message' => 'Institute deleted.']);
            break;

        default:
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
}
