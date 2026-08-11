<?php
require_once __DIR__ . '/db.php';

try {
    // Add role column if not exists
    $stmt = $pdo->query("SHOW COLUMNS FROM admins LIKE 'role'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE admins ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT 'Super Admin' AFTER full_name");
        echo "Column 'role' added.<br>";
    } else {
        echo "Column 'role' already exists.<br>";
    }

    // Update existing admin to Super Admin
    $pdo->exec("UPDATE admins SET role = 'Super Admin' WHERE username = 'admin'");
    echo "Updated admin role.<br>";

    // Insert HR Manager if not exists
    $check = $pdo->prepare("SELECT COUNT(*) FROM admins WHERE username = 'hr'");
    $check->execute();
    if ($check->fetchColumn() == 0) {
        $pdo->prepare("INSERT INTO admins (username, password, full_name, role) VALUES (?, ?, ?, ?)")->execute([
            'hr', password_hash('hr123', PASSWORD_DEFAULT), 'HR Manager', 'HR Manager'
        ]);
        echo "HR Manager created (hr / hr123).<br>";
    } else {
        echo "HR Manager already exists.<br>";
    }

    // Insert Director Admin if not exists
    $check = $pdo->prepare("SELECT COUNT(*) FROM admins WHERE username = 'director'");
    $check->execute();
    if ($check->fetchColumn() == 0) {
        $pdo->prepare("INSERT INTO admins (username, password, full_name, role) VALUES (?, ?, ?, ?)")->execute([
            'director', password_hash('director123', PASSWORD_DEFAULT), 'Director Admin', 'Director Admin'
        ]);
        echo "Director Admin created (director / director123).<br>";
    } else {
        echo "Director Admin already exists.<br>";
    }

    echo "<br>Done! You can now log in with:<br>";
    echo "- admin / admin123 (Super Admin)<br>";
    echo "- hr / hr123 (HR Manager)<br>";
    echo "- director / director123 (Director Admin)<br>";
} catch (PDOException $e) {
    echo "Error: " . $e->getMessage();
}
