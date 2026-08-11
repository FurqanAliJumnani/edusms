<?php
require_once __DIR__ . '/db.php';
header('Content-Type: text/plain');

try {
    $pdo->exec("CREATE TABLE IF NOT EXISTS candidates (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_name VARCHAR(255) NOT NULL,
        father_name VARCHAR(255) DEFAULT '',
        current_education VARCHAR(255) DEFAULT '',
        age INT DEFAULT 0,
        whatsapp_number VARCHAR(50) DEFAULT '',
        parents_whatsapp_number VARCHAR(50) DEFAULT '',
        address TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    echo "candidates table OK\n";

    $pdo->exec("CREATE TABLE IF NOT EXISTS candidate_courses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        candidate_id INT NOT NULL,
        course_id INT DEFAULT NULL,
        is_library TINYINT(1) DEFAULT 0,
        fees DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    echo "candidate_courses table OK\n";

} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
