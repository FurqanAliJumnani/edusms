# HRM & Admin Management System

An offline-capable **HRM & Admin Management System** built with **HTML, CSS, JavaScript, PHP, and MySQL** — designed to run locally via XAMPP.

## Features

- **Secure Admin Login** — password-hashed authentication
- **Dashboard Home** — summary cards showing:
  - **Courses** — list of courses (AI, CS, ENG L) with enrolled student counts
  - **Library** — total active library members
  - **Fees** — total revenue collected, broken down by source
- **Courses Page** — detailed course list with enrollment stats
- **Library Page** — active members with student & course details  
- **Fees Page** — fee collection summary with grand total
- **Responsive Design** — works on desktop, tablet, and mobile
- **Live Clock** — real-time date/time in the top bar
- **Session Management** — persistent login via `sessionStorage`

## System Architecture

```
hrm-system/
├── index.html          # Login page
├── dashboard.html      # Main dashboard (after login)
├── database.sql        # MySQL schema + dummy data
├── README.md           # This file
├── css/
│   └── style.css       # All styling (modern, responsive)
├── js/
│   ├── login.js        # Login form logic (AJAX → PHP)
│   └── dashboard.js    # Dashboard logic (AJAX → PHP, dynamic rendering)
└── php/
    ├── db.php          # PDO database connection
    ├── login.php       # Login authentication API
    ├── dashboard.php   # Dashboard summary data API
    └── library.php     # Library members detail API
```

### How JavaScript Interacts with MySQL

JavaScript running in the browser **cannot** connect to MySQL directly. Instead:

1. **JavaScript** makes `fetch()` AJAX calls to PHP endpoint files
2. **PHP** scripts connect to MySQL using PDO, run queries, and return JSON
3. **JavaScript** receives the JSON response and dynamically updates the HTML/DOM

Example flow for login:

```
login.js  ──fetch()──→  login.php  ──PDO──→  MySQL
   ↑                        │
   └──── JSON response ←────┘
```

## Setup Instructions

### 1. Install XAMPP

Download and install [XAMPP](https://www.apachefriends.org/) (includes Apache, PHP, MySQL).

### 2. Start Services

Open the **XAMPP Control Panel** and start:
- **Apache** (Web Server)
- **MySQL** (Database Server)

### 3. Place Project Files

Copy the entire `hrm-system` folder into the XAMPP `htdocs` directory:

```
C:\xampp\htdocs\hrm-system\
```

### 4. Create the Database

Open your browser and go to: [http://localhost/phpmyadmin](http://localhost/phpmyadmin)

- Click the **SQL** tab
- Open `database.sql` from this project, copy its contents, paste into the SQL box, and click **Go**

Or import via command line:

```bash
mysql -u root < C:\xampp\htdocs\hrm-system\database.sql
```

### 5. Access the Application

Open your browser and navigate to:

```
http://localhost/hrm-system/
```

### 6. Login Credentials

| Field    | Value     |
|----------|-----------|
| Username | `admin`   |
| Password | `admin123`|

## Dummy Data

The `database.sql` script creates and populates:

- **1 Admin** — username: `admin`, password: `admin123`
- **3 Courses** — AI, CS, English Literature
- **8 Students** — distributed across courses (some active, some inactive)
- **7 Library Members** — active memberships
- **15 Fee Records** — course fees + library fees (paid & pending)

## Customization

### Database Config

Edit `php/db.php` to change database credentials:

```php
$host   = '127.0.0.1';
$dbname = 'hrm_system';
$user   = 'root';
$pass   = '';
```

### Password Hashing

To generate a new password hash for the admin user, run this PHP snippet:

```php
echo password_hash('your_password', PASSWORD_DEFAULT);
```

Update the `password` column in the `admins` table with the result.

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `Database connection failed` | Ensure MySQL is running in XAMPP |
| `404 Not Found` | Ensure the folder is inside `htdocs` |
| Login doesn't work | Check Apache & MySQL are both running; verify credentials in database |
| Empty data on dashboard | Run the `database.sql` script again |
