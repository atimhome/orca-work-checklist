import { defineCheck } from 'orca/testing'

// 每個情境都把 list.get 固定成「沒有清單檔」，所以畫的是內建的範例，不會讀到這台電腦上真的清單。
// `orca plugin shot <資料夾> --scenario en` 可以拍英文畫面，不會動到正在用的面板。
const noList = { 'list.get': { path: '~/.work-checklist/list.json', list: null } }

export default defineCheck({
  zhTW: { requests: noList, storage: { language: 'zh-TW' } },
  en: { requests: noList, storage: { language: 'en' } },
  enNewAgent: { requests: noList, storage: { language: 'en', assignNew: true } },
})
