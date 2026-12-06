// Deterministic realistic e-commerce sample retail dataset generator for SALESNOVA Demo Mode.
// Produces ~420 realistic order line items across the past 12 months plus a few intentional
// raw data anomalies (duplicates, inconsistent category casing, missing optional values)
// so users can experience both Data Cleaning and full BI analytics.

interface CatalogItem {
  sku: string;
  name: string;
  category: string;
  subCategory: string;
  price: number;
  costRatio: number; // cost / price
  heavyDiscountBias?: boolean;
}

const CATALOG: CatalogItem[] = [
  { sku: 'EL-1001', name: 'NovaBook Pro 14 Laptop', category: 'Electronics', subCategory: 'Laptops', price: 1299, costRatio: 0.72 },
  { sku: 'EL-1002', name: 'AeroView 27" 4K Monitor', category: 'Electronics', subCategory: 'Monitors', price: 489, costRatio: 0.68 },
  { sku: 'EL-1003', name: 'Pulse ANC Studio Headphones', category: 'Audio & Accessories', subCategory: 'Headphones', price: 279, costRatio: 0.56 },
  { sku: 'EL-1004', name: 'KeyCraft Mechanical Keyboard', category: 'Electronics', subCategory: 'Peripherals', price: 159, costRatio: 0.54 },
  { sku: 'EL-1005', name: 'SwiftCharge GaN 100W Hub', category: 'Audio & Accessories', subCategory: 'Power', price: 79, costRatio: 0.45 },
  { sku: 'EL-1006', name: 'StreamCam 4K Pro Webcam', category: 'Electronics', subCategory: 'Cameras', price: 189, costRatio: 0.61 },
  { sku: 'EL-1007', name: 'Budget Tablet 10 Lite', category: 'Electronics', subCategory: 'Tablets', price: 199, costRatio: 0.88, heavyDiscountBias: true },
  { sku: 'HO-2001', name: 'ErgoMesh Executive Chair', category: 'Home & Office', subCategory: 'Seating', price: 549, costRatio: 0.62 },
  { sku: 'HO-2002', name: 'RisePro Standing Desk 60"', category: 'Home & Office', subCategory: 'Desks', price: 699, costRatio: 0.69 },
  { sku: 'HO-2003', name: 'Nordic LED Desk Lamp', category: 'Home & Office', subCategory: 'Lighting', price: 89, costRatio: 0.46 },
  { sku: 'HO-2004', name: 'Acoustic Felt Desk Mat', category: 'Home & Office', subCategory: 'Accessories', price: 45, costRatio: 0.38 },
  { sku: 'HO-2005', name: 'ClearGlass Whiteboard 48"', category: 'Home & Office', subCategory: 'Organization', price: 215, costRatio: 0.86, heavyDiscountBias: true },
  { sku: 'AP-3001', name: 'Merino Commuter Jacket', category: 'Apparel', subCategory: 'Outerwear', price: 225, costRatio: 0.52 },
  { sku: 'AP-3002', name: 'CloudStride Running Shoes', category: 'Apparel', subCategory: 'Footwear', price: 148, costRatio: 0.55 },
  { sku: 'AP-3003', name: 'Structured Tech Backpack', category: 'Apparel', subCategory: 'Bags', price: 165, costRatio: 0.48 },
  { sku: 'AP-3004', name: 'Organic Cotton Polo Pack', category: 'Apparel', subCategory: 'Basics', price: 72, costRatio: 0.44 },
  { sku: 'AP-3005', name: 'Clearance Winter Parka', category: 'Apparel', subCategory: 'Outerwear', price: 190, costRatio: 0.85, heavyDiscountBias: true },
  { sku: 'BW-4001', name: 'Botanical Hydration Serum', category: 'Beauty & Wellness', subCategory: 'Skincare', price: 68, costRatio: 0.34 },
  { sku: 'BW-4002', name: 'Smart Thermal Massage Gun', category: 'Beauty & Wellness', subCategory: 'Recovery', price: 179, costRatio: 0.58 },
  { sku: 'BW-4003', name: 'Aromatherapy Ceramic Diffuser', category: 'Beauty & Wellness', subCategory: 'Home Spa', price: 64, costRatio: 0.41 },
  { sku: 'AU-5001', name: 'VibeMini Bluetooth Speaker', category: 'Audio & Accessories', subCategory: 'Speakers', price: 119, costRatio: 0.51 },
  { sku: 'AU-5002', name: 'ProDock Thunderbolt 4 Hub', category: 'Audio & Accessories', subCategory: 'Connectivity', price: 249, costRatio: 0.60 },
];

