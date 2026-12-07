import type { Language } from './i18n'
import type { Checklist } from './list'

declare module 'orca' {
  interface PluginRequests {
    /** 讀使用者自己的清單檔。list 是 null 表示那個檔還不存在，面板改畫內建的範例；path 是清單檔該放的位置。 */
    'list.get': {
      input: { language?: Language }
      output: { path: string; list: Checklist | null }
    }
    /** 把一句指令送進對話，或交給另開的新 agent；dryRun 只找出會送到哪裡，不送。 */
    'chat.send': {
      input: {
        prompt: string
        sessionId: string
        workspace: string
        dryRun?: boolean
        /** true：不送進原本的對話，在同一個工作區另開一個新的 agent 來做。 */
        newAgent?: boolean
        /** 錯誤訊息用哪個語言；沒給就用繁體中文。 */
        language?: Language
      }
      /** sessionId 只有送進現有對話時才有；agent 是另開新 agent 時啟動的那一種。 */
      output: { title: string; sent: boolean; sessionId?: string; agent?: string }
    }
    /** 使用者在面板上自己改過的勾選（項目代號 → 是否完成）。 */
    'checks.get': { output: Record<string, boolean> }
    /** 併入清單資料後清掉使用者的勾選。 */
    'checks.clear': { output: { cleared: number } }
    /** 使用者在面板上按 ✕ 移除的項目代號，依移除順序。 */
    'removed.get': { output: string[] }
    /** 從清單資料刪掉這些項目後清掉移除紀錄。 */
    'removed.clear': { output: { cleared: number } }
  }
}
