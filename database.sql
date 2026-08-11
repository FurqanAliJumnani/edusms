-- =============================================================
-- HRM & Admin Management System - Database Schema
-- Database: hrm_system
-- =============================================================

CREATE DATABASE IF NOT EXISTS hrm_system;
USE hrm_system;

-- -----------------------------------------------------------
-- 1. admins table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'Super Admin',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 2. courses table (extended)
-- -----------------------------------------------------------
DROP TABLE IF EXISTS fee_transactions;
DROP TABLE IF EXISTS fees;
DROP TABLE IF EXISTS library_members;
DROP TABLE IF EXISTS library_students;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS courses;

CREATE TABLE courses (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 3a. course_fee_components table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_fee_components (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    component_name VARCHAR(50) NOT NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 3b. course_installments table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_installments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_id INT NOT NULL,
    installment_number INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    due_date DATE DEFAULT NULL,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 3c. students table (extended with all required fields)
-- -----------------------------------------------------------
CREATE TABLE students (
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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 4. library_members table (restored after drop)
-- -----------------------------------------------------------
CREATE TABLE library_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL UNIQUE,
    join_date DATE NOT NULL,
    membership_status ENUM('active','expired') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 5. fees table (restored after drop)
-- -----------------------------------------------------------
CREATE TABLE fees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    fee_type ENUM('course_fee','library_fee') NOT NULL,
    course_id INT DEFAULT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATE NOT NULL,
    status ENUM('paid','pending') DEFAULT 'paid',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 6. library_students table (new, separate)
-- -----------------------------------------------------------
CREATE TABLE library_students (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- Dummy data for library_students
-- -----------------------------------------------------------
INSERT INTO library_students (student_name, father_name, contact_number, cnic, whatsapp_number, address, current_education, purpose, arrival_time, leave_time, fees, enroll_date, admission_fee, admission_fee_waiver) VALUES
('John Library', 'Peter Library', '555-1001', '12345-6789012-3', '555-2001', '100 Library St, Booktown', 'BS Library Science', 'Study', '09:00:00', '17:00:00', 300.00, '2026-01-10', 0, 0),
('Jane Reader', 'Mark Reader', '555-1002', '12345-6789012-4', '555-2002', '200 Book Ave, Readville', 'MA Literature', 'Research', '10:00:00', '16:00:00', 300.00, '2026-02-05', 500, 50.00),
('Sam Study', 'Nick Study', '555-1003', '12345-6789012-5', '555-2003', '300 Learn Rd, Studytown', 'BS Computer Science', 'Group Study', '08:30:00', '18:00:00', 300.00, '2026-03-01', 0, 0);

-- =============================================================
-- DUMMY DATA
-- =============================================================

-- Admin user (password = admin123, hashed with PHP password_hash)
INSERT INTO admins (username, password, full_name, role) VALUES
('admin', '$2y$10$lOFdhrohFTyaHYyswJZqZuwWgtwUBkuMlqN50rvvk7y5pgrx8E8VK', 'System Administrator', 'Super Admin'),
('hr', '$2y$10$lOFdhrohFTyaHYyswJZqZuwWgtwUBkuMlqN50rvvk7y5pgrx8E8VK', 'HR Manager', 'HR Manager'),
('director', '$2y$10$lOFdhrohFTyaHYyswJZqZuwWgtwUBkuMlqN50rvvk7y5pgrx8E8VK', 'Director Admin', 'Director Admin');

-- Courses with extended fields
INSERT INTO courses (name, code, description, duration, timing_start, timing_end, fees, batch, students_per_batch, status, fee_structure_type) VALUES
('Artificial Intelligence', 'AI', 'Advanced AI and Machine Learning course covering neural networks, deep learning, and NLP.', '6 months', '09:00:00', '11:00:00', 2500.00, 'Morning', 20, 'active', 'basic'),
('Computer Science', 'CS', 'Comprehensive Computer Science program covering algorithms, data structures, and software engineering.', '4 months', '11:00:00', '13:00:00', 2000.00, 'Morning', 25, 'active', 'basic'),
('English Literature', 'ENG L', 'Study of English literature from classic to contemporary works.', '3 months', '14:00:00', '16:00:00', 4000.00, 'Evening', 15, 'active', 'basic');

-- Students with all required fields
INSERT INTO students (student_name, father_name, current_education, age, whatsapp_number, parents_whatsapp_number, address, course_id, duration, admission_fee, admission_waiver, enroll_date, completion_date) VALUES
('Alice Johnson',  'Michael Johnson',  'BS Computer Science', 22, '555-0101', '555-0191', '123 Main St, Cityville', 1, '6 months', 2500.00, 200.00, '2026-01-15', '2026-07-15'),
('Bob Smith',      'Robert Smith',     'MS AI',               25, '555-0102', '555-0192', '456 Oak Ave, Townsville', 1, '6 months', 2500.00, 0, '2026-02-01', '2026-08-01'),
('Carol White',    'Thomas White',     'BS Math',             23, '555-0103', '555-0193', '789 Pine Rd, Villageburg', 2, '4 months', 2000.00, 150.00, '2026-01-20', '2026-05-20'),
('David Brown',    'James Brown',      'BS Physics',          24, '555-0104', '555-0194', '321 Elm St, Metropolis', 2, '4 months', 2000.00, 0, '2026-03-05', '2026-07-05'),
('Eve Davis',      'William Davis',    'MA English',          26, '555-0105', '555-0195', '654 Maple Dr, Hamlet', 3, '3 months', 4000.00, 100.00, '2026-01-10', '2026-04-10'),
('Frank Miller',   'George Miller',    'BS English',          21, '555-0106', '555-0196', '987 Cedar Ln, Riverside', 3, '3 months', 4000.00, 0, '2026-02-15', '2026-05-15'),
('Grace Wilson',   'Henry Wilson',     'BS AI',               24, '555-0107', '555-0197', '147 Birch Ct, Lakewood', 1, '6 months', 2500.00, 250.00, '2026-03-01', '2026-09-01'),
('Henry Taylor',   'Charles Taylor',   'BS Engineering',      23, '555-0108', '555-0198', '258 Walnut Ave, Hilltown', 2, '4 months', 2000.00, 0, '2026-04-01', '2026-08-01');

-- Library members (only active students)
INSERT INTO library_members (student_id, join_date, membership_status) VALUES
(1, '2026-01-16', 'active'),
(2, '2026-02-02', 'active'),
(3, '2026-01-21', 'active'),
(4, '2026-03-06', 'active'),
(5, '2026-01-11', 'active'),
(6, '2026-02-16', 'active'),
(8, '2026-04-02', 'active');

-- Fees (course fees + library fees)
INSERT INTO fees (student_id, fee_type, course_id, amount, payment_date, status) VALUES
(1, 'course_fee', 1, 2500.00, '2026-01-15', 'paid'),
(2, 'course_fee', 1, 2500.00, '2026-02-01', 'paid'),
(3, 'course_fee', 2, 2000.00, '2026-01-20', 'paid'),
(4, 'course_fee', 2, 2000.00, '2026-03-05', 'paid'),
(5, 'course_fee', 3, 1500.00, '2026-01-10', 'paid'),
(6, 'course_fee', 3, 1500.00, '2026-02-15', 'pending'),
(7, 'course_fee', 1, 2500.00, '2026-03-01', 'paid'),
(8, 'course_fee', 2, 2000.00, '2026-04-01', 'paid'),
(1, 'library_fee', NULL, 300.00, '2026-01-16', 'paid'),
(2, 'library_fee', NULL, 300.00, '2026-02-02', 'paid'),
(3, 'library_fee', NULL, 300.00, '2026-01-21', 'paid'),
(4, 'library_fee', NULL, 300.00, '2026-03-06', 'paid'),
(5, 'library_fee', NULL, 300.00, '2026-01-11', 'paid'),
(6, 'library_fee', NULL, 300.00, '2026-02-16', 'pending'),
(8, 'library_fee', NULL, 300.00, '2026-04-02', 'paid');

-- -----------------------------------------------------------
-- 7a. degree_programs table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS degree_programs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(20) NOT NULL UNIQUE,
    description TEXT,
    duration VARCHAR(50) DEFAULT '',
    fees DECIMAL(10,2) DEFAULT 0,
    status ENUM('active','inactive') DEFAULT 'active',
    fee_structure_type ENUM('basic','installment') DEFAULT 'basic',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO degree_programs (name, code, description, duration, fees, status, fee_structure_type) VALUES
('Bachelor of Computer Science', 'BCS', 'Four-year degree program in Computer Science', '4 years', 5000.00, 'active', 'basic'),
('Bachelor of Business Administration', 'BBA', 'Four-year degree in Business Administration', '4 years', 4000.00, 'active', 'basic'),
('Associate Degree in Commerce', 'ADC', 'Two-year associate degree in Commerce', '2 years', 3000.00, 'active', 'basic');

-- -----------------------------------------------------------
-- 7aa. degree_fee_components table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS degree_fee_components (
    id INT AUTO_INCREMENT PRIMARY KEY,
    degree_program_id INT NOT NULL,
    component_name VARCHAR(50) NOT NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    FOREIGN KEY (degree_program_id) REFERENCES degree_programs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 7ab. degree_installments table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS degree_installments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    degree_program_id INT NOT NULL,
    installment_number INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    due_date DATE DEFAULT NULL,
    FOREIGN KEY (degree_program_id) REFERENCES degree_programs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 7b. degree_students table
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS degree_students (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------
-- 7c. fee_transactions table (monthly fee tracking)
-- -----------------------------------------------------------
CREATE TABLE fee_transactions (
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
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (library_student_id) REFERENCES library_students(id) ON DELETE CASCADE,
    FOREIGN KEY (degree_student_id) REFERENCES degree_students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Sample fee_transactions (June 2026 = current month)
INSERT INTO fee_transactions (student_id, library_student_id, student_type, month_year, amount, status, recipient_name, depositor_name) VALUES
(1, NULL, 'course', 'June 2026', 2500.00, 'paid', 'Admin', 'Alice Johnson'),
(2, NULL, 'course', 'June 2026', 2500.00, 'unpaid', '', ''),
(3, NULL, 'course', 'June 2026', 2000.00, 'paid', 'Admin', 'Carol White'),
(4, NULL, 'course', 'June 2026', 2000.00, 'unpaid', '', ''),
(5, NULL, 'course', 'June 2026', 1500.00, 'paid', 'Admin', 'Eve Davis'),
(6, NULL, 'course', 'June 2026', 1500.00, 'unpaid', '', ''),
(7, NULL, 'course', 'June 2026', 2500.00, 'unpaid', '', ''),
(8, NULL, 'course', 'June 2026', 2000.00, 'paid', 'Admin', 'Henry Taylor'),
(NULL, 1, 'library', 'June 2026', 300.00, 'paid', 'Admin', 'John Library'),
(NULL, 2, 'library', 'June 2026', 300.00, 'unpaid', '', ''),
(NULL, 3, 'library', 'June 2026', 300.00, 'paid', 'Admin', 'Sam Study');
