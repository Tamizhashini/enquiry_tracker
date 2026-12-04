# Enquiry Tracker

A small web application for collecting shop enquiries and managing them from an admin dashboard. It uses Java 17+, the built-in Java HTTP server, JDBC, XAMPP MariaDB, and plain HTML, CSS, and JavaScript. No Maven or web framework is required.

## Requirements

- Windows
- JDK 17 or newer (`java` and `javac` available in PowerShell)
- XAMPP with its MySQL/MariaDB service
- The MariaDB JDBC driver included at `lib\mariadb-java-client-4.0.0.jar`
- A web browser

## Set up the database and app

1. Start **MySQL** in the XAMPP Control Panel and leave it running.
2. Open PowerShell in the project folder.
3. Create your local configuration file:

   ```powershell
   Copy-Item config.properties.example config.properties
   notepad config.properties
   ```

4. Configure the database connection:

   ```properties
   db.url=jdbc:mariadb://localhost:3306/enquiry_tracker?sslMode=disable
   db.username=root
   db.password=
   ```

   These are typical XAMPP defaults. If your MariaDB username, password, or port is different, update these values. The app creates the `enquiry_tracker` database and required tables when it starts; running `database\setup.sql` manually is optional.

5. Set the admin login in the same file:

   ```properties
   admin.username=admin
   admin.password=choose-a-private-password
   ```

   Replace the example password with a private password of at least 12 characters. Do not commit or share `config.properties`; it contains local credentials and is excluded from Git.

## Build and run

From the project folder in PowerShell, run:

```powershell
.\run.bat
```

The script compiles the Java source into `out\` and starts the web server. Keep that PowerShell window open while using the app. Stop the server with **Ctrl+C**.

Open these pages in your browser:

- Customer registration: <http://localhost:8080/register>
- Customer sign-in: <http://localhost:8080/login>
- Submit an enquiry: <http://localhost:8080/enquiry> (requires customer sign-in)
- Admin dashboard: <http://localhost:8080/admin>

The admin dashboard login is the username and password from `config.properties`. Customers must register or sign in before submitting an enquiry. The form validates the customer's name, phone number, selected product, and enquiry details. Admins can search by name or phone and update an enquiry's status to **New**, **Contacted**, or **Closed**.

## Troubleshooting

- **“Missing config.properties”**: Create it by copying `config.properties.example` as shown above.
- **Connection refused / cannot connect to localhost**: Start MySQL in XAMPP, then check `db.url`, `db.username`, and `db.password`.
- **Port 8080 is already in use**: Stop the other app using that port, or change `server.port` in `config.properties` and use the new port in the browser URL.
- **Admin password changes do not work**: The admin account is created the first time for a username. Updating `admin.password` later does not replace the password already stored for that account.
- **Java or compiler not found**: Install a JDK (not only a JRE), then open a new PowerShell window and check `java -version` and `javac -version`.

## Notes

- The server listens on `127.0.0.1`, so this setup is for local use and is not publicly deployed.
- Admin and customer sessions are held in memory and end when the server stops.
- The project uses MariaDB, as bundled with XAMPP, and the MariaDB JDBC driver.
