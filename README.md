# 瓦学妹

暮蝶主題遊戲時間手帳。單一共用時間帳本、專用連結、管理者密碼、加時、使用登記、可追溯撤銷。

## GitHub 原始碼備份

此儲存庫保存原本完整版網站的原始碼、角色圖片、樣式及 SQL 資料庫結構；不是後來製作的離線計時器。來源版本：`2bc52b465e91d9473978d403c9ac010996418fb6`。

現有網站：https://wa-xuemei-time.outgoingmouse32.chatgpt.site/

不包含正式環境密碼、共用連結金鑰、工作階段密鑰、資料庫內容或本機環境檔。SQL migration 只建立結構，不包含現有遊戲紀錄。`.openai/hosting.json` 保留原站的部署識別資料，它不是登入憑證。

本版本使用 Cloudflare Workers／D1 與 Sites 建置設定。上載 GitHub 不會自動發佈網站，亦不會解除原網站的地區連線限制。GitHub Pages 只能託管靜態內容，不能直接執行這一版的登入、加時及共用紀錄 API；若要改用其他平台，仍須另行移植後端及設定資料庫和密鑰。

## Configuration

Sites manifest uses D1 binding DB. Configure SHARE_TOKEN (32 random bytes), SESSION_SECRET (32 random bytes), INITIAL_PASSWORD_HASH (salt:hex PBKDF2-SHA256, 100000 rounds). All must be secrets. The initial hash is used only while the settings row is absent. Password changes persist in D1. Never commit credentials.

Share URL: /#key=<SHARE_TOKEN>. Browser keeps the key in sessionStorage and sends it in X-Share-Token. Anonymous site access is needed for password-free registrants. No data is exposed without the key. Admin session: HttpOnly, SameSite=Strict, Secure on HTTPS, expires in 8 hours. Password changes invalidate all sessions. Every POST checks Origin.

## Development

Use the Sites install/build helpers. Generate migrations with npm run db:generate. Apply generated SQL to the local D1 through Wrangler before preview. Local .dev.vars supplies test-only credentials. Production secrets are separately configured through Sites.

All values are integer minutes; Hong Kong calendar dates; no future usage dates; balance never negative. Each append atomically reads the previous balance and writes the new one. Reversals are separate entries with a unique target. Requests carry idempotency UUIDs. Public ledger queries are paginated in groups of 30. The UI refreshes every 10 seconds and on focus.

## Assets

Official Clove image from https://playvalorant.com/zh-tw/agents/clove/ (Riot Games). This is an unofficial personal time tracker.
