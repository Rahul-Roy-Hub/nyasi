-- Wholesale buyers go through KYC
CREATE TABLE wholesale_kyc (
  id             BIGSERIAL PRIMARY KEY,
  customer_id    BIGINT REFERENCES customers (id),
  aadhaar_number VARCHAR(12),
  pan            VARCHAR(10),
  bank_account_number VARCHAR(20),
  ifsc           VARCHAR(11),
  selfie_url     TEXT
);

ALTER TABLE customers
  ADD COLUMN whatsapp_number VARCHAR(15),
  ADD COLUMN gender TEXT;
ALTER TABLE customers DROP COLUMN gender;
ALTER TABLE addresses RENAME COLUMN line1 TO address_line_1;

CREATE TABLE web_events (
  id         BIGSERIAL PRIMARY KEY,
  visitor_id TEXT,
  ip_address INET,
  user_agent TEXT,
  search_query TEXT,
  created_at TIMESTAMPTZ
);
