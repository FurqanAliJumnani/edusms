<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// ============================================================
// SESSION (server-side authentication state)
// ============================================================
if (session_status() === PHP_SESSION_NONE) {
    try {
        session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
        session_start();
    } catch (\Throwable $e) {
        @session_start();
    }
}

// === DATABASE CONFIGURATION ===
// Default: local XAMPP. For InfinityFree / remote hosting, replace with the
// values from your control panel (see DEPLOY.md).
$host   = '127.0.0.1';
$dbname = 'hrm_system';
$user   = 'root';
$pass   = '';

try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8mb4", $user, $pass);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Database connection failed: ' . $e->getMessage()]);
    exit;
}

// ============================================================
// TENANT MODEL
// ------------------------------------------------------------
// Every institute's data lives in the SAME database but is isolated by the
// `institute_id` column on every tenant table. All tenant tables have a
// BEFORE INSERT trigger that stamps the current request's institute
// (session variable @tenant) onto every new row, so rows can never be
// written without belonging to an institute.
// ============================================================

// Every table that holds institute data (must carry institute_id).
const TENANT_TABLES = [
    'courses', 'course_fee_components', 'course_installments',
    'students', 'batches',
    'library_members', 'library_students',
    'fees', 'fee_transactions',
    'degree_programs', 'degree_fee_components', 'degree_installments', 'degree_students',
    'candidates', 'candidate_courses',
    'faculty', 'faculty_courses', 'office_work'
];

/** Current institute id from the active session, or null (platform-level context). */
function currentTenant(): ?int {
    if (session_status() === PHP_SESSION_NONE) session_start();
    return !empty($_SESSION['institute_id']) ? (int)$_SESSION['institute_id'] : null;
}

/**
 * Guard for institute-level endpoints. Requires an authenticated institute
 * admin and an ACTIVE institute. Returns the institute id.
 */
function requireTenant(): int {
    $tid = currentTenant();
    if (!$tid) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Authentication required.']);
        exit;
    }
    global $pdo;
    try {
        $st = $pdo->prepare("SELECT status FROM institutes WHERE id = ?");
        $st->execute([$tid]);
        $status = $st->fetchColumn();
        if ($status === 'deleted') {
            $_SESSION = [];
            session_destroy();
            http_response_code(401);
            echo json_encode(['success' => false, 'message' => 'Institute no longer exists.']);
            exit;
        }
        if ($status !== 'active') {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => 'This institute is suspended. Contact the platform administrator.']);
            exit;
        }
    } catch (PDOException $e) {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
        exit;
    }
    return $tid;
}

/** Guard for platform-level (Master Admin) endpoints only. */
function requireMasterAdmin(): void {
    if (empty($_SESSION['role']) || $_SESSION['role'] !== 'Master Admin') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Master Admin access required.']);
        exit;
    }
}

/** Role guard for institute staff. */
function requireRole(...$roles): void {
    if (empty($_SESSION['role']) || !in_array($_SESSION['role'], $roles, true)) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'You do not have permission to perform this action.']);
        exit;
    }
}

/** SQL predicate fragment for the active tenant on a given table alias. */
function tenantWhere(string $alias = ''): string {
    $tid = currentTenant();
    if (!$tid) return '';
    return ($alias !== '' ? "`$alias`.institute_id = " . (int)$tid : "institute_id = " . (int)$tid);
}

// ============================================================
// AUTO-MIGRATION HELPERS
// ============================================================

/** Add a column to a table if it does not exist yet (silently ignores errors). */
function ensureColumn($pdo, $table, $column, $definition) {
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM `$table` LIKE '$column'");
        if (!$stmt->fetch()) {
            $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
        }
    } catch (\Exception $e) { /* ignore */ }
}

/**
 * Cheap self-heal check run on every request once the schema is bootstrapped:
 * guarantees every tenant table still has its institute_id column and its
 * BEFORE INSERT trigger (so re-importing database.sql can never silently
 * disable tenant isolation).
 */
