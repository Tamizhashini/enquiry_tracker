package enquirytracker;

public class Enquiry {
    private final int id;
    private final String name;
    private final String phone;
    private final String product;
    private final String message;
    private final String status;
    private final String createdAt;

    public Enquiry(int id, String name, String phone, String product, String message,
                   String status, String createdAt) {
        this.id = id;
        this.name = name;
        this.phone = phone;
        this.product = product;
        this.message = message;
        this.status = status;
        this.createdAt = createdAt;
    }

    public int getId() { return id; }
    public String getName() { return name; }
    public String getPhone() { return phone; }
    public String getProduct() { return product; }
    public String getMessage() { return message; }
    public String getStatus() { return status; }
    public String getCreatedAt() { return createdAt; }
}