-- SALESNOVA MySQL 8.0+ Reference Relational Schema
-- (Note: AI Studio Cloud SQL uses PostgreSQL via Drizzle ORM in src/db/schema.ts;
--  this file provides full MySQL compatibility for standalone MySQL deployments.)

CREATE DATABASE IF NOT EXISTS salesnova CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE salesnova;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  uid VARCHAR(128) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255) NOT NULL DEFAULT '',
  password_hash VARCHAR(255),
  auth_provider VARCHAR(32) NOT NULL DEFAULT 'email',
  role VARCHAR(32) NOT NULL DEFAULT 'owner',
  job_title VARCHAR(128) NOT NULL DEFAULT 'Business Owner',
  phone VARCHAR(64) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE businesses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_user_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  business_type VARCHAR(128) NOT NULL DEFAULT 'E-Commerce Store',
  country VARCHAR(128) NOT NULL DEFAULT 'United States',
  currency VARCHAR(16) NOT NULL DEFAULT 'USD',
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  fiscal_year_start VARCHAR(32) NOT NULL DEFAULT 'January',
  target_margin_pct DECIMAL(6,2) NOT NULL DEFAULT 20.00,
  active_dataset_id INT NULL,
  preferences_json JSON,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_businesses_owner (owner_user_id)
) ENGINE=InnoDB;

CREATE TABLE datasets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  file_type VARCHAR(16) NOT NULL DEFAULT 'csv',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(32) NOT NULL DEFAULT 'uploaded',
  row_count INT NOT NULL DEFAULT 0,
  column_count INT NOT NULL DEFAULT 0,
  valid_row_count INT NOT NULL DEFAULT 0,
  invalid_row_count INT NOT NULL DEFAULT 0,
  missing_value_count INT NOT NULL DEFAULT 0,
  duplicate_count INT NOT NULL DEFAULT 0,
  column_mapping_json JSON,
  quality_report_json JSON,
  cleaning_log_json JSON,
  cleaned_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  INDEX idx_datasets_business (business_id, is_demo)
) ENGINE=InnoDB;

CREATE TABLE categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  dataset_id INT NOT NULL,
  name VARCHAR(128) NOT NULL,
  sub_category VARCHAR(128) NOT NULL DEFAULT 'General',
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  INDEX idx_categories_biz_ds (business_id, dataset_id)
) ENGINE=InnoDB;

CREATE TABLE regions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  dataset_id INT NOT NULL,
  region_name VARCHAR(128) NOT NULL,
  country VARCHAR(128) NOT NULL DEFAULT 'United States',
  state VARCHAR(128) NOT NULL DEFAULT 'Unknown',
  city VARCHAR(128) NOT NULL DEFAULT 'Unknown',
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  INDEX idx_regions_biz_ds (business_id, dataset_id)
) ENGINE=InnoDB;

CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  dataset_id INT NOT NULL,
  customer_code VARCHAR(128) NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  segment VARCHAR(64) NOT NULL DEFAULT 'Consumer',
  email VARCHAR(255) NOT NULL DEFAULT '',
  region_id INT NULL,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE SET NULL,
  INDEX idx_customers_biz_ds (business_id, dataset_id)
) ENGINE=InnoDB;

CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  dataset_id INT NOT NULL,
  sku VARCHAR(128) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  category_id INT NULL,
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  INDEX idx_products_biz_ds (business_id, dataset_id)
) ENGINE=InnoDB;

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  dataset_id INT NOT NULL,
  order_code VARCHAR(128) NOT NULL,
  order_date DATE NOT NULL,
  ship_date VARCHAR(32) NOT NULL DEFAULT '',
  ship_mode VARCHAR(64) NOT NULL DEFAULT 'Standard',
  customer_id INT NULL,
  region_id INT NULL,
  payment_method VARCHAR(64) NOT NULL DEFAULT 'Card',
  status VARCHAR(32) NOT NULL DEFAULT 'Completed',
  total_sales DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_profit DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_discount DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  total_quantity INT NOT NULL DEFAULT 0,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
  FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE SET NULL,
  INDEX idx_orders_biz_ds_date (business_id, dataset_id, order_date)
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  business_id INT NOT NULL,
  dataset_id INT NOT NULL,
  order_id INT NOT NULL,
  product_id INT NULL,
  category_id INT NULL,
  region_id INT NULL,
  customer_id INT NULL,
  order_date DATE NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  sales DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  profit DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  cost DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
  FOREIGN KEY (dataset_id) REFERENCES datasets(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
  INDEX idx_order_items_biz_ds_date (business_id, dataset_id, order_date)
) ENGINE=InnoDB;
