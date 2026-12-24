# OOP Insight · Google AI Studio 網頁版

用 Vue 3 與 Node.js 檢視程式設計課程的提交、練習歷程、題目難度、錯誤轉移、K-Means 分群、評測回饋及教學助理。公開版附三個虛構學年的合成資料。儲存庫不含真實課程資料、教師金鑰或學生名單。

## 匯入 Google AI Studio

1. 在 [Build](https://aistudio.google.com/apps) 選擇輸入區的「＋」與 **Import from GitHub**，選擇 [google-fb/oop-insight](https://github.com/google-fb/oop-insight) 的 main 分支。以專案根目錄啟動。
2. 如需輸入指令，請使用「維持 Vue 與 Node.js 架構。安裝 npm 依賴並執行 npm run dev。使用伺服器端 GEMINI_API_KEY，不要把金鑰傳給前端，保留 Web Worker 的本機 ZIP 分析。」
3. 打開預覽，先確認七個頁面可切換。到 F07 選 Gemini 教學建議，試問「編譯錯誤和評測回饋」。若缺少金鑰，請在 AI Studio 的 Secrets 確認 GEMINI_API_KEY，再重新啟動。可用 GEMINI_MODEL 指定支援 generateContent 的模型。預設 gemini-3.5-flash-lite。
4. 如需發佈，可從 AI Studio 部署到 Cloud Run。此專案提供完整 Node 服務，單獨託管 dist 目錄無法使用 API。偵測到 Cloud Run 的 K_SERVICE 時，預設關閉 Gemini。若確定要讓使用者共用你的額度，請先設定存取控制及用量限制，再於伺服器設定 ALLOW_PUBLIC_GEMINI=true。每個程序每分鐘最多接受 20 個模型請求，這不是全站費用上限。使用者無需輸入自己的金鑰。

[Google 官方 Build 說明](https://aistudio.google.com/docs/aistudio-build-mode)

## 使用自己的課程資料

**在執行中的網頁點「匯入 Raw ZIP」**。不要把檔案加入 GitHub、AI Studio 對話或專案樹。請使用獲授權的資料，先用合成資料確認介面，再於可信任的環境載入私人資料。

- ZIP 由瀏覽器的 Web Worker 解壓和分析。瀏覽器版不會把選取的檔案或本機分析結果傳到後端。切到本機資料後，F07 僅提供本機規則查詢，重新整理或按「清除並返回示範」後需重新選檔。自行匯出的 CSV 仍會留在電腦上。
- 支援原課程匯出格式。ZIP 可帶一層或多層目錄，檔名不得重複。支援 Store / Deflate，壓縮檔上限 80 MiB，選用內容解壓上限 320 MiB。建議使用近期桌面 Chrome 或 Edge。若瀏覽器記憶體不足，請關閉其他分頁再重試。
- 解析器使用分號分隔欄位與雙引號跳脫。chapter.csv 使用 Big5，其餘為 UTF-8。檔案需包含下表欄位。學年對應由 src/raw.js 的 units 決定，其他課程應先調整對照與狀態分類。時間按台北本地時間解讀，截止時間採 Unix 秒數。

| 檔名 | 必要欄位 |
| --- | --- |
| chapter.csv | id, unit_id, name, valid |
| chapter_problems.csv | id, chap_id, reference_id, end_time, valid |
| course.csv | unit_id, st_id, chk |
| problem.csv | id, title |
| judge_jobs.csv | result_id, status |
| result.csv | id, st_id, pid, upload_time, status |
| user_actions.csv | user_id, action_type, created_at, context |

## 分析方法與限制

- F01、F02 以有效提交計數，週一開始，同一學生每週只計一次。代碼在每次匯入、各學年重新分配。日期篩選不改變原始嘗試序號。
- F03 章節首次通過率依學生配題組加權。F04 只計同一學年、同人、同配題的下一筆，沒有後續提交另列。
- F05 將活躍天數、活躍日平均提交量及每題嘗試次數標準化。K-Means 使用 K=3、種子 42、20 次初始化。小群結果不宜推論至其他學生。
- F06 原課程僅分析 115 學年。查看時間須介於失敗提交和下一筆重試之間，含左端點。重複觀察僅供描述，無法推論因果。
- F01 預測使用首 28 日活動，以較早學年且截至 112 學年的資料訓練 100 棵回歸樹，最小葉節點 5 筆。瀏覽器自行實作重抽樣與分裂，與 Python 版可能有不同誤差。勿用於個人評分或預警。合成模式為預先計算的範例。
- F07 本機支援固定問法，例如「搜尋 Hello World 和回饋」「至少 20 人作答、首次通過率最低的三道題目」。合成模式的 Gemini 會收到問題及選出的合成彙總，請勿輸入私人資訊。請核對「查看來源」再採用建議。

## 本機執行

需要 Node.js 20 以上。預設服務埠 3000，亦可設定 PORT。

```sh
npm ci
npm test
npm run dev
```

開啟 [localhost:3000](http://localhost:3000)。dev 會先編譯再啟動 Node.js，修改程式後請重新執行。正式環境使用 npm run build 和 npm start。金鑰只透過伺服器環境變數注入，請勿加入 VITE_ 變數或提交至版本控制。
