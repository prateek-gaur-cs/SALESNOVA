import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Users table (supports both Firebase Google Sign-In and Email/Password accounts)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull().default(''),
    passwordHash: text('password_hash'),
    authProvider: text('auth_provider').notNull().default('google'),
    role: text('role').notNull().default('owner'),
    jobTitle: text('job_title').notNull().default('Business Owner'),
    phone: text('phone').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_email').on(table.email)]
);

// 2. Businesses table (strict multi-tenant isolation per business)
export const businesses = pgTable(
  'businesses',
  {
    id: serial('id').primaryKey(),
    ownerUserId: integer('owner_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    businessType: text('business_type').notNull().default('E-Commerce Store'),
    country: text('country').notNull().default('United States'),
    currency: text('currency').notNull().default('USD'),
    timezone: text('timezone').notNull().default('UTC'),
    fiscalYearStart: text('fiscal_year_start').notNull().default('January'),
    targetMarginPct: doublePrecision('target_margin_pct').notNull().default(20),
    activeDatasetId: integer('active_dataset_id'),
    preferencesJson: text('preferences_json').notNull().default('{}'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_businesses_owner').on(table.ownerUserId)]
);

// 3. Datasets table (tracks raw uploads, mappings, cleaning reports, and demo vs real separation)
export const datasets = pgTable(
  'datasets',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    originalFilename: text('original_filename').notNull(),
    fileType: text('file_type').notNull().default('csv'),
    isDemo: boolean('is_demo').notNull().default(false),
    status: text('status').notNull().default('uploaded'), // uploaded | validated | cleaned | active
    rowCount: integer('row_count').notNull().default(0),
    columnCount: integer('column_count').notNull().default(0),
    validRowCount: integer('valid_row_count').notNull().default(0),
    invalidRowCount: integer('invalid_row_count').notNull().default(0),
    missingValueCount: integer('missing_value_count').notNull().default(0),
    duplicateCount: integer('duplicate_count').notNull().default(0),
    columnMappingJson: text('column_mapping_json').notNull().default('{}'),
    qualityReportJson: text('quality_report_json').notNull().default('{}'),
    cleaningLogJson: text('cleaning_log_json').notNull().default('[]'),
    rawRowsJson: text('raw_rows_json').notNull().default('[]'),
    cleanedRowsJson: text('cleaned_rows_json').notNull().default('[]'),
    cleanedAt: timestamp('cleaned_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_datasets_business').on(table.businessId),
    index('idx_datasets_is_demo').on(table.businessId, table.isDemo),
  ]
);

// 4. Categories table
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    subCategory: text('sub_category').notNull().default('General'),
  },
  (table) => [index('idx_categories_biz_ds').on(table.businessId, table.datasetId)]
);

// 5. Regions table
export const regions = pgTable(
  'regions',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    regionName: text('region_name').notNull(),
    country: text('country').notNull().default('United States'),
    state: text('state').notNull().default('Unknown'),
    city: text('city').notNull().default('Unknown'),
  },
  (table) => [index('idx_regions_biz_ds').on(table.businessId, table.datasetId)]
);

// 6. Customers table
export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    customerCode: text('customer_code').notNull(),
    customerName: text('customer_name').notNull(),
    segment: text('segment').notNull().default('Consumer'),
    email: text('email').notNull().default(''),
    regionId: integer('region_id').references(() => regions.id, { onDelete: 'set null' }),
  },
  (table) => [index('idx_customers_biz_ds').on(table.businessId, table.datasetId)]
);

// 7. Products table
export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    sku: text('sku').notNull(),
    productName: text('product_name').notNull(),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    unitPrice: doublePrecision('unit_price').notNull().default(0),
    unitCost: doublePrecision('unit_cost').notNull().default(0),
  },
  (table) => [index('idx_products_biz_ds').on(table.businessId, table.datasetId)]
);

// 8. Orders table
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    orderCode: text('order_code').notNull(),
    orderDate: text('order_date').notNull(), // YYYY-MM-DD
    shipDate: text('ship_date').notNull().default(''),
    shipMode: text('ship_mode').notNull().default('Standard'),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    regionId: integer('region_id').references(() => regions.id, { onDelete: 'set null' }),
    paymentMethod: text('payment_method').notNull().default('Card'),
    status: text('status').notNull().default('Completed'),
    totalSales: doublePrecision('total_sales').notNull().default(0),
    totalProfit: doublePrecision('total_profit').notNull().default(0),
    totalDiscount: doublePrecision('total_discount').notNull().default(0),
    totalQuantity: integer('total_quantity').notNull().default(0),
  },
  (table) => [
    index('idx_orders_biz_ds_date').on(table.businessId, table.datasetId, table.orderDate),
    index('idx_orders_code').on(table.businessId, table.datasetId, table.orderCode),
  ]
);

// 9. Order Items table (line-item fact table for accurate SQL & BI slicing)
export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    datasetId: integer('dataset_id')
      .references(() => datasets.id, { onDelete: 'cascade' })
      .notNull(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    categoryId: integer('category_id').references(() => categories.id, { onDelete: 'set null' }),
    regionId: integer('region_id').references(() => regions.id, { onDelete: 'set null' }),
    customerId: integer('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    orderDate: text('order_date').notNull(), // YYYY-MM-DD
    quantity: integer('quantity').notNull().default(1),
    unitPrice: doublePrecision('unit_price').notNull().default(0),
    sales: doublePrecision('sales').notNull().default(0),
    discount: doublePrecision('discount').notNull().default(0), // 0..1 fraction
    profit: doublePrecision('profit').notNull().default(0),
    cost: doublePrecision('cost').notNull().default(0),
  },
  (table) => [
    index('idx_order_items_biz_ds_date').on(table.businessId, table.datasetId, table.orderDate),
    index('idx_order_items_product').on(table.businessId, table.datasetId, table.productId),
    index('idx_order_items_category').on(table.businessId, table.datasetId, table.categoryId),
    index('idx_order_items_region').on(table.businessId, table.datasetId, table.regionId),
  ]
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  businesses: many(businesses),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, { fields: [businesses.ownerUserId], references: [users.id] }),
  datasets: many(datasets),
}));

export const datasetsRelations = relations(datasets, ({ one, many }) => ({
  business: one(businesses, { fields: [datasets.businessId], references: [businesses.id] }),
  orders: many(orders),
  orderItems: many(orderItems),
  products: many(products),
  customers: many(customers),
  categories: many(categories),
  regions: many(regions),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  dataset: one(datasets, { fields: [orders.datasetId], references: [datasets.id] }),
  customer: one(customers, { fields: [orders.customerId], references: [customers.id] }),
  region: one(regions, { fields: [orders.regionId], references: [regions.id] }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
  category: one(categories, { fields: [orderItems.categoryId], references: [categories.id] }),
  region: one(regions, { fields: [orderItems.regionId], references: [regions.id] }),
  customer: one(customers, { fields: [orderItems.customerId], references: [customers.id] }),
}));