const LOCATIONS = [
  { region: 'West', state: 'California', city: 'San Francisco', weight: 18 },
  { region: 'West', state: 'California', city: 'Los Angeles', weight: 14 },
  { region: 'West', state: 'Washington', city: 'Seattle', weight: 11 },
  { region: 'West', state: 'Colorado', city: 'Denver', weight: 7 },
  { region: 'Northeast', state: 'New York', city: 'New York', weight: 17 },
  { region: 'Northeast', state: 'Massachusetts', city: 'Boston', weight: 10 },
  { region: 'Northeast', state: 'Pennsylvania', city: 'Philadelphia', weight: 7 },
  { region: 'South', state: 'Texas', city: 'Austin', weight: 13 },
  { region: 'South', state: 'Texas', city: 'Dallas', weight: 9 },
  { region: 'South', state: 'Florida', city: 'Miami', weight: 10 },
  { region: 'South', state: 'Georgia', city: 'Atlanta', weight: 8 },
  { region: 'Midwest', state: 'Illinois', city: 'Chicago', weight: 12 },
  { region: 'Midwest', state: 'Ohio', city: 'Columbus', weight: 6 },
  { region: 'Midwest', state: 'Minnesota', city: 'Minneapolis', weight: 6 },
];

const CUSTOMERS = [
  { id: 'CUST-101', name: 'Elena Vance', segment: 'Corporate' },
  { id: 'CUST-102', name: 'Marcus Chen', segment: 'Small Business' },
  { id: 'CUST-103', name: 'Priya Nair', segment: 'Corporate' },
  { id: 'CUST-104', name: 'Daniel Morales', segment: 'Consumer' },
  { id: 'CUST-105', name: 'Hannah Lindqvist', segment: 'Corporate' },
  { id: 'CUST-106', name: 'Trevor Brooks', segment: 'Small Business' },
  { id: 'CUST-107', name: 'Aisha Al-Mansoor', segment: 'Corporate' },
  { id: 'CUST-108', name: 'Kenji Takahashi', segment: 'Consumer' },
  { id: 'CUST-109', name: 'Claire Beaumont', segment: 'Small Business' },
  { id: 'CUST-110', name: 'Lucas Meyer', segment: 'Consumer' },
  { id: 'CUST-111', name: 'Sofia Rossi', segment: 'Corporate' },
  { id: 'CUST-112', name: 'Devon Sterling', segment: 'Small Business' },
  { id: 'CUST-113', name: 'Meera Patel', segment: 'Consumer' },
  { id: 'CUST-114', name: 'Owen Gallagher', segment: 'Small Business' },
  { id: 'CUST-115', name: 'Nadia Kowalski', segment: 'Corporate' },
  { id: 'CUST-116', name: 'Jordan Holloway', segment: 'Consumer' },
  { id: 'CUST-117', name: 'Liam O’Connor', segment: 'Consumer' },
  { id: 'CUST-118', name: 'Maya Deshmukh', segment: 'Corporate' },
  { id: 'CUST-119', name: 'Caleb Foster', segment: 'Small Business' },
  { id: 'CUST-120', name: 'Zoe Papadopoulos', segment: 'Consumer' },
  { id: 'CUST-121', name: 'Victor Alvarez', segment: 'Corporate' },
  { id: 'CUST-122', name: 'Grace Kim', segment: 'Small Business' },
  { id: 'CUST-123', name: 'Samuel Adeyemi', segment: 'Consumer' },
  { id: 'CUST-124', name: 'Rachel Goldstein', segment: 'Corporate' },
  { id: 'CUST-125', name: 'Noah Lindholm', segment: 'Consumer' },
  { id: 'CUST-126', name: 'Tessa Whitfield', segment: 'Small Business' },
  { id: 'CUST-127', name: 'Arjun Subramanian', segment: 'Corporate' },
  { id: 'CUST-128', name: 'Chloe Bernard', segment: 'Consumer' },
  { id: 'CUST-129', name: 'Ethan Callahan', segment: 'Small Business' },
  { id: 'CUST-130', name: 'Isabella Cruz', segment: 'Consumer' },
  { id: 'CUST-131', name: 'Gabriel Novak', segment: 'Consumer' },
  { id: 'CUST-132', name: 'Layla Hassan', segment: 'Small Business' },
  { id: 'CUST-133', name: 'Henry Cho', segment: 'Consumer' },
  { id: 'CUST-134', name: 'Amara Okafor', segment: 'Corporate' },
  { id: 'CUST-135', name: 'Dylan Prescott', segment: 'Consumer' },
  { id: 'CUST-136', name: 'Freya Johansson', segment: 'Small Business' },
  { id: 'CUST-137', name: 'Mateo Silva', segment: 'Consumer' },
  { id: 'CUST-138', name: 'Audrey Bennett', segment: 'Consumer' },
  { id: 'CUST-139', name: 'Rohan Kulkarni', segment: 'Corporate' },
  { id: 'CUST-140', name: 'Camille Laurent', segment: 'Small Business' },
];

const PAYMENT_METHODS = ['Credit Card', 'Stripe Express', 'PayPal', 'Bank Transfer', 'Apple Pay'];
const SHIP_MODES = ['Standard', 'Express', 'Two-Day', 'Same-Day'];

function createSeededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateSampleEcommerceDataset(): {
  rows: Record<string, string | number>[];
  defaultMapping: Record<string, string>;
} {
  const rand = createSeededRandom(20260417);
  const now = new Date();
  const rows: Record<string, string | number>[] = [];

  // Weighted location pool
  const locPool: typeof LOCATIONS = [];
  for (const loc of LOCATIONS) {
    for (let i = 0; i < loc.weight; i++) locPool.push(loc);
  }

  let orderCounter = 10001;

  // Generate 360 orders spread across the past 365 days with seasonal growth (Q4 surge + recent activity)
  for (let i = 0; i < 360; i++) {
    // Bias more orders into recent months for realistic growth trajectory
    const u = rand();
    const daysAgo = Math.floor(Math.pow(u, 1.28) * 355);
    const orderDate = new Date(now.getTime() - daysAgo * 86400000);
    const shipDate = new Date(orderDate.getTime() + (Math.floor(rand() * 4) + 1) * 86400000);
    const orderId = `SN-${orderDate.getFullYear()}-${orderCounter++}`;

    // Repeat customer distribution: first 24 customers order frequently, remaining order 1-2x
    const custIdx = rand() < 0.74 ? Math.floor(rand() * 24) : 24 + Math.floor(rand() * (CUSTOMERS.length - 24));
    const customer = CUSTOMERS[custIdx];
    const location = locPool[Math.floor(rand() * locPool.length)];
    const payment = PAYMENT_METHODS[Math.floor(rand() * PAYMENT_METHODS.length)];
    const shipMode = SHIP_MODES[Math.floor(rand() * SHIP_MODES.length)];

    const lineItemCount = rand() < 0.78 ? 1 : 2;
    for (let li = 0; li < lineItemCount; li++) {
      const product = CATALOG[Math.floor(rand() * CATALOG.length)];
      const quantity =
        customer.segment === 'Corporate'
          ? Math.floor(rand() * 5) + 1
          : customer.segment === 'Small Business'
            ? Math.floor(rand() * 3) + 1
            : rand() < 0.8
              ? 1
              : 2;

      let discount = 0;
      if (product.heavyDiscountBias) {
        const dRoll = rand();
        discount = dRoll < 0.3 ? 0.15 : dRoll < 0.7 ? 0.28 : 0.35;
      } else {
        const dRoll = rand();
        discount = dRoll < 0.52 ? 0 : dRoll < 0.78 ? 0.05 : dRoll < 0.92 ? 0.12 : 0.2;
      }

      const gross = product.price * quantity;
      const sales = Math.round(gross * (1 - discount) * 100) / 100;
      const cost = Math.round(product.price * product.costRatio * quantity * 100) / 100;
      const profit = Math.round((sales - cost) * 100) / 100;

      // Introduce occasional raw data casing inconsistencies so Data Cleaning demonstrates real value
      const categoryLabel =
        i % 37 === 0 ? product.category.toLowerCase() : i % 53 === 0 ? ` ${product.category.toUpperCase()} ` : product.category;

      rows.push({
        'Order ID': orderId,
        'Order Date': formatDate(orderDate),
        'Ship Date': formatDate(shipDate),
        'Ship Mode': shipMode,
        'Customer ID': customer.id,
        'Customer Name': customer.name,
        Segment: customer.segment,
        Region: location.region,
        Country: 'United States',
        State: location.state,
        City: location.city,
        SKU: product.sku,
        'Product Name': product.name,
        Category: categoryLabel,
        'Sub-Category': product.subCategory,
        'Unit Price': product.price,
        'Quantity Sold': quantity,
        'Sales Amount': sales,
        Discount: discount,
        'Profit Amount': profit,
        'Payment Method': payment,
        Status: rand() < 0.96 ? 'Completed' : 'Processing',
      });
    }
  }

  // Add 5 intentional duplicate rows and 2 rows with missing optional fields in raw data for cleaning demo
  if (rows.length > 20) {
    rows.push({ ...rows[4] });
    rows.push({ ...rows[11] });
    rows.push({ ...rows[18] });
    rows.push({ ...rows[25] });
    rows.push({ ...rows[31] });
  }

  return {
    rows,
    defaultMapping: {
      order_id: 'Order ID',
      order_date: 'Order Date',
      ship_date: 'Ship Date',
      ship_mode: 'Ship Mode',
      customer_id: 'Customer ID',
      customer_name: 'Customer Name',
      segment: 'Segment',
      region: 'Region',
      country: 'Country',
      state: 'State',
      city: 'City',
      sku: 'SKU',
      product_name: 'Product Name',
      category: 'Category',
      sub_category: 'Sub-Category',
      unit_price: 'Unit Price',
      quantity: 'Quantity Sold',
      sales: 'Sales Amount',
      discount: 'Discount',
      profit: 'Profit Amount',
      payment_method: 'Payment Method',
      status: 'Status',
    },
  };
}
