# 2027 北京舞蹈學院中國舞師資（復修）班報名系統設定

公開報名頁網址為 `https://www.spotmocity.fyi/mda-exam2027`，由 `vercel.json` rewrite 至 `dance-teacher-registration.html`。報名編號按課程獨立遞增，例如課程一由 `27-1-001` 開始，課程二由 `27-2-001` 開始；更新設定不會更改既有報名編號。報名提交及管理員解密查詢均經過 `art-registration-api` Edge Function；報名資料表不授予匿名或一般登入者存取權。身份證編號及出生日期以 AES-256-GCM 加密後才寫入資料庫。

## 部署前設定

1. 在 Supabase Function Secrets 設定獨立的加密金鑰及排程密鑰。請以密碼管理器或安全的本機工具產生隨機值；勿提交至 Git、前端或 SQL 檔案：

   ```sh
   openssl rand -base64 32
   openssl rand -hex 32
   supabase secrets set BNU_DANCE_REGISTRATION_ENCRYPTION_KEY="<base64 32-byte key>" BNU_DANCE_REGISTRATION_CRON_SECRET="<separate random secret>"
   ```

2. 在 Supabase SQL Editor 依序執行：
   - [`bnu-dance-registrations.sql`](./bnu-dance-registrations.sql)
   - [`bnu-dance-registration-admin-role.sql`](./bnu-dance-registration-admin-role.sql)
   - 如為既有資料庫，執行 [`migrations/20261130223000_bnu_dance_excluded_status.sql`](./migrations/20261130223000_bnu_dance_excluded_status.sql)，以允許「不納入」狀態。

   若專案尚未執行管理員角色設定，請先執行 [`admin-registration-role.sql`](./admin-registration-role.sql)，建立 `admin_users.role` 與 `get_admin_role()`。

3. 建立北京舞蹈學院考級中心及澳門舞蹈總會獲授權人員使用的 Supabase Auth 帳號，然後將每位使用者授予專屬角色：

   ```sql
   insert into public.admin_users (user_id, role)
   select id, 'dance_registration'
   from auth.users
   where email = 'authorized-staff@example.com'
   on conflict (user_id) do update set role = 'dance_registration';
   ```

   此角色只會在 SpotMoCity 管理後台顯示本課程報名分頁。`full` 全權管理員亦可查看及更新完整報名資料（包括身份證等個資）；若只需授權個別職員，應使用 `dance_registration` 專用帳號。既有 `registration` 角色不會因此獲得本課程的個資存取權。

4. 在 Supabase Vault 儲存 Edge Function URL 和排程密鑰（兩者均只建立一次）：

   ```sql
   select vault.create_secret(
       'https://owvsfvunlqudrhdsuqvk.supabase.co/functions/v1/art-registration-api',
       'bnu-dance-registration-api-url'
   );
   select vault.create_secret('<與 BNU_DANCE_REGISTRATION_CRON_SECRET 完全相同的值>', 'bnu-dance-registration-cron-secret');
   ```

5. 部署 `art-registration-api`，再執行 [`bnu-dance-registration-retention.sql`](./bnu-dance-registration-retention.sql) 啟用每小時清理：

   ```sh
   supabase functions deploy art-registration-api --no-verify-jwt
   ```

6. 部署網頁時包含 `index.html`、`dance-teacher-registration.html`（樣式、互動程式、總會標誌及淡色舞者剪影均已內嵌）、`admin.html`、`admin.js`、`registration-admin-common.js`、`bnu-dance-registration-admin.js`，並部署更新後的 `supabase/functions/art-registration-api/index.ts`。

## 管理及保存期限

- 管理員在 SpotMoCity 後台「舞蹈師資班報名」分頁檢視資料，並把已完成課程者標記為「完成課程」。完成狀態決定個資保存處理，請只由獲授權人員更新。
- 後台報名總覽會按五個課程分別統計報名筆數及課程費用，並估算各課程與全部報名的預計收費。「不納入」報名仍會保留在管理清單及筆數統計中，但不計入預計收費。
- 獲授權管理員可匯出可納入的報名資料 CSV；標記為「不納入」的資料不會匯出。檔案含身份證、出生日期及聯絡資料，匯出前會要求確認，下載後須安全保存、傳送及按保存期限刪除。
- 尚未完成課程者的全部報名資料，於所報課程結束後一個月刪除：課程一、二以 2027-02-20 為結束日；課程三、四以 2027-02-19；課程五以 2027-02-18。
- 已標記完成課程者保留核心名冊、出生日期、加密身份證編號及證書編號；電話、WeChat、所屬機構及緊急聯絡資料於該課程結束一年後刪除。
- Supabase 排程會刪除資料庫中的資料；託管服務備份可能依服務供應商自身週期保留。請在正式使用前核實此備份週期是否符合主辦單位核准的個資聲明，不應宣稱備份即時物理清除。
- 不要在一般聊天、電郵或非授權管道傳送身份證資料。服務角色金鑰與加密金鑰不得放入瀏覽器程式碼。

部署完成後，請以一般訪客測試一筆報名，再確認未登入者及 `registration` 帳號無法讀取資料，獲授權的 `dance_registration` 與 `full` 帳號可讀取並更新狀態，並在測試資料上驗證自動清理。
