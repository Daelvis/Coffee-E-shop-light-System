const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json());

// --- 🔒 密碼鎖 ---
const auth = { login: process.env.ADMIN_LOGIN || 'admin', password: process.env.ADMIN_PASSWORD };
app.use((req, res, next) => {
    if (req.path.includes('admin.html') || 
       (req.path.includes('api/products') && req.method !== 'GET') ||
       (req.path.includes('api/orders') && req.method !== 'GET' && req.method !== 'POST') ||
       (req.path.includes('api/settings') && req.method !== 'GET')) {
        if (!auth.password) { res.status(500).send('Server Misconfiguration: ADMIN_PASSWORD not set.'); return; }
        const b64auth = (req.headers.authorization || '').split(' ')[1] || '';
        const [login, password] = Buffer.from(b64auth, 'base64').toString().split(':');
        if (login && password && login === auth.login && password === auth.password) return next();
        res.set('WWW-Authenticate', 'Basic realm="401"');
        res.status(401).send('🛑 後台禁地：請輸入密碼！');
        return;
    }
    next();
});

app.use(express.static(path.join(__dirname, 'public')));

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const query = async (text, params = []) => {
    let i = 1; const pgText = text.replace(/\?/g, () => `$${i++}`);
    try { const res = await pool.query(pgText, params); return { rows: res.rows, lastID: (res.rows[0] ? res.rows[0].id : 0) }; } catch (e) { console.error("SQL 錯誤:", e.message); throw e; }
};

// --- API ---

app.get('/api/products', async (req, res) => { try { const result = await query("SELECT * FROM products ORDER BY id ASC"); res.json(result.rows); } catch (e) { res.status(500).json({ error: e.message }); } });
app.post('/api/products', async (req, res) => {
    const { name, price, description, image, weight, unit, category, is_discountable, is_new, stock_qty, raw_batches, batch_yield } = req.body;
    try { const result = await query("INSERT INTO products (name, price, description, image, weight, unit, category, is_discountable, is_new, stock_qty, raw_batches, batch_yield) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id", [name, price, description, image, weight, unit, category, is_discountable ? 1 : 0, is_new ? 1 : 0, stock_qty || 0, raw_batches || 0, batch_yield || 3]); res.json({ id: result.rows[0].id }); } catch (e) { res.status(500).json({ error: e.message }); }
});
app.put('/api/products/:id', async (req, res) => {
    const { name, price, description, image, weight, unit, category, is_discountable, is_new, stock_qty, raw_batches, batch_yield } = req.body;
    try { await query("UPDATE products SET name=?, price=?, description=?, image=?, weight=?, unit=?, category=?, is_discountable=?, is_new=?, stock_qty=?, raw_batches=?, batch_yield=? WHERE id=?", [name, price, description, image, weight, unit, category, is_discountable ? 1 : 0, is_new ? 1 : 0, stock_qty || 0, raw_batches || 0, batch_yield || 3, req.params.id]); res.json({ success: true }); } catch (e) { res.status(500).json({ error: e.message }); }
});
app.delete('/api/products/:id', async (req, res) => { try { await query("DELETE FROM products WHERE id = ?", [req.params.id]); res.json({ success: true }); } catch (e) { res.status(500).json({ error: e.message }); } });

app.get('/api/settings', async (req, res) => { try { const result = await query("SELECT * FROM site_settings"); const settings = {}; result.rows.forEach(row => { settings[row.key] = row.value; }); res.json(settings); } catch (e) { res.status(500).json({ error: e.message }); } });
app.post('/api/settings', async (req, res) => {
    const settings = req.body; const client = await pool.connect();
    try { await client.query('BEGIN'); for (const [key, value] of Object.entries(settings)) { await client.query("INSERT INTO site_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2", [key, value]); } await client.query('COMMIT'); res.json({ success: true }); } catch (e) { await client.query('ROLLBACK'); res.status(500).json({ error: e.message }); } finally { client.release(); }
});

