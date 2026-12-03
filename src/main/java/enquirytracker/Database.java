package enquirytracker;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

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

    public void initialize() throws SQLException {
        String enquiries = "CREATE TABLE IF NOT EXISTS enquiries ("
                + "id INT PRIMARY KEY AUTO_INCREMENT,"
                + "name VARCHAR(100) NOT NULL,"
                + "phone VARCHAR(30) NOT NULL,"
                + "product VARCHAR(100) NOT NULL,"
                + "message VARCHAR(1000) NOT NULL,"
                + "status VARCHAR(20) NOT NULL DEFAULT 'New',"
                + "created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,"
                + "updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        String admins = "CREATE TABLE IF NOT EXISTS admins ("
                + "username VARCHAR(80) PRIMARY KEY,"
                + "password_hash VARCHAR(300) NOT NULL"
                + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
        try (Connection connection = connect(); Statement statement = connection.createStatement()) {
            statement.execute(enquiries);
            statement.execute(admins);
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

    public void createEnquiry(String name, String phone, String product, String message) throws SQLException {
        String sql = "INSERT INTO enquiries (name, phone, product, message) VALUES (?, ?, ?, ?)";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, name);
            statement.setString(2, phone);
            statement.setString(3, product);
            statement.setString(4, message);
            statement.executeUpdate();
        }
    }

    public List<Enquiry> findEnquiries(String search, int limit, int offset) throws SQLException {
        String sql = "SELECT id, name, phone, product, message, status, created_at FROM enquiries "
                + "WHERE name LIKE ? OR phone LIKE ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?";
        List<Enquiry> enquiries = new ArrayList<>();
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            String pattern = "%" + search + "%";
            statement.setString(1, pattern);
            statement.setString(2, pattern);
            statement.setInt(3, limit);
            statement.setInt(4, offset);
            try (ResultSet result = statement.executeQuery()) {
                while (result.next()) {
                    enquiries.add(readEnquiry(result));
                }
            }
        }
        return enquiries;
    }

    public int countEnquiries(String search) throws SQLException {
        String sql = "SELECT COUNT(*) FROM enquiries WHERE name LIKE ? OR phone LIKE ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            String pattern = "%" + search + "%";
            statement.setString(1, pattern);
            statement.setString(2, pattern);
            try (ResultSet result = statement.executeQuery()) {
                result.next();
                return result.getInt(1);
            }
        }
    }

    public Enquiry findEnquiry(int id) throws SQLException {
        String sql = "SELECT id, name, phone, product, message, status, created_at FROM enquiries WHERE id = ?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setInt(1, id);
            try (ResultSet result = statement.executeQuery()) {
                return result.next() ? readEnquiry(result) : null;
            }
        }
    }

    public boolean updateEnquiry(int id, String name, String phone, String product,
                                 String message, String status) throws SQLException {
        String sql = "UPDATE enquiries SET name=?, phone=?, product=?, message=?, status=? WHERE id=?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, name);
            statement.setString(2, phone);
            statement.setString(3, product);
            statement.setString(4, message);
            statement.setString(5, status);
            statement.setInt(6, id);
            return statement.executeUpdate() > 0;
        }
    }

    public boolean updateStatus(int id, String status) throws SQLException {
        String sql = "UPDATE enquiries SET status=? WHERE id=?";
        try (Connection connection = connect(); PreparedStatement statement = connection.prepareStatement(sql)) {
            statement.setString(1, status);
            statement.setInt(2, id);
            return statement.executeUpdate() > 0;
        }
    }

    public boolean deleteEnquiry(int id) throws SQLException {
        try (Connection connection = connect(); PreparedStatement statement =
                connection.prepareStatement("DELETE FROM enquiries WHERE id = ?")) {
            statement.setInt(1, id);
            return statement.executeUpdate() > 0;
        }
    }

    private Enquiry readEnquiry(ResultSet result) throws SQLException {
        return new Enquiry(result.getInt("id"), result.getString("name"), result.getString("phone"),
                result.getString("product"), result.getString("message"), result.getString("status"),
                result.getTimestamp("created_at").toLocalDateTime().toString());
    }
}