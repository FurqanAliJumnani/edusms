<?php
require_once __DIR__ . '/db.php';

$tid = requireTenant();

// Auto-create faculty tables if missing
try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS faculty (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) DEFAULT '',
        phone VARCHAR(20) DEFAULT '',
        qualification VARCHAR(100) DEFAULT '',
        experience VARCHAR(50) DEFAULT '',
        designation VARCHAR(100) DEFAULT '',
        salary DECIMAL(10,2) DEFAULT 0,
        join_date DATE DEFAULT NULL,
        address TEXT,
        status ENUM('active','inactive') DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    $pdo->exec("CREATE TABLE IF NOT EXISTS faculty_courses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        faculty_id INT NOT NULL,
        course_id INT DEFAULT NULL,
        degree_program_id INT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
} catch (\Exception $e) {}

// Ensure office_work roles table and faculty_courses.office_work_id column exist.
ensureOfficeWorkSchema($pdo);

$method = $_SERVER['REQUEST_METHOD'];

try {
    switch ($method) {

        // ---------- GET ----------
        case 'GET':

            // Dashboard stats
            if (!empty($_GET['stats'])) {
                $total = $pdo->query("SELECT COUNT(*) FROM faculty WHERE institute_id = $tid")->fetchColumn();
                $active = $pdo->query("SELECT COUNT(*) FROM faculty WHERE status = 'active' AND institute_id = $tid")->fetchColumn();
                $inactive = $total - $active;
                $assigned = $pdo->query("SELECT COUNT(DISTINCT faculty_id) FROM faculty_courses WHERE institute_id = $tid")->fetchColumn();

                echo json_encode([
                    'success' => true,
                    'stats' => [
                        'total' => (int)$total,
                        'active' => (int)$active,
                        'inactive' => (int)$inactive,
                        'assigned' => (int)$assigned
                    ]
                ]);
                exit;
            }

            // List all faculty (with optional search)
            if (!empty($_GET['list'])) {
                $search = $_GET['search'] ?? '';
                $sql = "SELECT f.*,
                    (SELECT COUNT(*) FROM faculty_courses fc WHERE fc.faculty_id = f.id AND fc.institute_id = f.institute_id) AS course_count,
                    (SELECT GROUP_CONCAT(COALESCE(c.name, dp.name) SEPARATOR ', ')
                     FROM faculty_courses fc
                     LEFT JOIN courses c ON c.id = fc.course_id AND c.institute_id = fc.institute_id
                     LEFT JOIN degree_programs dp ON dp.id = fc.degree_program_id AND dp.institute_id = fc.institute_id
                     WHERE fc.faculty_id = f.id AND fc.institute_id = f.institute_id) AS assigned_courses,
                    (SELECT GROUP_CONCAT(ow.name SEPARATOR ', ')
                     FROM faculty_courses fc
                     JOIN office_work ow ON ow.id = fc.office_work_id AND ow.institute_id = fc.institute_id
                     WHERE fc.faculty_id = f.id AND fc.institute_id = f.institute_id) AS assigned_office_work
                FROM faculty f WHERE f.institute_id = $tid";
                $params = [];
                if (!empty($search)) {
                    $sql .= " AND (f.full_name LIKE :s OR f.email LIKE :s2 OR f.phone LIKE :s3)";
                    $sv = '%' . $search . '%';
                    $params[':s'] = $sv;
                    $params[':s2'] = $sv;
                    $params[':s3'] = $sv;
                }
                $sql .= " ORDER BY f.created_at DESC";
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                $rows = $stmt->fetchAll();
                echo json_encode(['success' => true, 'faculty' => $rows]);
                exit;
            }

            // Single faculty by ID
            if (!empty($_GET['id'])) {
                $id = (int)$_GET['id'];
                $stmt = $pdo->prepare("SELECT * FROM faculty WHERE id = ? AND institute_id = $tid");
                $stmt->execute([$id]);
                $faculty = $stmt->fetch();
                if (!$faculty) {
                    http_response_code(404);
                    echo json_encode(['success' => false, 'message' => 'Faculty not found.']);
                    exit;
                }
                $stmt2 = $pdo->prepare("SELECT fc.*, COALESCE(c.name, dp.name) AS course_name, ow.name AS office_work_name
                    FROM faculty_courses fc
                    LEFT JOIN courses c ON c.id = fc.course_id AND c.institute_id = fc.institute_id
                    LEFT JOIN degree_programs dp ON dp.id = fc.degree_program_id AND dp.institute_id = fc.institute_id
                    LEFT JOIN office_work ow ON ow.id = fc.office_work_id AND ow.institute_id = fc.institute_id
                    WHERE fc.faculty_id = ? AND fc.institute_id = $tid");
                $stmt2->execute([$id]);
                $faculty['courses'] = $stmt2->fetchAll();
                echo json_encode(['success' => true, 'faculty' => $faculty]);
                exit;
            }

            // Courses list for assignment dropdown
            if (!empty($_GET['courses'])) {
                $courses = $pdo->query("SELECT id, name, code, fees FROM courses WHERE institute_id = $tid ORDER BY name")->fetchAll();
                $degrees = $pdo->query("SELECT id, name, code, fees FROM degree_programs WHERE institute_id = $tid ORDER BY name")->fetchAll();
                $officeWork = $pdo->query("SELECT id, name, description FROM office_work WHERE institute_id = $tid ORDER BY name")->fetchAll();
                echo json_encode(['success' => true, 'courses' => $courses, 'degrees' => $degrees, 'office_work' => $officeWork]);
                exit;
            }

            echo json_encode(['success' => false, 'message' => 'No action specified.']);
            break;

        // ---------- POST ----------
        case 'POST':
            $input = json_decode(file_get_contents('php://input'), true);

            if (empty($input)) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Invalid input.']);
                exit;
            }

            // Add new faculty
            if (!empty($input['action']) && $input['action'] === 'add') {
                if (empty($input['full_name'])) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'Full name is required.']);
                    exit;
                }
                $stmt = $pdo->prepare("INSERT INTO faculty (full_name, email, phone, qualification, experience, designation, salary, join_date, address, status)
                    VALUES (:fn, :em, :ph, :ql, :ex, :ds, :sa, :jd, :ad, :st)");
                $stmt->execute([
                    ':fn' => $input['full_name'],
                    ':em' => $input['email'] ?? '',
                    ':ph' => $input['phone'] ?? '',
                    ':ql' => $input['qualification'] ?? '',
                    ':ex' => $input['experience'] ?? '',
                    ':ds' => $input['designation'] ?? '',
                    ':sa' => (float)($input['salary'] ?? 0),
                    ':jd' => !empty($input['join_date']) ? $input['join_date'] : date('Y-m-d'),
                    ':ad' => $input['address'] ?? '',
                    ':st' => $input['status'] ?? 'active'
                ]);
                $newId = $pdo->lastInsertId();

                // Assign courses if provided
                if (!empty($input['courses']) && is_array($input['courses'])) {
                    $cStmt = $pdo->prepare("INSERT INTO faculty_courses (faculty_id, course_id, degree_program_id, office_work_id) VALUES (:fid, :cid, :did, :owid)");
                    foreach ($input['courses'] as $c) {
                        if (empty($c['course_id']) && empty($c['degree_program_id']) && empty($c['office_work_id'])) continue;
                        $cStmt->execute([
                            ':fid' => $newId,
                            ':cid' => !empty($c['course_id']) ? (int)$c['course_id'] : null,
                            ':did' => !empty($c['degree_program_id']) ? (int)$c['degree_program_id'] : null,
                            ':owid' => !empty($c['office_work_id']) ? (int)$c['office_work_id'] : null
                        ]);
                    }
                }

                echo json_encode(['success' => true, 'message' => 'Faculty added successfully.', 'id' => $newId]);
                exit;
            }

            // Update faculty
            if (!empty($input['action']) && $input['action'] === 'update') {
                $id = (int)($input['id'] ?? 0);
                if (!$id) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'Faculty ID required.']);
                    exit;
                }
                $stmt = $pdo->prepare("UPDATE faculty SET full_name = :fn, email = :em, phone = :ph, qualification = :ql, experience = :ex, designation = :ds, salary = :sa, join_date = :jd, address = :ad, status = :st WHERE id = :id AND institute_id = $tid");
                $stmt->execute([
                    ':id' => $id,
                    ':fn' => $input['full_name'] ?? '',
                    ':em' => $input['email'] ?? '',
                    ':ph' => $input['phone'] ?? '',
                    ':ql' => $input['qualification'] ?? '',
                    ':ex' => $input['experience'] ?? '',
                    ':ds' => $input['designation'] ?? '',
                    ':sa' => (float)($input['salary'] ?? 0),
                    ':jd' => $input['join_date'] ?? null,
                    ':ad' => $input['address'] ?? '',
                    ':st' => $input['status'] ?? 'active'
                ]);

                // Sync assigned courses/degrees
                if (array_key_exists('courses', $input) && is_array($input['courses'])) {
                    $pdo->prepare("DELETE FROM faculty_courses WHERE faculty_id = ? AND institute_id = $tid")->execute([$id]);
                    $cStmt = $pdo->prepare("INSERT INTO faculty_courses (faculty_id, course_id, degree_program_id, office_work_id) VALUES (:fid, :cid, :did, :owid)");
                    foreach ($input['courses'] as $c) {
                        if (empty($c['course_id']) && empty($c['degree_program_id']) && empty($c['office_work_id'])) continue;
                        $cStmt->execute([
                            ':fid' => $id,
                            ':cid' => !empty($c['course_id']) ? (int)$c['course_id'] : null,
                            ':did' => !empty($c['degree_program_id']) ? (int)$c['degree_program_id'] : null,
                            ':owid' => !empty($c['office_work_id']) ? (int)$c['office_work_id'] : null
                        ]);
                    }
                }

                echo json_encode(['success' => true, 'message' => 'Faculty updated.']);
                exit;
            }

            // Assign courses
            if (!empty($input['action']) && $input['action'] === 'assign_courses') {
                $facultyId = (int)($input['faculty_id'] ?? 0);
                if (!$facultyId) {
                    http_response_code(400);
                    echo json_encode(['success' => false, 'message' => 'Faculty ID required.']);
                    exit;
                }
                $pdo->prepare("DELETE FROM faculty_courses WHERE faculty_id = ? AND institute_id = $tid")->execute([$facultyId]);
                if (!empty($input['courses']) && is_array($input['courses'])) {
                    $cStmt = $pdo->prepare("INSERT INTO faculty_courses (faculty_id, course_id, degree_program_id, office_work_id) VALUES (:fid, :cid, :did, :owid)");
                    foreach ($input['courses'] as $c) {
                        if (empty($c['course_id']) && empty($c['degree_program_id']) && empty($c['office_work_id'])) continue;
                        $cStmt->execute([
                            ':fid' => $facultyId,
                            ':cid' => !empty($c['course_id']) ? (int)$c['course_id'] : null,
                            ':did' => !empty($c['degree_program_id']) ? (int)$c['degree_program_id'] : null,
                            ':owid' => !empty($c['office_work_id']) ? (int)$c['office_work_id'] : null
                        ]);
                    }
                }
                echo json_encode(['success' => true, 'message' => 'Courses assigned successfully.']);
                exit;
            }

            echo json_encode(['success' => false, 'message' => 'Unknown action.']);
            break;

        // ---------- DELETE ----------
        case 'DELETE':
            $id = $_GET['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['success' => false, 'message' => 'Faculty ID required.']);
                exit;
            }
            $stmt = $pdo->prepare("DELETE FROM faculty WHERE id = ? AND institute_id = $tid");
            $stmt->execute([$id]);
            if ($stmt->rowCount()) {
                echo json_encode(['success' => true, 'message' => 'Faculty deleted.']);
            } else {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Faculty not found.']);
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
