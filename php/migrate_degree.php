<?php
require_once __DIR__ . '/db.php';

try {
    // Create degree_programs table
    $pdo->exec("CREATE TABLE IF NOT EXISTS degree_programs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        code VARCHAR(20) NOT NULL UNIQUE,
        description TEXT,
        duration VARCHAR(50) DEFAULT '',
        fees DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Create degree_students table
    $pdo->exec("CREATE TABLE IF NOT EXISTS degree_students (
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (degree_program_id) REFERENCES degree_programs(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Alter fee_transactions to support degree students
    try { $pdo->exec("ALTER TABLE fee_transactions ADD COLUMN degree_student_id INT DEFAULT NULL AFTER library_student_id"); } catch (PDOException $e) {}
    try { $pdo->exec("ALTER TABLE fee_transactions MODIFY COLUMN student_type ENUM('course','library','degree') NOT NULL"); } catch (PDOException $e) {}

    // Insert sample degree programs
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM degree_programs");
    $stmt->execute();
    if ($stmt->fetchColumn() == 0) {
        $pdo->exec("INSERT INTO degree_programs (name, code, description, duration, fees) VALUES
            ('Bachelor of Computer Science', 'BCS', 'Four-year degree program in Computer Science', '4 years', 5000.00),
            ('Bachelor of Business Administration', 'BBA', 'Four-year degree in Business Administration', '4 years', 4000.00),
            ('Associate Degree in Commerce', 'ADC', 'Two-year associate degree in Commerce', '2 years', 3000.00)");
    }

    // Degree program fee structure enhancements
    try { $pdo->exec("ALTER TABLE degree_programs ADD COLUMN status ENUM('active','inactive') DEFAULT 'active' AFTER fees"); } catch (PDOException $e) {}
    try { $pdo->exec("ALTER TABLE degree_programs ADD COLUMN fee_structure_type ENUM('basic','installment') DEFAULT 'basic' AFTER status"); } catch (PDOException $e) {}

    // Create degree_fee_components table
    $pdo->exec("CREATE TABLE IF NOT EXISTS degree_fee_components (
        id INT AUTO_INCREMENT PRIMARY KEY,
        degree_program_id INT NOT NULL,
        component_name VARCHAR(50) NOT NULL,
        amount DECIMAL(10,2) NOT NULL DEFAULT 0,
        FOREIGN KEY (degree_program_id) REFERENCES degree_programs(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    // Create degree_installments table
    $pdo->exec("CREATE TABLE IF NOT EXISTS degree_installments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        degree_program_id INT NOT NULL,
        installment_number INT NOT NULL,
        amount DECIMAL(10,2) NOT NULL DEFAULT 0,
        due_date DATE DEFAULT NULL,
        FOREIGN KEY (degree_program_id) REFERENCES degree_programs(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");

    echo json_encode(['success' => true, 'message' => 'All tables migrated successfully.']);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Migration failed: ' . $e->getMessage()]);
}
