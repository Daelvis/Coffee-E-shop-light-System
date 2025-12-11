# ☕ Coffee Shop Fullstack System (咖啡店全端電商系統)

這是一個專為自家烘焙咖啡店設計的輕量級電商系統。
特色是不需要複雜的會員註冊，專注於「庫存自動轉換 (生豆/熟豆)」與「生產排程管理」。

## ✨ 功能特色

*   **前台**：響應式設計 (Mobile First)、購物車、新品推薦、產區篩選。
*   **後台**：商品管理、訂單管理、營收統計、網站外觀設定 (Banner更換)。
*   **庫存系統**：
    *   「生豆 -> 熟豆」轉換邏輯。
    *   當現貨不足時，自動扣除生豆庫存並計算產出。
*   **排程系統**：自動統計待烘焙數量，支援工單打勾與復原。
*   **通知**：支援 Discord 訂單通知。

## 🛠️ 技術堆疊

*   **前端**：Vue.js 3 (CDN), Tailwind CSS
*   **後端**：Node.js, Express
*   **資料庫**：PostgreSQL (推薦使用 Supabase)
*   **圖片儲存**：Supabase Storage

## 🚀 如何執行 (Installation)

1.  **複製專案**
    \`\`\`bash
    git clone https://github.com/your-username/coffee-shop-project.git
    cd coffee-shop-project
    \`\`\`

2.  **安裝套件**
    \`\`\`bash
    npm install
    \`\`\`

3.  **設定環境變數**
    *   複製 `.env.example` 為 `.env`。
    *   填入你的 Database URL 與 Admin Password。

4.  **設定資料庫**
    *   在你的 PostgreSQL 資料庫中執行 `schema.sql` 的內容以建立表格。

5.  **啟動伺服器**
    \`\`\`bash
    node server.js
    \`\`\`
    打開瀏覽器前往 `http://localhost:3000`

## 📂 專案結構

*   `index.html` - 前台入口
*   `admin.html` - 後台管理 (需密碼)
*   `server.js` - 後端 API 與 商業邏輯