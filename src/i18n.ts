export type Language = 'zh-TW' | 'en'
/** 使用者選的語言；auto 跟著 Orca 的介面語言。 */
export type LanguageChoice = 'auto' | Language

export function isLanguageChoice(value: unknown): value is LanguageChoice {
  return value === 'auto' || value === 'zh-TW' || value === 'en'
}

/** Orca 的介面是中文就用繁體中文，其他語言一律用英文。 */
export function resolveLanguage(choice: LanguageChoice, locale: string): Language {
  if (choice !== 'auto') return choice
  return locale.toLowerCase().startsWith('zh') ? 'zh-TW' : 'en'
}

const zhTW = {
  heading: '待辦清單',
  progress: (done: number, total: number) => `完成 ${done}／${total}`,
  sectionTitle: (title: string, done: number, total: number) => `${title}（${done}／${total}）`,
  notSent: '指令沒有送出',
  sending: '送出中…',
  sent: '已送進對話',
  launched: '已交給新的 agent',
  changedByYou: '你改的勾選',
  hintSeparator: '　',
  remove: '移除這一項',
  removedCount: (count: number) => `已移除 ${count} 項`,
  restoreLast: '復原上一項',
  assignNew: '指派給新的 agent',
  assignExistingHint: '照舊：點項目時，指令送進原本的對話。',
  assignNewHint: '新的：每點一項，就另開一個新的 agent 來做。',
  language: '語言 Language',
  languageAuto: '跟著 Orca',
  footer: (updated: string) =>
    `${updated} 更新。勾選框可以自己勾或取消；點有 ▷ 的項目，會把「開始做」的指令送進對話；點 ✕ 移除不需要的項目。`,
  startPrompt: (text: string) => `開始做待辦清單的「${text}」。`,
  loading: '讀取清單中…',
  reload: '重新讀取清單',
  listFailed: '清單讀不出來',
  sampleTitle: '這是範例清單',
  sampleHint: (path: string) => `還沒有你自己的清單。把清單存成 ${path}，再按右上角的重新讀取。`,
  listUnreadable: (path: string, detail: string) => `讀不到清單檔 ${path}：${detail}`,
  listNotJson: (path: string, detail: string) => `清單檔 ${path} 不是正確的 JSON：${detail}`,
  listInvalid: (path: string, where: string) => `清單檔 ${path} 的格式不對，問題在 ${where}`,
  noChat: (workspace: string) => `工作區「${workspace}」裡找不到開著的對話`,
  noAgent: '這台電腦沒有可以啟動的 agent',
  noAnswer: 'orca 指令沒有回應',
}

export type Messages = typeof zhTW

const en: Messages = {
  heading: 'To-do checklist',
  progress: (done, total) => `${done}/${total} done`,
  sectionTitle: (title, done, total) => `${title} (${done}/${total})`,
  notSent: 'The command was not sent',
  sending: 'Sending…',
  sent: 'Sent to the chat',
  launched: 'Handed to a new agent',
  changedByYou: 'Changed by you',
  hintSeparator: ' · ',
  remove: 'Remove this item',
  removedCount: (count) => `${count} removed`,
  restoreLast: 'Undo last removal',
  assignNew: 'Assign to a new agent',
  assignExistingHint: 'Off: clicking an item sends its command to the existing chat, as before.',
  assignNewHint: 'On: each item you click starts a new agent to work on it.',
  language: 'Language',
  languageAuto: 'Follow Orca',
  footer: (updated) =>
    `Updated ${updated}. Tick the boxes yourself; click an item marked ▷ to send its start command to the chat; click ✕ to remove an item you no longer need.`,
  startPrompt: (text) => `Start working on this to-do item: "${text}".`,
  loading: 'Loading the list…',
  reload: 'Reload the list',
  listFailed: 'The list could not be loaded',
  sampleTitle: 'This is a sample list',
  sampleHint: (path) => `You have no list of your own yet. Save yours as ${path}, then press Reload at the top right.`,
  listUnreadable: (path, detail) => `The list file ${path} could not be read: ${detail}`,
  listNotJson: (path, detail) => `The list file ${path} is not valid JSON: ${detail}`,
  listInvalid: (path, where) => `The list file ${path} has the wrong shape at ${where}`,
  noChat: (workspace) => `No open chat was found in the workspace "${workspace}"`,
  noAgent: 'No agent that can be started is installed on this computer',
  noAnswer: 'The orca command did not answer',
}

export const messages: Record<Language, Messages> = { 'zh-TW': zhTW, en }
