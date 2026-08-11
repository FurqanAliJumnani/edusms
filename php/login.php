<?php
require_once __DIR__ . '/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

if (!$input || empty($input['username']) || empty($input['password'])) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Username and password are required']);
    exit;
}

$username = trim($input['username']);
$password = $input['password'];

try {
    $stmt = $pdo->prepare("SELECT id, username, password, full_name, role, institute_id, status FROM admins WHERE username = :username LIMIT 1");
    $stmt->execute([':username' => $username]);
    $admin = $stmt->fetch();

    if (!$admin || !password_verify($password, $admin['password'])) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Invalid username or password']);
        exit;
    }

    // Platform owner (Master Admin)
    if ($admin['role'] === 'Master Admin') {
        session_regenerate_id(true);
        $_SESSION['admin_id']     = $admin['id'];
        $_SESSION['username']     = $admin['username'];
        $_SESSION['full_name']    = $admin['full_name'];
        $_SESSION['role']         = 'Master Admin';
        $_SESSION['institute_id'] = null;
        $_SESSION['logged_in']    = true;

        echo json_encode([
            'success'  => true,
            'message'  => 'Login successful',
            'redirect' => 'master.html',
            'admin' => [
                'id'        => $admin['id'],
                'username'  => $admin['username'],
                'full_name' => $admin['full_name'],
                'role'      => 'Master Admin'
            ]
        ]);
        exit;
    }

    // Institute admin / staff must belong to an active institute
    $instituteId = (int)($admin['institute_id'] ?? 0);
    if (!$instituteId) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Your account is not linked to any institute. Contact the platform administrator.']);
        exit;
    }

    if (($admin['status'] ?? 'active') === 'suspended') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Your account is suspended. Contact the platform administrator.']);
        exit;
    }

    $inst = $pdo->prepare("SELECT id, institute_code, name, status FROM institutes WHERE id = ?");
    $inst->execute([$instituteId]);
    $institute = $inst->fetch();

    if (!$institute || $institute['status'] === 'deleted') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Your institute no longer exists. Contact the platform administrator.']);
        exit;
    }
    if ($institute['status'] !== 'active') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'This institute is suspended. Contact the platform administrator.']);
        exit;
    }

    session_regenerate_id(true);
    $_SESSION['admin_id']     = $admin['id'];
    $_SESSION['username']     = $admin['username'];
    $_SESSION['full_name']    = $admin['full_name'];
    $_SESSION['role']         = $admin['role'];
    $_SESSION['institute_id'] = $instituteId;
    $_SESSION['logged_in']    = true;

    try { $pdo->exec("SET @tenant = " . $instituteId); } catch (\Exception $e) {}

    echo json_encode([
        'success'  => true,
        'message'  => 'Login successful',
        'redirect' => 'dashboard.html',
        'admin' => [
            'id'             => $admin['id'],
            'username'       => $admin['username'],
            'full_name'      => $admin['full_name'],
            'role'           => $admin['role'],
            'institute_id'   => $instituteId,
            'institute_code' => $institute['institute_code'],
            'institute_name' => $institute['name']
        ]
    ]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
}
