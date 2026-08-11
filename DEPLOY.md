# Deploy to InfinityFree

## 1. Create account
https://infinityfree.com → Sign up → verify email

## 2. Create hosting account
Control Panel → **Create Account** → pick a subdomain

## 3. Create MySQL database
Control Panel → **MySQL Databases** → **Create Database**
Note down: Hostname, Database Name, Username, Password

## 4. Update `php/db.php`
Open `php/db.php` and paste the 4 credentials from step 3

## 5. Import database
Control Panel → **phpMyAdmin** → login with step 3 creds
→ **Import** tab → choose `database.sql` → **Go**

## 6. Upload files
Use FTP (FileZilla) or the File Manager in the control panel
Upload **all files** to `/htdocs/` directory

## 7. Visit your site
`http://your-subdomain.infinityfreeapp.com`
Login: `admin` / `admin123`