function ensureTenantColumnsAndTriggers($pdo) {
    try {
        $existing = [];
        $trigs = $pdo->query("SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()");
        foreach ($trigs->fetchAll() as $t) {
            $existing[] = $t['TRIGGER_NAME'];
        }
        foreach (TENANT_TABLES as $tbl) {
            try {
                $stmt = $pdo->query("SHOW COLUMNS FROM `$tbl` LIKE 'institute_id'");
                if (!$stmt->fetch()) {
                    $pdo->exec("ALTER TABLE `$tbl` ADD COLUMN institute_id INT NOT NULL DEFAULT 0");
                }
            } catch (\Exception $e) { /* ignore */ }
            $tname = "trg_{$tbl}_tenant";
            if (!in_array($tname, $existing, true)) {
                try {
                    $pdo->exec("CREATE TRIGGER $tname BEFORE INSERT ON `$tbl`
                        FOR EACH ROW SET NEW.institute_id = IFNULL(@tenant, NEW.institute_id)");
                    $existing[] = $tname;
                } catch (\Exception $e) { /* ignore */ }
            }
        }
    } catch (\Exception $e) { /* ignore */ }
}

/**
 * Idempotent multi-tenant schema bootstrap. Creates the institutes table,
 * adds `institute_id` to every tenant table, seeds the default institute,
 * backfills legacy data into it, installs the BEFORE INSERT triggers and
 * seeds the Master Admin account. Runs once (guarded by tenant_meta).
 */
function ensureTenantSchema($pdo) {
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS tenant_meta (
            k VARCHAR(50) PRIMARY KEY,
            v VARCHAR(50)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

        $st = $pdo->query("SELECT v FROM tenant_meta WHERE k = 'schema_version'");
        $version = $st ? $st->fetchColumn() : null;
        if ($version === '1') {
            // Schema is already up to date. Self-heal columns/triggers and make
            // sure @tenant matches the session.
            ensureTenantColumnsAndTriggers($pdo);
            $tid = currentTenant();
            if ($tid) {
                try { $pdo->exec("SET @tenant = " . $tid); } catch (\Exception $e) {}
            }
            return;
        }

        // ---- institutes table ----
        $pdo->exec("CREATE TABLE IF NOT EXISTS institutes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            institute_code VARCHAR(20) NOT NULL UNIQUE,
            name VARCHAR(150) NOT NULL,
            address TEXT,
            contact_email VARCHAR(120) DEFAULT '',
            contact_phone VARCHAR(30) DEFAULT '',
            subscription_plan VARCHAR(30) NOT NULL DEFAULT 'Free',
            subscription_start DATE DEFAULT NULL,
            subscription_end DATE DEFAULT NULL,
            status ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

        // ---- admins: add tenant columns ----
        ensureColumn($pdo, 'admins', 'role',         "VARCHAR(50) NOT NULL DEFAULT 'Super Admin'");
        ensureColumn($pdo, 'admins', 'institute_id', 'INT DEFAULT NULL');
        ensureColumn($pdo, 'admins', 'status',       "ENUM('active','suspended') NOT NULL DEFAULT 'active'");

        // ---- all tenant tables (create if missing, then add institute_id) ----
        $tenantTables = [
            "CREATE TABLE IF NOT EXISTS courses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                code VARCHAR(20) NOT NULL UNIQUE,
                description TEXT,
                duration VARCHAR(50) DEFAULT '',
                timing_start TIME DEFAULT NULL,
                timing_end TIME DEFAULT NULL,
                fees DECIMAL(10,2) DEFAULT 0,
                batch VARCHAR(50) DEFAULT '',
                students_per_batch INT DEFAULT 20,
                status ENUM('active','inactive') DEFAULT 'active',
                fee_structure_type ENUM('basic','installment') DEFAULT 'basic',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS course_fee_components (
                id INT AUTO_INCREMENT PRIMARY KEY,
                course_id INT NOT NULL,
                component_name VARCHAR(50) NOT NULL,
                amount DECIMAL(10,2) NOT NULL DEFAULT 0
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS course_installments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                course_id INT NOT NULL,
                installment_number INT NOT NULL,
                amount DECIMAL(10,2) NOT NULL DEFAULT 0,
                due_date DATE DEFAULT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS batches (
                id INT AUTO_INCREMENT PRIMARY KEY,
                course_id INT NOT NULL,
                batch_name VARCHAR(100) NOT NULL,
                start_date DATE DEFAULT NULL,
                end_date DATE DEFAULT NULL,
                duration VARCHAR(50) DEFAULT '',
                timing_start TIME DEFAULT NULL,
                timing_end TIME DEFAULT NULL,
                students_per_batch INT DEFAULT 20,
                status ENUM('active','completed','upcoming') DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS students (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_name VARCHAR(100) NOT NULL,
                father_name VARCHAR(100) NOT NULL DEFAULT '',
                current_education VARCHAR(100) DEFAULT '',
                age INT DEFAULT 0,
                whatsapp_number VARCHAR(20) DEFAULT '',
                parents_whatsapp_number VARCHAR(20) DEFAULT '',
                address TEXT,
                course_id INT NOT NULL,
                duration VARCHAR(50) DEFAULT '',
                admission_fee DECIMAL(10,2) DEFAULT 0,
                admission_waiver DECIMAL(10,2) DEFAULT 0,
                base_fee DECIMAL(10,2) DEFAULT NULL,
                enroll_date DATE DEFAULT NULL,
                completion_date DATE DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS library_members (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_id INT NOT NULL UNIQUE,
                join_date DATE NOT NULL,
                membership_status ENUM('active','expired') DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS library_students (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_name VARCHAR(100) NOT NULL,
                father_name VARCHAR(100) DEFAULT '',
                contact_number VARCHAR(20) DEFAULT '',
                cnic VARCHAR(20) DEFAULT '',
                whatsapp_number VARCHAR(20) DEFAULT '',
                address TEXT,
                current_education VARCHAR(100) DEFAULT '',
                purpose VARCHAR(200) DEFAULT '',
                arrival_time TIME DEFAULT NULL,
                leave_time TIME DEFAULT NULL,
                fees DECIMAL(10,2) DEFAULT 0,
                enroll_date DATE DEFAULT NULL,
                admission_fee DECIMAL(10,2) DEFAULT 0,
                admission_fee_waiver DECIMAL(10,2) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS fees (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_id INT NOT NULL,
                fee_type ENUM('course_fee','library_fee') NOT NULL,
                course_id INT DEFAULT NULL,
                amount DECIMAL(10,2) NOT NULL,
                payment_date DATE NOT NULL,
                status ENUM('paid','pending') DEFAULT 'paid',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS fee_transactions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                batch_id VARCHAR(64) DEFAULT NULL,
                student_id INT DEFAULT NULL,
                library_student_id INT DEFAULT NULL,
                degree_student_id INT DEFAULT NULL,
                student_type ENUM('course','library','degree') NOT NULL,
                month_year VARCHAR(20) NOT NULL,
                amount DECIMAL(10,2) NOT NULL DEFAULT 0,
                status ENUM('paid','unpaid') NOT NULL DEFAULT 'unpaid',
                recipient_name VARCHAR(100) DEFAULT '',
                depositor_name VARCHAR(100) DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS degree_programs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                code VARCHAR(20) NOT NULL UNIQUE,
                description TEXT,
                duration VARCHAR(50) DEFAULT '',
                fees DECIMAL(10,2) DEFAULT 0,
                status ENUM('active','inactive') DEFAULT 'active',
                fee_structure_type ENUM('basic','installment') DEFAULT 'basic',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS degree_fee_components (
                id INT AUTO_INCREMENT PRIMARY KEY,
                degree_program_id INT NOT NULL,
                component_name VARCHAR(50) NOT NULL,
                amount DECIMAL(10,2) NOT NULL DEFAULT 0
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS degree_installments (
                id INT AUTO_INCREMENT PRIMARY KEY,
                degree_program_id INT NOT NULL,
                installment_number INT NOT NULL,
                amount DECIMAL(10,2) NOT NULL DEFAULT 0,
                due_date DATE DEFAULT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS degree_students (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_name VARCHAR(100) NOT NULL,
                father_name VARCHAR(100) NOT NULL DEFAULT '',
                current_education VARCHAR(100) DEFAULT '',
                age INT DEFAULT 0,
                whatsapp_number VARCHAR(20) DEFAULT '',
                parents_whatsapp_number VARCHAR(20) DEFAULT '',
                address TEXT,
                degree_program_id INT NOT NULL,
                duration VARCHAR(50) DEFAULT '',
                admission_fee DECIMAL(10,2) DEFAULT 0,
                admission_waiver DECIMAL(10,2) DEFAULT 0,
                base_fee DECIMAL(10,2) DEFAULT NULL,
                enroll_date DATE DEFAULT NULL,
                completion_date DATE DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS candidates (
                id INT AUTO_INCREMENT PRIMARY KEY,
                student_name VARCHAR(255) NOT NULL,
                father_name VARCHAR(255) DEFAULT '',
                current_education VARCHAR(255) DEFAULT '',
                age INT DEFAULT 0,
                whatsapp_number VARCHAR(50) DEFAULT '',
                parents_whatsapp_number VARCHAR(50) DEFAULT '',
                address TEXT,
                admission_fee DECIMAL(10,2) DEFAULT 0,
                admission_waiver DECIMAL(10,2) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS candidate_courses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                candidate_id INT NOT NULL,
                course_id INT DEFAULT NULL,
                is_library TINYINT(1) DEFAULT 0,
                fees DECIMAL(10,2) DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS faculty (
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
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS faculty_courses (
                id INT AUTO_INCREMENT PRIMARY KEY,
                faculty_id INT NOT NULL,
                course_id INT DEFAULT NULL,
                degree_program_id INT DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
            "CREATE TABLE IF NOT EXISTS office_work (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                description VARCHAR(255) DEFAULT '',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
        ];
        foreach ($tenantTables as $sql) {
            try { $pdo->exec($sql); } catch (\Exception $e) { /* ignore */ }
        }
        foreach (TENANT_TABLES as $tbl) {
            ensureColumn($pdo, $tbl, 'institute_id', 'INT NOT NULL DEFAULT 0');
        }

        // ---- default institute (legacy data lives here) ----
        $cnt = $pdo->query("SELECT COUNT(*) FROM institutes")->fetchColumn();
        if ((int)$cnt === 0) {
            $code = 'INS-' . strtoupper(substr(md5(uniqid('', true)), 0, 6));
            $pdo->prepare("INSERT INTO institutes (institute_code, name, subscription_plan, status) VALUES (?, 'My Institute', 'Free', 'active')")
                ->execute([$code]);
        }

        // ---- backfill legacy rows into the default institute ----
        $defaultId = (int)$pdo->query("SELECT MIN(id) FROM institutes")->fetchColumn();
        if ($defaultId > 0) {
            foreach (TENANT_TABLES as $tbl) {
                try {
                    $pdo->exec("UPDATE `$tbl` SET institute_id = $defaultId WHERE institute_id = 0 OR institute_id IS NULL");
                } catch (\Exception $e) { /* ignore */ }
            }
            // Existing admins belong to the default institute.
            try {
                $pdo->exec("UPDATE admins SET institute_id = $defaultId WHERE (institute_id IS NULL OR institute_id = 0) AND (role IS NULL OR role <> 'Master Admin')");
            } catch (\Exception $e) { /* ignore */ }
        }

        // ---- BEFORE INSERT triggers: stamp @tenant onto every new row ----
        foreach (TENANT_TABLES as $tbl) {
            try {
                $pdo->exec("DROP TRIGGER IF EXISTS trg_{$tbl}_tenant");
                $pdo->exec("CREATE TRIGGER trg_{$tbl}_tenant BEFORE INSERT ON `$tbl`
                    FOR EACH ROW SET NEW.institute_id = IFNULL(@tenant, NEW.institute_id)");
            } catch (\Exception $e) { /* ignore */ }
        }

        // ---- seed Master Admin (platform owner) ----
        $chk = $pdo->prepare("SELECT COUNT(*) FROM admins WHERE username = 'master'");
        $chk->execute();
        if ((int)$chk->fetchColumn() === 0) {
            $pdo->prepare("INSERT INTO admins (username, password, full_name, role, institute_id, status) VALUES (?, ?, 'Platform Master Admin', 'Master Admin', NULL, 'active')")
                ->execute(['master', password_hash('master123', PASSWORD_DEFAULT)]);
        }

        // ---- ensure default institute has a Super Admin ----
        $sa = $pdo->prepare("SELECT COUNT(*) FROM admins WHERE institute_id = ? AND role = 'Super Admin'");
        $sa->execute([$defaultId]);
        if ($defaultId > 0 && (int)$sa->fetchColumn() === 0) {
            $pdo->prepare("INSERT INTO admins (username, password, full_name, role, institute_id, status) VALUES (?, ?, 'Super Admin', 'Super Admin', ?, 'active')")
                ->execute(['admin_' . strtolower(substr(md5('seed' . $defaultId), 0, 8)), password_hash('admin123', PASSWORD_DEFAULT), $defaultId]);
        }

        $pdo->exec("INSERT INTO tenant_meta (k, v) VALUES ('schema_version', '1') ON DUPLICATE KEY UPDATE v = '1'");

        $tid = currentTenant();
        if ($tid) {
            try { $pdo->exec("SET @tenant = " . $tid); } catch (\Exception $e) {}
        }
    } catch (\Exception $e) {
        // Schema bootstrap must never break API responses.
        error_log('ensureTenantSchema: ' . $e->getMessage());
    }
}

// ============================================================
// ORIGINAL SCHEMA HELPERS (now tenant-aware)
// ============================================================

// Make sure the students table has all columns used by add/edit flows.
function ensureStudentsSchema($pdo) {
    ensureColumn($pdo, 'students', 'admission_fee',       'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'students', 'admission_waiver',    'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'students', 'base_fee',            'DECIMAL(10,2) DEFAULT NULL');
    ensureColumn($pdo, 'students', 'duration',            'VARCHAR(50) DEFAULT \'\'');
    ensureColumn($pdo, 'students', 'enroll_date',         'DATE DEFAULT NULL');
    ensureColumn($pdo, 'students', 'completion_date',     'DATE DEFAULT NULL');
    ensureColumn($pdo, 'students', 'parents_whatsapp_number', 'VARCHAR(20) DEFAULT \'\'');
    ensureColumn($pdo, 'students', 'current_education',   'VARCHAR(100) DEFAULT \'\'');
    ensureColumn($pdo, 'students', 'status',              "ENUM('active','completed','left') DEFAULT 'active'");
    ensureColumn($pdo, 'students', 'batch_id',            'INT DEFAULT NULL');
}

// Make sure the batches table exists and every course with students has a default "Batch 1".
function ensureBatchSchema($pdo) {
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS batches (
            id INT AUTO_INCREMENT PRIMARY KEY,
            course_id INT NOT NULL,
            batch_name VARCHAR(100) NOT NULL,
            start_date DATE DEFAULT NULL,
            end_date DATE DEFAULT NULL,
            duration VARCHAR(50) DEFAULT '',
            timing_start TIME DEFAULT NULL,
            timing_end TIME DEFAULT NULL,
            students_per_batch INT DEFAULT 20,
            status ENUM('active','completed','upcoming') DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (\Exception $e) { /* ignore */ }
    ensureColumn($pdo, 'batches', 'institute_id', 'INT NOT NULL DEFAULT 0');
    ensureColumn($pdo, 'students', 'batch_id', 'INT DEFAULT NULL');

    // Backfill: for every course in THIS institute that has students but no batches yet,
    // create a default "Batch 1" and assign all its existing students to it (idempotent).
    $tid = currentTenant();
    $tcol = $tid ? 'AND c.institute_id = ' . (int)$tid : '';
    try {
        $rows = $pdo->query("SELECT c.id FROM courses c
            WHERE EXISTS (SELECT 1 FROM students s WHERE s.course_id = c.id AND s.institute_id = c.institute_id)
              AND NOT EXISTS (SELECT 1 FROM batches b WHERE b.course_id = c.id AND b.institute_id = c.institute_id)
              $tcol")->fetchAll();
        foreach ($rows as $row) {
            $cid = (int)$row['id'];
            $pdo->prepare("INSERT INTO batches (course_id, batch_name, students_per_batch) VALUES (?, 'Batch 1', 20)")->execute([$cid]);
            $bid = $pdo->lastInsertId();
            $pdo->prepare("UPDATE students SET batch_id = ? WHERE course_id = ? AND batch_id IS NULL" . ($tid ? " AND institute_id = " . (int)$tid : ''))->execute([$bid, $cid]);
        }
    } catch (\Exception $e) { /* ignore */ }
}

// Make sure the library_students table has the columns used by add/edit flows.
function ensureLibrarySchema($pdo) {
    ensureColumn($pdo, 'library_students', 'admission_fee',       'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'library_students', 'admission_fee_waiver','DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'library_students', 'current_education',   'VARCHAR(100) DEFAULT \'\'');
    ensureColumn($pdo, 'library_students', 'enroll_date',         'DATE DEFAULT NULL');
    ensureColumn($pdo, 'library_students', 'status',              "ENUM('active','completed','left') DEFAULT 'active'");
}

// Make sure the degree_students table has the columns used by add/edit flows.
function ensureDegreeSchema($pdo) {
    ensureColumn($pdo, 'degree_students', 'admission_fee',       'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'degree_students', 'admission_waiver',    'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'degree_students', 'base_fee',            'DECIMAL(10,2) DEFAULT NULL');
    ensureColumn($pdo, 'degree_students', 'duration',            'VARCHAR(50) DEFAULT \'\'');
    ensureColumn($pdo, 'degree_students', 'enroll_date',         'DATE DEFAULT NULL');
    ensureColumn($pdo, 'degree_students', 'completion_date',     'DATE DEFAULT NULL');
    ensureColumn($pdo, 'degree_students', 'parents_whatsapp_number', 'VARCHAR(20) DEFAULT \'\'');
    ensureColumn($pdo, 'degree_students', 'status',              "ENUM('active','completed','left') DEFAULT 'active'");
}

// Make sure the candidates table has the columns used by add/edit flows.
function ensureCandidatesSchema($pdo) {
    ensureColumn($pdo, 'candidates', 'admission_fee',       'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'candidates', 'admission_waiver',    'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'candidate_courses', 'fees',         'DECIMAL(10,2) DEFAULT 0');
    ensureColumn($pdo, 'candidate_courses', 'is_library',   'TINYINT(1) DEFAULT 0');
    ensureColumn($pdo, 'candidates', 'status',              "ENUM('active','completed','left') DEFAULT 'active'");
}

// Make sure fee_transactions supports candidate student type.
function ensureFeeTransactionSchema($pdo) {
    ensureColumn($pdo, 'fee_transactions', 'candidate_id', 'INT DEFAULT NULL AFTER library_student_id');
    ensureColumn($pdo, 'fee_transactions', 'batch_id', 'VARCHAR(64) DEFAULT NULL');
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM fee_transactions LIKE 'student_type'");
        $row = $stmt->fetch();
        if ($row && stripos((string)($row['Type'] ?? ''), 'candidate') === false) {
            $pdo->exec("ALTER TABLE fee_transactions MODIFY COLUMN student_type ENUM('course','library','degree','candidate') NOT NULL");
        }
    } catch (\Exception $e) { /* ignore */ }
}

// Make sure the faculty office-work schema exists.
function ensureOfficeWorkSchema($pdo) {
    try {
        $pdo->exec("CREATE TABLE IF NOT EXISTS office_work (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL,
            description VARCHAR(255) DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    } catch (\Exception $e) { /* ignore */ }
    ensureColumn($pdo, 'office_work', 'institute_id', 'INT NOT NULL DEFAULT 0');
    ensureColumn($pdo, 'faculty_courses', 'office_work_id', 'INT DEFAULT NULL');

    // Seed a small default set of office work roles for the current institute if empty.
    $tid = currentTenant();
    try {
        $count = $pdo->query("SELECT COUNT(*) FROM office_work WHERE institute_id = " . ($tid ?: 0))->fetchColumn();
        if ((int)$count === 0) {
            $stmt = $pdo->prepare("INSERT INTO office_work (name, description) VALUES (?, ?)");
            $defaults = [
                ['Front Desk / Reception', 'Handling visitors, calls and student inquiries.'],
                ['Accounts & Billing', 'Fee collection, challans and record keeping.'],
                ['General Office Work', 'Documentation, coordination and daily office tasks.']
            ];
            foreach ($defaults as $d) {
                $stmt->execute($d);
            }
        }
    } catch (\Exception $e) { /* ignore */ }
}

/**
 * Auto-create an 'unpaid' fee record for the CURRENT month when a student is added.
 * Rows are tagged with the active tenant automatically (BEFORE INSERT trigger).
 */
function createInitialFeeRecord($pdo, $idType, $id, $monthlyFee) {
    if (!$id) return;
    $typeMap = [
        'student_id'         => 'course',
        'library_student_id' => 'library',
        'degree_student_id'  => 'degree',
        'candidate_id'       => 'candidate'
    ];
    $studentType = $typeMap[$idType] ?? null;
    if (!$studentType) return;
    $tid = currentTenant();
    $tcol = $tid ? ' AND institute_id = ' . (int)$tid : '';
    $monthYear = date('F Y'); // e.g. "August 2026"

    // If no explicit monthly fee was given, fall back to the student's configured
    // default fee (course fee, library fee, program fee, or sum of candidate fees).
    $fee = (float)$monthlyFee;
    if ($fee <= 0) {
        try {
            if ($idType === 'student_id') {
                $q = $pdo->prepare("SELECT COALESCE(NULLIF(s.base_fee,0), c.fees) FROM students s JOIN courses c ON c.id = s.course_id WHERE s.id = ? AND s.institute_id = c.institute_id" . $tcol);
            } elseif ($idType === 'library_student_id') {
                $q = $pdo->prepare("SELECT fees FROM library_students WHERE id = ?" . $tcol);
            } elseif ($idType === 'degree_student_id') {
                $q = $pdo->prepare("SELECT COALESCE(NULLIF(ds.base_fee,0), dp.fees) FROM degree_students ds LEFT JOIN degree_programs dp ON dp.id = ds.degree_program_id WHERE ds.id = ? AND ds.institute_id = dp.institute_id" . $tcol);
            } elseif ($idType === 'candidate_id') {
                $q = $pdo->prepare("SELECT COALESCE(SUM(cc.fees),0) FROM candidate_courses cc WHERE cc.candidate_id = ?" . $tcol);
            }
            if (isset($q)) {
                $q->execute([$id]);
                $f = $q->fetchColumn();
                if ($f !== false) $fee = (float)$f;
            }
        } catch (\Exception $e) { /* ignore */ }
    }

    try {
        $col = $idType;
        $chk = $pdo->prepare("SELECT COUNT(*) FROM fee_transactions WHERE $col = ? AND student_type = ? AND month_year = ?" . $tcol);
        $chk->execute([$id, $studentType, $monthYear]);
        if ($chk->fetchColumn() > 0) return; // already has a record for this month

        $stmt = $pdo->prepare("INSERT INTO fee_transactions ($col, student_type, month_year, amount, status) VALUES (?, ?, ?, ?, 'unpaid')");
        $stmt->execute([$id, $studentType, $monthYear, $fee]);
    } catch (\Exception $e) { /* ignore */ }
}

// Backfill: create a current-month 'unpaid' record for every active student that
// doesn't have one yet (scoped to the active tenant). Idempotent.
function backfillCurrentFeeRecords($pdo) {
    $tid = currentTenant();
    if (!$tid) return;
    $tcol = ' AND institute_id = ' . (int)$tid;
    $monthYear = date('F Y');
    $activeClause = "(completion_date IS NULL OR completion_date = '' OR completion_date = '0000-00-00' OR completion_date >= CURDATE()) AND (status IS NULL OR status = 'active')";

    try {
        $pdo->exec("INSERT INTO fee_transactions (student_id, student_type, month_year, amount, status)
            SELECT s.id, 'course', '" . $monthYear . "', COALESCE(NULLIF(s.base_fee,0), c.fees), 'unpaid'
            FROM students s JOIN courses c ON c.id = s.course_id
            WHERE $activeClause $tcol
              AND s.institute_id = c.institute_id
              AND NOT EXISTS (SELECT 1 FROM fee_transactions ft WHERE ft.student_id = s.id AND ft.student_type = 'course' AND ft.month_year = '" . $monthYear . "' AND ft.institute_id = s.institute_id)");
    } catch (\Exception $e) { /* ignore */ }

    try {
        $pdo->exec("INSERT INTO fee_transactions (library_student_id, student_type, month_year, amount, status)
            SELECT ls.id, 'library', '" . $monthYear . "', ls.fees, 'unpaid'
            FROM library_students ls
            WHERE (ls.status IS NULL OR ls.status = 'active') $tcol
              AND NOT EXISTS (SELECT 1 FROM fee_transactions ft WHERE ft.library_student_id = ls.id AND ft.student_type = 'library' AND ft.month_year = '" . $monthYear . "' AND ft.institute_id = ls.institute_id)");
    } catch (\Exception $e) { /* ignore */ }

    try {
        $pdo->exec("INSERT INTO fee_transactions (degree_student_id, student_type, month_year, amount, status)
            SELECT ds.id, 'degree', '" . $monthYear . "', COALESCE(NULLIF(ds.base_fee,0), dp.fees), 'unpaid'
            FROM degree_students ds LEFT JOIN degree_programs dp ON dp.id = ds.degree_program_id
            WHERE $activeClause $tcol
              AND ds.institute_id = dp.institute_id
              AND NOT EXISTS (SELECT 1 FROM fee_transactions ft WHERE ft.degree_student_id = ds.id AND ft.student_type = 'degree' AND ft.month_year = '" . $monthYear . "' AND ft.institute_id = ds.institute_id)");
    } catch (\Exception $e) { /* ignore */ }

    try {
        $pdo->exec("INSERT INTO fee_transactions (candidate_id, student_type, month_year, amount, status)
            SELECT c.id, 'candidate', '" . $monthYear . "', (SELECT COALESCE(SUM(cc.fees),0) FROM candidate_courses cc WHERE cc.candidate_id = c.id), 'unpaid'
            FROM candidates c
            WHERE (c.status IS NULL OR c.status = 'active') $tcol
              AND NOT EXISTS (SELECT 1 FROM fee_transactions ft WHERE ft.candidate_id = c.id AND ft.student_type = 'candidate' AND ft.month_year = '" . $monthYear . "' AND ft.institute_id = c.institute_id)");
    } catch (\Exception $e) { /* ignore */ }

    // Repair: any current-month record with a 0/blank amount gets the correct default fee.
    try {
        $pdo->exec("UPDATE fee_transactions ft
            JOIN students s ON s.id = ft.student_id
            JOIN courses c ON c.id = s.course_id
            SET ft.amount = COALESCE(NULLIF(s.base_fee,0), c.fees)
            WHERE ft.student_type = 'course' AND ft.month_year = '" . $monthYear . "' AND ft.amount <= 0
              AND ft.institute_id = s.institute_id AND s.institute_id = c.institute_id" . $tcol);
    } catch (\Exception $e) { /* ignore */ }

    try {
        $pdo->exec("UPDATE fee_transactions ft
            JOIN degree_students ds ON ds.id = ft.degree_student_id
            LEFT JOIN degree_programs dp ON dp.id = ds.degree_program_id
            SET ft.amount = COALESCE(NULLIF(ds.base_fee,0), dp.fees)
            WHERE ft.student_type = 'degree' AND ft.month_year = '" . $monthYear . "' AND ft.amount <= 0
              AND ft.institute_id = ds.institute_id AND ds.institute_id = dp.institute_id" . $tcol);
    } catch (\Exception $e) { /* ignore */ }

    try {
        $pdo->exec("UPDATE fee_transactions ft
            JOIN library_students ls ON ls.id = ft.library_student_id
            SET ft.amount = ls.fees
            WHERE ft.student_type = 'library' AND ft.month_year = '" . $monthYear . "' AND ft.amount <= 0
              AND ft.institute_id = ls.institute_id" . $tcol);
    } catch (\Exception $e) { /* ignore */ }
}

// ============================================================
// BOOTSTRAP (runs on every request, cheap after first run)
// ============================================================
ensureTenantSchema($pdo);
