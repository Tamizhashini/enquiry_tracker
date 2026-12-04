package enquirytracker;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;

public class Main {
    private static final int PAGE_SIZE = 10;
    private static final int MAX_BODY_BYTES = 16_384;
    private static final long SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000L;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final Database database;
    private final Map<String, Long> sessions = new ConcurrentHashMap<>();
    private final Map<String, Long> customerSessions = new ConcurrentHashMap<>();

    private Main(Database database) {
        this.database = database;
    }

    public static void main(String[] args) throws Exception {
        Properties config = new Properties();
        Path configPath = Path.of("config.properties");
        if (!Files.exists(configPath)) {
            System.err.println("Missing config.properties. Copy config.properties.example and set your local values.");
            return;
        }
        try (var input = Files.newInputStream(configPath)) {
            config.load(input);
        }

        String adminUsername = required(config, "admin.username");
        String configuredAdminPassword = required(config, "admin.password");
        if (configuredAdminPassword.equals("choose-a-private-password")) {
            throw new IllegalArgumentException("Change admin.password in config.properties before starting.");
        }
        char[] adminPassword = configuredAdminPassword.toCharArray();
        if (adminPassword.length < 12) {
            throw new IllegalArgumentException("admin.password must be at least 12 characters.");
        }

        Database database = new Database(required(config, "db.url"),
                required(config, "db.username"), config.getProperty("db.password", ""));
        database.initialize();
        try {
            database.createAdminIfMissing(adminUsername, PasswordUtil.hash(adminPassword));
        } finally {
            java.util.Arrays.fill(adminPassword, '\0');
        }

        int port = Integer.parseInt(config.getProperty("server.port", "8080"));
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        Main app = new Main(database);
        server.createContext("/api/", app.new ApiHandler());
        server.createContext("/", new StaticHandler(Path.of("public").toAbsolutePath().normalize()));
        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();
        System.out.println("Enquiry Tracker running at http://localhost:" + port);
    }

