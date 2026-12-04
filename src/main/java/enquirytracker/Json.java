package enquirytracker;

import java.util.List;

public final class Json {
    private Json() { }

    public static String quote(String value) {
        StringBuilder json = new StringBuilder("\"");
        for (char character : value.toCharArray()) {
            switch (character) {
                case '"' -> json.append("\\\"");
                case '\\' -> json.append("\\\\");
                case '\b' -> json.append("\\b");
                case '\f' -> json.append("\\f");
                case '\n' -> json.append("\\n");
                case '\r' -> json.append("\\r");
                case '\t' -> json.append("\\t");
                default -> {
                    if (character < 0x20) {
                        json.append(String.format("\\u%04x", (int) character));
                    } else {
                        json.append(character);
                    }
                }
            }
        }
        return json.append('"').toString();
    }

    public static String enquiry(Enquiry enquiry) {
        return "{\"id\":" + enquiry.getId()
                + ",\"name\":" + quote(enquiry.getName())
                + ",\"phone\":" + quote(enquiry.getPhone())
                + ",\"product\":" + quote(enquiry.getProduct())
                + ",\"message\":" + quote(enquiry.getMessage())
                + ",\"status\":" + quote(enquiry.getStatus())
                + ",\"createdAt\":" + quote(enquiry.getCreatedAt()) + "}";
    }

    public static String enquiries(List<Enquiry> enquiries) {
        StringBuilder json = new StringBuilder("[");
        for (int index = 0; index < enquiries.size(); index++) {
            if (index > 0) json.append(',');
            json.append(enquiry(enquiries.get(index)));
        }
        return json.append(']').toString();
    }

    public static String products(List<MobileProduct> products) {
        StringBuilder json = new StringBuilder("[");
        for (int index = 0; index < products.size(); index++) {
            if (index > 0) json.append(',');
            MobileProduct product = products.get(index);
            json.append("{\"id\":").append(product.id())
                    .append(",\"name\":").append(quote(product.name())).append('}');
        }
        return json.append(']').toString();
    }
}