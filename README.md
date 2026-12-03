# Pocket Shop Enquiry Tracker

A small local enquiry tracker built with Java 17+, the built-in Java HTTP server, JDBC, XAMPP MariaDB, and plain HTML/CSS/JavaScript. It uses no Maven or web framework.

## Requirements

- JDK 17 or newer (`java -version` and `javac -version` should both work)
- XAMPP with its MariaDB service running
- `lib/mariadb-java-client-4.0.0.jar` (already included in this workspace)
- A browser

## First-time setup

1. Start **MySQL** in the XAMPP Control Panel.
2. Open phpMyAdmin, select **SQL**, and run the contents of `database/setup.sql` to create the `enquiry_tracker` database.
3. In PowerShell, from the project folder, copy the example configuration:

   ```powershell
   Copy-Item config.properties.example config.properties
   notepad config.properties
   ```

4. In `config.properties`, enter your database username and password. Choose a private admin username and password of at least 12 characters. Do not share this file; it is ignored by Git.
5. In PowerShell, from the project folder, start the app:

   ```powershell
   .\run.bat
   ```

The app creates the enquiry and admin tables the first time it connects. Open `http://localhost:8080` for the customer form and `http://localhost:8080/admin.html` for the admin page. Sign in with the username and password set in `config.properties`.

The app binds to `127.0.0.1` for local use. Admin sessions are kept in memory and will end when the app stops. The initial admin account is created only if that username is not already in the database; changing the password in the config later does not change an existing account.

## Database connection

The default URL is `jdbc:mariadb://localhost:3306/enquiry_tracker?sslMode=disable` for local XAMPP MariaDB. Update `db.url`, `db.username`, and `db.password` in `config.properties` if your XAMPP port or database credentials differ.