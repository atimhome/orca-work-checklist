import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { pickAgent, pickChat } from './chat'
import * as main from './worker'

const agents = [
  { orcaSessionId: 'term-1', kind: 'terminal', workspace: '主力', title: '終端機代理', updatedAt: 9 },
  { orcaSessionId: 'chat-old', kind: 'chat', workspace: '主力', title: '舊對話', updatedAt: 1 },
  { orcaSessionId: 'chat-new', kind: 'chat', workspace: '主力', title: '新對話', updatedAt: 5 },
  { orcaSessionId: 'bot-group-member-1', kind: 'chat', workspace: '主力', title: '機器人座位', updatedAt: 8 },
  { orcaSessionId: 'chat-other', kind: 'chat', workspace: '別的工作區', title: '別的', updatedAt: 7 },
]

test('指定的對話還開著就送給它', () => {
  assert.deepEqual(pickChat(agents, 'chat-old', '主力'), { sessionId: 'chat-old', title: '舊對話' })
})

test('指定的對話不在了，改送同工作區最近用過的對話，不送終端機代理、機器人座位或別的工作區', () => {
  assert.deepEqual(pickChat(agents, 'gone', '主力'), { sessionId: 'chat-new', title: '新對話' })
})

test('工作區裡沒有對話就回空', () => {
  assert.equal(pickChat(agents, 'gone', '沒有這個工作區'), null)
})

test('另開新 agent 時用 Orca 預設的那一種；沒有預設用第一個，一個都沒裝就回空', () => {
  assert.equal(pickAgent([{ id: 'codex' }, { id: 'claude', default: true }]), 'claude')
  assert.equal(pickAgent([{ id: 'codex' }, { id: 'claude' }]), 'codex')
  assert.equal(pickAgent([{ default: true }, { id: '' }]), null)
  assert.equal(pickAgent([]), null)
})

test('背景程式能讀出並清掉使用者的勾選', async () => {
  const host = mockHost({ storage: { checks: { p3: true, p1: false } } })
  const worker = await mountWorker(main, { host })

  assert.deepEqual(await worker.request('checks.get'), { p3: true, p1: false })
  assert.deepEqual(await worker.request('checks.clear'), { cleared: 2 })
  assert.deepEqual(host.data().storage, { checks: {} })
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('背景程式能讀出並清掉使用者移除的項目，不動勾選', async () => {
  const host = mockHost({ storage: { checks: { p3: true }, removed: ['d8', 'w2'] } })
  const worker = await mountWorker(main, { host })

  assert.deepEqual(await worker.request('removed.get'), ['d8', 'w2'])
  assert.deepEqual(await worker.request('removed.clear'), { cleared: 2 })
  assert.deepEqual(host.data().storage, { checks: { p3: true }, removed: [] })
  assert.deepEqual(await worker.request('removed.get'), [])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('還沒移除過任何項目時讀到空的', async () => {
  const worker = await mountWorker(main, { host: mockHost() })

  assert.deepEqual(await worker.request('removed.get'), [])
  assert.deepEqual(await worker.request('removed.clear'), { cleared: 0 })
  await worker.deactivate()
})
