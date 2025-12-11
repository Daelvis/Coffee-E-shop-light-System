-- 1. 建立商品表
CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    price INTEGER NOT NULL,
    description TEXT,
    image TEXT,
    weight INTEGER,
    unit TEXT,
    category TEXT,
    is_discountable INTEGER DEFAULT 1,
    is_new INTEGER DEFAULT 0,
    stock_qty INTEGER DEFAULT 0,
    raw_batches INTEGER DEFAULT 0,
    batch_yield INTEGER DEFAULT 3
);

-- 2. 建立訂單表
CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    date TEXT,
    customer_name TEXT,
    phone TEXT,
    address TEXT,
    email TEXT,
    total INTEGER,
    items TEXT, -- 存 JSON 字串
    note TEXT,
    discount_note TEXT,
    shipping_fee INTEGER DEFAULT 0,
    is_production_counted BOOLEAN DEFAULT true
);

-- 3. 建立網站設定表
CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT
);

-- 4. 插入預設設定
INSERT INTO site_settings (key, value) VALUES 
('banner_image', 'https://images.unsplash.com/photo-1497935586351-b67a49e012bf'),
('banner_title', '專注每一顆豆子的靈魂'),
('banner_subtitle', '自家烘焙 | 新鮮直送 | 極致風味')
ON CONFLICT DO NOTHING;