app.get('/api/orders', async (req, res) => { try { const result = await query("SELECT * FROM orders ORDER BY id DESC"); res.json(result.rows); } catch (e) { res.status(500).json({ error: e.message }); } });
app.post('/api/orders', async (req, res) => {
    const { customer_name, email, phone, address, total, items, discount_note, note } = req.body;
    if (!customer_name || !phone) return res.status(400).json({ error: "缺少必填欄位" });
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        for (const item of items) {
            const prodRes = await client.query("SELECT * FROM products WHERE id = $1 FOR UPDATE", [item.id]); const product = prodRes.rows[0]; if (!product) throw new Error(`找不到商品 ID: ${item.id}`);
            let needed = item.qty; let currentStock = product.stock_qty || 0; let rawBatches = product.raw_batches || 0; const yieldPerBatch = product.batch_yield || 3;
            item.status = 'pending';
            if (currentStock >= needed) { currentStock -= needed; } else { needed -= currentStock; currentStock = 0; const batchesNeeded = Math.ceil(needed / yieldPerBatch); if (rawBatches >= batchesNeeded) { rawBatches -= batchesNeeded; const newRoasted = batchesNeeded * yieldPerBatch; currentStock = newRoasted - needed; } else { throw new Error(`商品 "${product.name}" 庫存不足！`); } }
            await client.query("UPDATE products SET stock_qty = $1, raw_batches = $2 WHERE id = $3", [currentStock, rawBatches, item.id]);
        }
        const orderRes = await client.query("INSERT INTO orders (customer_name, email, phone, address, total, items, date, discount_note, note, is_production_counted) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id", [customer_name, email, phone, address, total, JSON.stringify(items), new Date().toLocaleString(), discount_note, note || '', true]);
        const orderId = orderRes.rows[0].id;
        
        // Discord 通知
        if (process.env.DISCORD_WEBHOOK_URL) { try { await fetch(process.env.DISCORD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: `🔔 **新訂單通知 #${orderId}**`, embeds: [{ title: "📋 訂單詳情", color: 5814783, fields: [{ name: "👤 客戶", value: customer_name, inline: true }, { name: "💰 金額", value: `NT$ ${total}`, inline: true }, { name: "📝 備註", value: note || "無" }], footer: { text: "庫存已自動扣除" }, timestamp: new Date().toISOString() }] }) }); } catch (err) { console.error('Discord 通知失敗', err); } }
        
        await client.query('COMMIT'); res.json({ success: true, orderId: orderId });
    } catch (e) { await client.query('ROLLBACK'); console.error("訂單交易失敗:", e); res.status(500).json({ error: e.message }); } finally { client.release(); }
});

app.put('/api/orders/:id', async (req, res) => { 
    const { total, discount_note, shipping_fee, items, is_production_counted } = req.body; 
    try { 
        if (items) {
            await query("UPDATE orders SET items=? WHERE id=?", [JSON.stringify(items), req.params.id]);
        } else if (is_production_counted !== undefined) {
            await query("UPDATE orders SET is_production_counted=? WHERE id=?", [is_production_counted, req.params.id]);
        } else {
            await query("UPDATE orders SET total=?, discount_note=?, shipping_fee=? WHERE id=?", [total, discount_note, shipping_fee || 0, req.params.id]);
        }
        res.json({ success: true }); 
    } catch (e) { res.status(500).json({ error: e.message }); } 
});

app.delete('/api/orders/:id', async (req, res) => {
    const restoreType = req.query.type || 'roasted'; const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const orderRes = await client.query("SELECT items FROM orders WHERE id = $1", [req.params.id]);
        if (orderRes.rows.length === 0) { await client.query('ROLLBACK'); return res.status(404).json({ error: "找不到訂單" }); }
        let items = orderRes.rows[0].items; if (typeof items === 'string') items = JSON.parse(items);
        for (const item of items) {
            await client.query("UPDATE products SET stock_qty = stock_qty + $1 WHERE id = $2", [item.qty, item.id]);
            if (restoreType === 'raw') {
                const prodRes = await client.query("SELECT * FROM products WHERE id = $1", [item.id]); const product = prodRes.rows[0];
                if (product) {
                    let currentStock = product.stock_qty + item.qty; const yieldPerBatch = product.batch_yield || 3;
                    if (currentStock >= yieldPerBatch) { const batchesToRestore = Math.floor(currentStock / yieldPerBatch); const stockToDeduct = batchesToRestore * yieldPerBatch; await client.query("UPDATE products SET stock_qty = stock_qty - $1, raw_batches = raw_batches + $2 WHERE id = $3", [stockToDeduct, batchesToRestore, item.id]); }
                }
            }
        }
        await client.query("DELETE FROM orders WHERE id = $1", [req.params.id]); await client.query('COMMIT'); res.json({ success: true });
    } catch (e) { await client.query('ROLLBACK'); console.error("刪除失敗:", e); res.status(500).json({ error: e.message }); } finally { client.release(); }
});
app.get('/api/export', async (req, res) => { try { const result = await query("SELECT * FROM orders ORDER BY id DESC"); let csvContent = "\uFEFF訂單編號,日期,客戶姓名,電話,地址,Email,總金額,商品明細,折扣備註\n"; result.rows.forEach(order => { let itemsStr = ""; try { itemsStr = JSON.parse(order.items).map(i => `${i.name}(x${i.qty})`).join(" | "); } catch(e) {} csvContent += `"${order.id}","${order.date}","${order.customer_name}","${order.phone}","${order.address}","${order.email}","${order.total}","${itemsStr}","${order.discount_note || ''}"\n`; }); res.header('Content-Type', 'text/csv; charset=utf-8'); res.attachment(`orders_backup.csv`); res.send(csvContent); } catch (e) { res.status(500).send("讀取失敗"); } });
app.listen(PORT, () => { console.log(`☕ 伺服器運行中... Port: ${PORT}`); });
