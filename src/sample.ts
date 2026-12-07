import type { Language } from './i18n'
import type { Checklist } from './list'

// 會跟著外掛公開的範例清單：使用者還沒有自己的清單檔時，面板照介面語言畫其中一份。
// 不要把真的待辦寫進這個檔；自己的清單放在家目錄的 .work-checklist/list.json。
// 兩份的分區與項目代號要一樣，切換語言時勾選和移除才會對到同一項。
export const samples: Record<Language, Checklist> = {
  en: {
    updated: '2026-01-05',
    target: { sessionId: '', workspace: 'my-project' },
    sections: [
      {
        title: '1. Promised to the customer',
        startable: true,
        items: [
          { id: 'c1', text: 'Write the release notes for version 2.4' },
          { id: 'c2', text: 'Fix the login timeout on slow networks', done: true, note: 'Done 01/05, deployed to staging' },
          { id: 'c3', text: 'Ship the export hotfix', prompt: 'Deploy the export hotfix to staging and report the result.' },
        ],
      },
      {
        title: '2. Code health',
        startable: true,
        items: [
          { id: 'p1', text: 'Add tests for the invoice rounding rules' },
          { id: 'p2', text: 'Split the report service into smaller modules' },
        ],
      },
      {
        title: '3. Built but not tried yet',
        items: [{ id: 't1', text: 'CSV import: try it with a real 50,000-row file' }],
      },
      {
        title: '4. Waiting for your decision',
        items: [
          { id: 'd1', text: 'Keep supporting the v1 API after June?' },
          { id: 'd2', text: 'Move the nightly build from 02:00 to 05:00?', note: 'The 02:00 run overlaps the database backup' },
        ],
      },
    ],
  },
  'zh-TW': {
    updated: '2026-01-05',
    target: { sessionId: '', workspace: '我的專案' },
    sections: [
      {
        title: '一、答應客戶的',
        startable: true,
        items: [
          { id: 'c1', text: '撰寫 2.4 版的更新說明' },
          { id: 'c2', text: '修正網路慢的時候登入逾時', done: true, note: '01/05 完成，已部署到測試環境' },
          { id: 'c3', text: '推出匯出功能的緊急修正', prompt: '把匯出功能的緊急修正部署到測試環境，並回報結果。' },
        ],
      },
      {
        title: '二、程式改善',
        startable: true,
        items: [
          { id: 'p1', text: '替發票金額的進位規則補測試' },
          { id: 'p2', text: '把報表服務拆成幾個小模組' },
        ],
      },
      {
        title: '三、做了還沒實測',
        items: [{ id: 't1', text: 'CSV 匯入：用真實的五萬筆資料試一次' }],
      },
      {
        title: '四、等你決定',
        items: [
          { id: 'd1', text: '六月之後還要不要支援第一版 API' },
          { id: 'd2', text: '每晚的建置要不要從 02:00 改到 05:00', note: '02:00 那一輪會和資料庫備份撞在一起' },
        ],
      },
    ],
  },
}