    private static String required(Properties config, String key) {
        String value = config.getProperty(key);
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Missing setting: " + key);
        }
        return value.trim();
    }

    private class ApiHandler implements HttpHandler {
        @Override
        public void handle(HttpExchange exchange) throws IOException {
            try {
                route(exchange);
            } catch (IllegalArgumentException e) {
                sendJson(exchange, 400, "{\"error\":" + Json.quote(e.getMessage()) + "}");
            } catch (Exception e) {
                e.printStackTrace(System.err);
                sendJson(exchange, 500, "{\"error\":\"A server error occurred. Check the application log.\"}");
            }
        }

        private void route(HttpExchange exchange) throws Exception {
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();

            if (path.equals("/api/products") && method.equals("GET")) {
                java.util.List<String> products = database.getMobileProducts();
                StringBuilder json = new StringBuilder("[");
                for (int i = 0; i < products.size(); i++) {
                    if (i > 0) json.append(',');
                    json.append(Json.quote(products.get(i)));
                }
                json.append(']');
                sendJson(exchange, 200, json.toString());
                return;
            }
            if (path.equals("/api/customer/register") && method.equals("POST")) {
                registerCustomer(exchange);
                return;
            }
            if (path.equals("/api/customer/login") && method.equals("POST")) {
                customerLogin(exchange);
                return;
            }
            if (path.equals("/api/customer/logout") && method.equals("POST")) {
                String token = cookieToken(exchange, "customer_session");
                if (token != null) customerSessions.remove(token);
                exchange.getResponseHeaders().add("Set-Cookie", "customer_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
                sendJson(exchange, 200, "{\"message\":\"Signed out.\"}");
                return;
            }
            if (path.equals("/api/customer/session") && method.equals("GET")) {
                sendJson(exchange, 200, "{\"authenticated\":" + currentCustomerSession(exchange) + "}");
                return;
            }
            if (path.equals("/api/enquiries") && method.equals("POST")) {
                if (!currentCustomerSession(exchange)) {
                    sendJson(exchange, 401, "{\"error\":\"Please register or sign in before sending an enquiry.\"}");
                    return;
                }
                Map<String, String> form = readForm(exchange);
                validateEnquiry(form, false);
                database.createEnquiry(form.get("name").trim(), form.get("phone").trim(),
                        form.get("product").trim(), form.get("message").trim());
                sendJson(exchange, 201, "{\"message\":\"Your enquiry was sent.\"}");
                return;
            }
            if (path.equals("/api/login") && method.equals("POST")) {
                login(exchange);
                return;
            }
            if (path.equals("/api/logout") && method.equals("POST")) {
                String token = sessionToken(exchange);
                if (token != null) sessions.remove(token);
                exchange.getResponseHeaders().add("Set-Cookie", "tracker_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
                sendJson(exchange, 200, "{\"message\":\"Signed out.\"}");
                return;
            }
            if (path.equals("/api/admin/session") && method.equals("GET")) {
                boolean authenticated = currentSession(exchange);
                sendJson(exchange, 200, "{\"authenticated\":" + authenticated + "}");
                return;
            }
            if (path.equals("/api/admin/enquiries") && method.equals("GET")) {
                if (!requireAdmin(exchange)) return;
                listEnquiries(exchange);
                return;
            }
            if (path.startsWith("/api/admin/enquiries/")) {
                if (!requireAdmin(exchange)) return;
                changeEnquiry(exchange, path, method);
                return;
            }
            sendJson(exchange, 404, "{\"error\":\"Not found.\"}");
        }

        private void registerCustomer(HttpExchange exchange) throws Exception {
            Map<String, String> form = readForm(exchange);
            String name = form.getOrDefault("name", "");
            String phone = form.getOrDefault("phone", "");
            char[] password = form.getOrDefault("password", "").toCharArray();
            try {
                if (name.length() < 2 || name.length() > 100
                        || !name.matches("[A-Za-z ]*[A-Za-z][A-Za-z ]*")) {
                    throw new IllegalArgumentException("Use English letters and spaces only.");
                }
                if (!phone.matches("[6-9][0-9]{9}")) {
                    throw new IllegalArgumentException("Use 10 digits only, starting with 6-9. No letters, spaces, or special characters.");
                }
                if (password.length < 8) {
                    throw new IllegalArgumentException("Password must be at least 8 characters.");
                }
                if (!hasRequiredPasswordCharacters(password)) {
                    throw new IllegalArgumentException(
                            "Password must be 8+ characters with uppercase, lowercase, a digit, one of @ # $ % & *, and no spaces.");
                }
                if (database.customerExists(phone)) {
                    throw new IllegalArgumentException(
                            "This mobile number is already registered. Please sign in instead.");
                }
                database.registerCustomer(name, phone, PasswordUtil.hash(password));
                sendJson(exchange, 201, "{\"message\":\"Account created. Please sign in to continue.\"}");
            } finally {
                java.util.Arrays.fill(password, '\0');
            }
        }

        private boolean hasRequiredPasswordCharacters(char[] password) {
            boolean hasUppercase = false;
            boolean hasLowercase = false;
            boolean hasDigit = false;
            boolean hasAllowedSpecialCharacter = false;
            for (char character : password) {
                if (Character.isWhitespace(character) || Character.isSpaceChar(character)) return false;
                if (character >= 'A' && character <= 'Z') hasUppercase = true;
                if (character >= 'a' && character <= 'z') hasLowercase = true;
                if (character >= '0' && character <= '9') hasDigit = true;
                if ("@#$%&*".indexOf(character) >= 0) hasAllowedSpecialCharacter = true;
            }
            return hasUppercase && hasLowercase && hasDigit && hasAllowedSpecialCharacter;
        }

        private void customerLogin(HttpExchange exchange) throws Exception {
            Map<String, String> form = readForm(exchange);
            String phone = form.getOrDefault("phone", "");
            char[] password = form.getOrDefault("password", "").toCharArray();
            try {
                if (!phone.matches("[6-9][0-9]{9}")) {
                    throw new IllegalArgumentException("Use 10 digits only, starting with 6-9. No letters, spaces, or special characters.");
                }
                String name = database.authenticateCustomer(phone, password);
                if (name == null) {
                    sendJson(exchange, 401, "{\"error\":\"Mobile number or password is incorrect.\"}");
                    return;
                }
                createCustomerSession(exchange);
                sendJson(exchange, 200, "{\"message\":\"Signed in.\",\"name\":" + Json.quote(name) + "}");
            } finally {
                java.util.Arrays.fill(password, '\0');
            }
        }

        private void createCustomerSession(HttpExchange exchange) {
            byte[] tokenBytes = new byte[32];
            RANDOM.nextBytes(tokenBytes);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
            customerSessions.put(token, System.currentTimeMillis() + SESSION_LIFETIME_MS);
            exchange.getResponseHeaders().add("Set-Cookie", "customer_session=" + token
                    + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800");
        }

        private boolean currentCustomerSession(HttpExchange exchange) {
            String token = cookieToken(exchange, "customer_session");
            if (token == null) return false;
            Long expiresAt = customerSessions.get(token);
            if (expiresAt == null) return false;
            if (expiresAt < System.currentTimeMillis()) {
                customerSessions.remove(token);
                return false;
            }
            return true;
        }

        private String cookieToken(HttpExchange exchange, String cookieName) {
            String cookie = exchange.getRequestHeaders().getFirst("Cookie");
            if (cookie == null) return null;
            String prefix = cookieName + "=";
            for (String part : cookie.split(";")) {
                String trimmed = part.trim();
                if (trimmed.startsWith(prefix)) return trimmed.substring(prefix.length());
            }
            return null;
        }

        private void login(HttpExchange exchange) throws Exception {
            Map<String, String> form = readForm(exchange);
            String username = form.getOrDefault("username", "").trim();
            char[] password = form.getOrDefault("password", "").toCharArray();
            boolean authenticated;
            try {
                authenticated = database.authenticate(username, password);
            } finally {
                java.util.Arrays.fill(password, '\0');
            }
            if (!authenticated) {
                sendJson(exchange, 401, "{\"error\":\"Username or password is incorrect.\"}");
                return;
            }
            byte[] tokenBytes = new byte[32];
            RANDOM.nextBytes(tokenBytes);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
            sessions.put(token, System.currentTimeMillis() + SESSION_LIFETIME_MS);
            exchange.getResponseHeaders().add("Set-Cookie", "tracker_session=" + token
                    + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800");
            sendJson(exchange, 200, "{\"message\":\"Signed in.\"}");
        }

        private void listEnquiries(HttpExchange exchange) throws Exception {
            Map<String, String> query = parseParameters(exchange.getRequestURI().getRawQuery());
            String search = query.getOrDefault("q", "").trim();
            String status = query.getOrDefault("status", "").trim();
            if (!status.isEmpty()) validateStatus(status);
            int page = parsePositiveInt(query.getOrDefault("page", "1"), "page");
            int total = database.countEnquiries(search, status);
            var enquiries = database.findEnquiries(search, status, PAGE_SIZE, (page - 1) * PAGE_SIZE);
            Map<String, Integer> stats = database.countEnquiryStatuses();
            sendJson(exchange, 200, "{\"items\":" + Json.enquiries(enquiries)
                    + ",\"page\":" + page + ",\"pageSize\":" + PAGE_SIZE
                    + ",\"total\":" + total
                    + ",\"stats\":{"
                    + "\"all\":" + stats.get("all")
                    + ",\"new\":" + stats.get("new")
                    + ",\"contacted\":" + stats.get("contacted")
                    + ",\"closed\":" + stats.get("closed")
                    + "}}"
                    );
        }

        private void changeEnquiry(HttpExchange exchange, String path, String method) throws Exception {
            String suffix = path.substring("/api/admin/enquiries/".length());
            boolean statusOnly = suffix.endsWith("/status");
            if (statusOnly) suffix = suffix.substring(0, suffix.length() - "/status".length());
            int id = parsePositiveInt(suffix, "enquiry id");

            if (method.equals("DELETE") && !statusOnly) {
                if (!database.deleteEnquiry(id)) {
                    sendJson(exchange, 404, "{\"error\":\"Enquiry not found.\"}");
                } else {
                    sendJson(exchange, 200, "{\"message\":\"Enquiry deleted.\"}");
                }
                return;
            }
            if (method.equals("PUT")) {
                Map<String, String> form = readForm(exchange);
                if (statusOnly) {
                    String status = form.getOrDefault("status", "");
                    validateStatus(status);
                    if (!database.updateStatus(id, status)) {
                        sendJson(exchange, 404, "{\"error\":\"Enquiry not found.\"}");
                    } else {
                        sendJson(exchange, 200, "{\"message\":\"Status updated.\"}");
                    }
                    return;
                }
                validateEnquiry(form, true);
                if (!database.updateEnquiry(id, form.get("name").trim(), form.get("phone").trim(),
                        form.get("product").trim(), form.get("message").trim(), form.get("status"))) {
                    sendJson(exchange, 404, "{\"error\":\"Enquiry not found.\"}");
                } else {
                    sendJson(exchange, 200, "{\"message\":\"Enquiry updated.\"}");
                }
                return;
            }
            sendJson(exchange, 405, "{\"error\":\"Method not allowed.\"}");
        }

        private boolean requireAdmin(HttpExchange exchange) throws IOException {
            if (currentSession(exchange)) return true;
            sendJson(exchange, 401, "{\"error\":\"Please sign in as an admin.\"}");
            return false;
        }

        private boolean currentSession(HttpExchange exchange) {
            String token = sessionToken(exchange);
            if (token == null) return false;
            Long expiresAt = sessions.get(token);
            if (expiresAt == null) return false;
            if (expiresAt < System.currentTimeMillis()) {
                sessions.remove(token);
                return false;
            }
            return true;
        }

        private String sessionToken(HttpExchange exchange) {
            String cookie = exchange.getRequestHeaders().getFirst("Cookie");
            if (cookie == null) return null;
            for (String part : cookie.split(";")) {
                String trimmed = part.trim();
                if (trimmed.startsWith("tracker_session=")) {
                    return trimmed.substring("tracker_session=".length());
                }
            }
            return null;
        }
    }

    private void validateEnquiry(Map<String, String> form, boolean includeStatus) throws java.sql.SQLException {
        String name = form.getOrDefault("name", "");
        String phone = form.getOrDefault("phone", "");
        String product = form.getOrDefault("product", "").trim();
        String message = form.getOrDefault("message", "").trim();
        if (name.length() < 2 || name.length() > 100 || !name.matches("[A-Za-z ]*[A-Za-z][A-Za-z ]*")) {
            throw new IllegalArgumentException("Use English letters and spaces only.");
        }
        if (!phone.matches("[6-9][0-9]{9}")) {
            throw new IllegalArgumentException("Use 10 digits only, starting with 6-9. No letters, spaces, or special characters.");
        }
        if (!database.mobileProductExists(product)) throw new IllegalArgumentException("Choose a product from the list.");
        if (message.isEmpty() || message.length() > 1000) throw new IllegalArgumentException("Message must be 1 to 1000 characters.");
        if (includeStatus) validateStatus(form.getOrDefault("status", ""));
    }

    private static void validateStatus(String status) {
        if (!status.equals("New") && !status.equals("Contacted") && !status.equals("Closed")) {
            throw new IllegalArgumentException("Choose New, Contacted, or Closed for status.");
        }
    }

    private static int parsePositiveInt(String value, String label) {
        try {
            int parsed = Integer.parseInt(value);
            if (parsed < 1 || parsed > 1_000_000) throw new NumberFormatException();
            return parsed;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid " + label + ".");
        }
    }

    private static Map<String, String> readForm(HttpExchange exchange) throws IOException {
        byte[] body = exchange.getRequestBody().readNBytes(MAX_BODY_BYTES + 1);
        if (body.length > MAX_BODY_BYTES) throw new IllegalArgumentException("Request is too large.");
        return parseParameters(new String(body, StandardCharsets.UTF_8));
    }

    private static Map<String, String> parseParameters(String encoded) {
        Map<String, String> values = new HashMap<>();
        if (encoded == null || encoded.isEmpty()) return values;
        for (String pair : encoded.split("&")) {
            String[] parts = pair.split("=", 2);
            String key = URLDecoder.decode(parts[0], StandardCharsets.UTF_8);
            String value = parts.length > 1 ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8) : "";
            values.put(key, value);
        }
        return values;
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        send(exchange, status, "application/json; charset=utf-8", json);
    }

    private static void send(HttpExchange exchange, int status, String contentType, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (var output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    private static class StaticHandler implements HttpHandler {
        private final Path publicDirectory;

        private StaticHandler(Path publicDirectory) {
            this.publicDirectory = publicDirectory;
        }

        @Override
        public void handle(HttpExchange exchange) throws IOException {
            String requestPath = exchange.getRequestURI().getPath();
            if (requestPath.equals("/") || requestPath.equals("/register")
                    || requestPath.equals("/login") || requestPath.equals("/enquiry")) {
                requestPath = "/index.html";
            } else if (requestPath.equals("/admin")) {
                requestPath = "/admin.html";
            }
            Path file = publicDirectory.resolve(requestPath.substring(1)).normalize();
            if (!file.startsWith(publicDirectory) || !Files.isRegularFile(file)) {
                send(exchange, 404, "text/plain; charset=utf-8", "Not found");
                return;
            }
            String contentType = Files.probeContentType(file);
            if (contentType == null) contentType = "application/octet-stream";
            if (contentType.startsWith("text/") || contentType.equals("application/javascript")) {
                contentType += "; charset=utf-8";
            }
            byte[] bytes = Files.readAllBytes(file);
            exchange.getResponseHeaders().set("Content-Type", contentType);
            exchange.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
            exchange.getResponseHeaders().set("Cache-Control", "no-store");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var output = exchange.getResponseBody()) {
                output.write(bytes);
            }
        }
    }
}