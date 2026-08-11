# HRM & Admin System - Progress

## Done
- [x] Project structure created
- [x] database.sql with 6 tables + dummy data
- [x] PHP APIs: db.php, login.php, dashboard.php, library.php, courses.php, students.php, library_students.php
- [x] Login page (index.html + js/login.js)
- [x] Dashboard (dashboard.html + js/dashboard.js) with SPA routing, all tabs
- [x] CSS with sidebar overlay (always), responsive design
- [x] Library Student Management page with Add modal, data table, Delete

## API Endpoints (all verified)
- `php/login.php` — POST auth
- `php/dashboard.php` — GET aggregated stats
- `php/courses.php` — GET/POST/DELETE
- `php/students.php` — GET/POST/DELETE
- `php/library.php` — GET library_members (old)
- `php/library_students.php` — GET/POST/DELETE (new)

## Key Decisions
- Sidebar always overlay (position: fixed, transform off-screen, no margin-left on .main)
- Hamburger always visible on all screen sizes
- Library page uses dedicated `library_students` table (standalone, not joined)
- Fees page rebuilt with monthly fee_transactions table, 4 summary cards, search/filter, data table with conditional coloring, Submit Fee modal with Save + Print/Save (PDF via jsPDF)

## Deploy
- `C:\xampp\htdocs\hrm-system\`
- Login: admin / admin123
