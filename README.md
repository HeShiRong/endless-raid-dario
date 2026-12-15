# Endless Raid｜無盡討伐

A real-time pixel raid. [Watch the live battle](https://endless-raid.true-spool-8420.chatgpt.site/) or sign in with ChatGPT, name your hero and team up to defeat Dario.

[進入即時戰場](https://endless-raid.true-spool-8420.chatgpt.site/) · [本機預覽](#本機預覽) · [OBS 直播](#obs-直播) · [Deployment](docs/deployment.md)

和所有在線勇者一起挑戰像素魔王 Dario。訪客可以直接觀戰，登入 ChatGPT 後就能召喚一名隨機職業的勇者，為勇者和技能取名。點自己的頭像，鏡頭會移到你身邊。

![像素勇者在櫻花林中圍攻 Dario，畫面上方顯示魔王血量，下方顯示技能傷害與玩家資訊](public/art/raid.jpg)

## 如何擊敗 Dario

| 階段 | 魔王生命值 | 同時存活的玩家人數 |
| --- | ---: | ---: |
| 第一階段 | 10,000,000 | 1,001 |
| 狂暴復活 | 25,000,000 | 5,000 |

- 每個帳號只算一人。守衛、觀眾和等待復活的勇者不計入討伐門檻。
- 存活勇者每次出手有 1% 機率施放個人技能。戰報只列出造成傷害的勇者與魔王技能。
- 勇者陣亡後等待 15 分鐘復活。離線期間仍會倒數。
- 可在繁體中文與英文之間切換。

## 本機預覽

安裝 [Node.js](https://nodejs.org/) 24.5 或更新版本，在專案根目錄執行下列指令。專案只用到 Node.js 內建模組。

```sh
npm start
```

開啟 [本機戰場](http://127.0.0.1:3000/)，按「登入參戰」測試命名和戰鬥。需要改用其他連接埠時，在 Mac 終端機執行 `PORT=3100 npm start`。按 `Control + C` 結束。

預覽伺服器只監聽 `127.0.0.1`。它用單一模擬帳號和記憶體內的 SQLite 資料庫，關閉後清空。不會連到正式玩家資料庫，也不需要 API 金鑰。請勿把預覽伺服器公開到網際網路。

## OBS 直播

1. 下載並解壓縮這個專案。在 OBS Studio 的「場景群組」選「匯入場景群組」，選取 [Endless-Raid-OBS.json](streaming/Endless-Raid-OBS.json)。
2. 切換到 `Endless Raid - Twitch`。預覽應顯示即時戰場和右下角的 QR Code。確認混音器已靜音。
3. 在 OBS 連結自己的 Twitch 帳號。可從 [Twitch.txt](streaming/Twitch.txt) 複製直播標題和中英文參戰邀請文。

場景以 1280 × 720、30 FPS 顯示正式站，不需要在本機執行遊戲。觀眾掃碼或開啟連結後即可登入參戰。詳見 [Mac 開播說明](streaming/開播說明.txt)。另附 [HTML 版](streaming/Endless-Raid-OBS.html) 與 [QR Code 圖檔](streaming/Join-Raid.png) 供手動設定瀏覽器來源。

## 測試與建置

```sh
npm test
npm run verify
```

測試涵蓋觀戰與登入權限、同帳號多分頁、離線、復活、技能機率及兩階段討伐門檻。5,000 名勇者的測試驗證戰鬥規則，未測量伺服器可承受的連線數。

`npm run verify` 會建置 Worker、比對靜態素材，並確認匿名使用者無法加入。正式部署需要 Sites 的信任閘道與資料庫綁定，請參閱 [部署說明](docs/deployment.md)。將原始碼推送至 GitHub 不會更新正式網站。

## 專案結構

| 路徑 | 內容 |
| --- | --- |
| [public/](public/) | 俯視戰場、角色動畫、操作介面、翻譯及素材 |
| [src/](src/) | 戰鬥規則、共享狀態、API 與 Worker |
| [drizzle/](drizzle/) | 資料表結構與遷移紀錄 |
| [scripts/](scripts/) | 建置、驗證及本機預覽工具 |
| [test/](test/) | 遊戲邏輯與身分驗證測試 |
| [streaming/](streaming/) | OBS、Twitch 邀請文與開播說明 |

本作是獨立製作的像素風戲仿遊戲，與 OpenAI、Anthropic 無隸屬關係。Dario 角色圖集取自專案提供的 `dario.codex-pet.zip`。部分技能名改寫自公開文章和常見用語。字型與圖示的授權見 [字型目錄](public/font/) 和 [圖示授權](public/art/icons-license.txt)。
