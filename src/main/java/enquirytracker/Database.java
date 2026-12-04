package enquirytracker;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Database {
    private final String url;
    private final String username;
    private final String password;

    public Database(String url, String username, String password) {
        this.url = url;
        this.username = username;
        this.password = password;
    }

    private Connection connect() throws SQLException {
        return DriverManager.getConnection(url, username, password);
    }

    private void createDatabaseIfMissing() throws SQLException {
        int schemeEnd = url.indexOf("://");
        int databaseSeparator = schemeEnd < 0 ? -1 : url.indexOf('/', schemeEnd + 3);
        if (databaseSeparator < 0) {
            throw new SQLException("db.url must include a database name");
        }

        int querySeparator = url.indexOf('?', databaseSeparator);
        String databaseName = url.substring(databaseSeparator + 1,
                querySeparator < 0 ? url.length() : querySeparator);
        if (!databaseName.matches("[A-Za-z0-9_]+")) {
            throw new SQLException("Invalid database name in db.url");
        }

        String serverUrl = url.substring(0, databaseSeparator + 1);
        if (querySeparator >= 0) {
            serverUrl += url.substring(querySeparator);
        }

        try (Connection connection = DriverManager.getConnection(serverUrl, username, password);
             Statement statement = connection.createStatement()) {
            statement.execute("CREATE DATABASE IF NOT EXISTS `" + databaseName
                    + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        }
    }

    public void initialize() throws SQLException {
        createDatabaseIfMissing();

        String mobileProducts = "CREATE TABLE IF NOT EXISTS mobile_products ("
                + "id INT PRIMARY KEY AUTO_INCREMENT,"
                + "name VARCHAR(100) NOT NULL UNIQUE,"
                + "active BOOLEAN NOT NULL DEFAULT TRUE"
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        String enquiries = "CREATE TABLE IF NOT EXISTS enquiries ("
                + "id INT PRIMARY KEY AUTO_INCREMENT,"
                + "name VARCHAR(100) NOT NULL,"
                + "phone VARCHAR(10) NOT NULL,"
                + "product_id INT NULL,"
                + "message VARCHAR(1000) NOT NULL,"
                + "status VARCHAR(20) NOT NULL DEFAULT 'New',"
                + "created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                + "updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        String admins = "CREATE TABLE IF NOT EXISTS admins ("
                + "username VARCHAR(80) PRIMARY KEY,"
                + "password_hash VARCHAR(300) NOT NULL"
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        String customers = "CREATE TABLE IF NOT EXISTS customers ("
                + "id INT PRIMARY KEY AUTO_INCREMENT,"
                + "name VARCHAR(100) NOT NULL,"
                + "phone VARCHAR(10) NOT NULL UNIQUE,"
                + "password_hash VARCHAR(300) NOT NULL,"
                + "created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP"
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        try (Connection connection = connect(); Statement statement = connection.createStatement()) {
            statement.execute(mobileProducts);
            seedMobileProducts(statement);
            statement.execute(enquiries);
            statement.execute(admins);
            statement.execute(customers);
            migrateEnquiryProducts(connection, statement);
        }
    }

    private void migrateEnquiryProducts(Connection connection, Statement statement) throws SQLException {
        if (!columnExists(connection, "enquiries", "product_id")) {
            statement.execute("ALTER TABLE enquiries ADD COLUMN product_id INT NULL AFTER phone");
        }

        if (columnExists(connection, "enquiries", "product")) {
            statement.executeUpdate("INSERT IGNORE INTO mobile_products (name, active) "
                    + "SELECT DISTINCT TRIM(product), FALSE FROM enquiries "
                    + "WHERE product IS NOT NULL AND TRIM(product) <> ''");
            statement.executeUpdate("UPDATE enquiries e JOIN mobile_products p "
                    + "ON p.name = TRIM(e.product) SET e.product_id = p.id "
                    + "WHERE e.product_id IS NULL AND e.product IS NOT NULL AND TRIM(e.product) <> ''");
        }

        statement.executeUpdate("UPDATE enquiries SET product_id = "
                + "(SELECT id FROM mobile_products WHERE name = 'Other mobile phone' LIMIT 1) "
                + "WHERE product_id IS NULL");
        statement.execute("ALTER TABLE enquiries MODIFY product_id INT NOT NULL");

        if (!foreignKeyExists(connection, "enquiries", "fk_enquiries_product")) {
            statement.execute("ALTER TABLE enquiries ADD CONSTRAINT fk_enquiries_product "
                    + "FOREIGN KEY (product_id) REFERENCES mobile_products(id)");
        }

        if (columnExists(connection, "enquiries", "product")) {
            statement.execute("ALTER TABLE enquiries DROP COLUMN product");
        }
    }

    private boolean columnExists(Connection connection, String table, String column) throws SQLException {
        String sql = "SELECT 1 FROM information_schema.columns "
                + "WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?";
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, table);
            statement.setString(2, column);
            try (ResultSet result = statement.executeQuery()) {
                return result.next();
            }
        }
    }

    private boolean foreignKeyExists(Connection connection, String table, String constraint) throws SQLException {
        String sql = "SELECT 1 FROM information_schema.table_constraints "
                + "WHERE constraint_schema = DATABASE() AND table_name = ? "
                + "AND constraint_name = ? AND constraint_type = 'FOREIGN KEY'";
        try (PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, table);
            statement.setString(2, constraint);
            try (ResultSet result = statement.executeQuery()) {
                return result.next();
            }
        }
    }

    private void seedMobileProducts(Statement statement) throws SQLException {
        String[] products = {
            "Apple iPhone 16",
            "Apple iPhone 15",
            "Apple iPhone 14",
            "Samsung Galaxy S24",
            "Samsung Galaxy S23",
            "Samsung Galaxy A55",
            "Samsung Galaxy A35",
            "Google Pixel 9",
            "Google Pixel 8",
            "OnePlus 12",
            "OnePlus Nord CE 3",
            "Xiaomi 14",
            "Xiaomi Redmi Note 13",
            "Vivo V30",
            "Vivo Y27",
            "Oppo Reno 11",
            "Oppo A78",
            "Realme 12 Pro",
            "Motorola Edge 50",
            "Nothing Phone 2",
            "Other mobile phone"
        };
        for (String product : products) {
            statement.executeUpdate("INSERT IGNORE INTO mobile_products (name) VALUES ('"
                    + product.replace("'", "''") + "')");
        }
    }

    public List<MobileProduct> getMobileProducts() throws SQLException {
        List<MobileProduct> products = new ArrayList<>();
        String sql = "SELECT id, name FROM mobile_products WHERE active = TRUE ORDER BY name";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql);
             ResultSet result = statement.executeQuery()) {
            while (result.next()) {
                products.add(new MobileProduct(result.getInt("id"), result.getString("name")));
            }
        }
        return products;
    }

    public boolean mobileProductExists(int id) throws SQLException {
        String sql = "SELECT 1 FROM mobile_products WHERE active = TRUE AND id = ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            try (ResultSet result = statement.executeQuery()) {
                return result.next();
            }
        }
    }

    public void createAdminIfMissing(String username, String passwordHash) throws SQLException {
        String sql = "INSERT IGNORE INTO admins (username, password_hash) VALUES (?, ?)";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, username);
            statement.setString(2, passwordHash);
            statement.executeUpdate();
        }
    }

    public boolean authenticate(String username, char[] password) throws Exception {
        String sql = "SELECT password_hash FROM admins WHERE username = ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, username);
            try (ResultSet result = statement.executeQuery()) {
                return result.next() && PasswordUtil.verify(password, result.getString("password_hash"));
            }
        }
    }

    public boolean customerExists(String phone) throws SQLException {
        String sql = "SELECT 1 FROM customers WHERE phone = ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, phone);
            try (ResultSet result = statement.executeQuery()) {
                return result.next();
            }
        }
    }

    public void registerCustomer(String name, String phone, String passwordHash) throws SQLException {
        String sql = "INSERT INTO customers (name, phone, password_hash) VALUES (?, ?, ?)";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, name);
            statement.setString(2, phone);
            statement.setString(3, passwordHash);
            statement.executeUpdate();
        }
    }

    public String authenticateCustomer(String phone, char[] password) throws Exception {
        String sql = "SELECT name, password_hash FROM customers WHERE phone = ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, phone);
            try (ResultSet result = statement.executeQuery()) {
                if (result.next() && PasswordUtil.verify(password, result.getString("password_hash"))) {
                    return result.getString("name");
                }
                return null;
            }
        }
    }

    public void createEnquiry(String name, String phone, int productId, String message) throws SQLException {
        String sql = "INSERT INTO enquiries (name, phone, product_id, message) VALUES (?, ?, ?, ?)";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, name);
            statement.setString(2, phone);
            statement.setInt(3, productId);
            statement.setString(4, message);
            statement.executeUpdate();
        }
    }

    public List<Enquiry> findEnquiries(String search, String status, int limit, int offset) throws SQLException {
        boolean hasStatus = !status.isBlank();
        String sql = "SELECT e.id, e.name, e.phone, p.name AS product, e.message, e.status, e.created_at "
                + "FROM enquiries e JOIN mobile_products p ON p.id = e.product_id "
                + "WHERE (e.name LIKE ? OR e.phone LIKE ?)";
        if (hasStatus) sql += " AND e.status = ?";
        sql += " ORDER BY e.created_at DESC, e.id DESC LIMIT ? OFFSET ?";
        List<Enquiry> enquiries = new ArrayList<>();
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            String pattern = "%" + search + "%";
            statement.setString(1, pattern);
            statement.setString(2, pattern);
            int nextParameter = 3;
            if (hasStatus) {
                statement.setString(nextParameter++, status);
            }
            statement.setInt(nextParameter++, limit);
            statement.setInt(nextParameter, offset);
            try (ResultSet result = statement.executeQuery()) {
                while (result.next()) {
                    enquiries.add(readEnquiry(result));
                }
            }
        }
        return enquiries;
    }

    public int countEnquiries(String search, String status) throws SQLException {
        boolean hasStatus = !status.isBlank();
        String sql = "SELECT COUNT(*) FROM enquiries WHERE (name LIKE ? OR phone LIKE ?)";
        if (hasStatus) sql += " AND status = ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            String pattern = "%" + search + "%";
            statement.setString(1, pattern);
            statement.setString(2, pattern);
            if (hasStatus) statement.setString(3, status);
            try (ResultSet result = statement.executeQuery()) {
                result.next();
                return result.getInt(1);
            }
        }
    }

    public Map<String, Integer> countEnquiryStatuses() throws SQLException {
        Map<String, Integer> totals = new HashMap<>();
        totals.put("all", 0);
        totals.put("new", 0);
        totals.put("contacted", 0);
        totals.put("closed", 0);
        String sql = "SELECT status, COUNT(*) AS total FROM enquiries GROUP BY status";
        try (Connection connection = connect(); Statement statement = connection.createStatement();
             ResultSet result = statement.executeQuery(sql)) {
            while (result.next()) {
                String status = result.getString("status").toLowerCase();
                int count = result.getInt("total");
                totals.put(status, count);
                totals.put("all", totals.get("all") + count);
            }
        }
        return totals;
    }

    public boolean updateStatus(int id, String status) throws SQLException {
        String sql = "UPDATE enquiries SET status=? WHERE id=?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, status);
            statement.setInt(2, id);
            return statement.executeUpdate() > 0;
        }
    }

    private Enquiry readEnquiry(ResultSet result) throws SQLException {
        return new Enquiry(result.getInt("id"), result.getString("name"), result.getString("phone"),
                result.getString("product"), result.getString("message"), result.getString("status"),
                result.getTimestamp("created_at").toLocalDateTime().toString());
    }
}