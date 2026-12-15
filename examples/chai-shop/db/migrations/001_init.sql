-- Customers and their orders
CREATE TABLE customers (
  id            BIGSERIAL PRIMARY KEY,
  full_name     TEXT NOT NULL,
  email         VARCHAR(255) UNIQUE NOT NULL,
  mobile        VARCHAR(15),
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN DEFAULT false,
  birth_date    DATE, /* birthday coupon */
  last_login_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE addresses (
  id          BIGSERIAL PRIMARY KEY,
  customer_id BIGINT REFERENCES customers (id),
  line1       TEXT,
  address_line_2 TEXT,
  city        TEXT,
  pincode     CHAR(6)
);

CREATE TABLE orders (
  id          BIGSERIAL PRIMARY KEY,
  customer_id BIGINT NOT NULL REFERENCES customers (id),
  total       NUMERIC(10, 2) CHECK (total >= 0),
  status      TEXT,
  gift_message TEXT,
  placed_at   TIMESTAMPTZ
);

CREATE TABLE products (
  id    BIGSERIAL PRIMARY KEY,
  name  TEXT NOT NULL,
  price NUMERIC(10, 2)
);
