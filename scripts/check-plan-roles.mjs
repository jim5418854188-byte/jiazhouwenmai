import assert from 'node:assert/strict'
import { planStream } from '../server/src/plan-stream.mjs'
import { planRoles, localRoles, roleMessages, mergeRoleReplies, roleReport } from '../src/utils/planRoles.js'

const plan = {
  title: '嘉州观察课', brief: { text: '个人原话不发送' },
  summary: { county: '市中区', totalBudget: 40 },
  stops: ['乐山大佛景区', '苏稽古镇'].map((name, i) => ({
    time: i ? '13:00' : '09:00', minutes: 60, reason: '观察当地文化',
    spot: { name, area: '市中区', category: '景点', source: 'https://example.com/site/' + i, tags: ['文化'] },
  })),
  warnings: ['注意开放时段'],
}
const original = JSON.stringify(plan)
const drafts = localRoles(plan, planRoles)
assert.equal(new Set(drafts.map((d) => d.output)).size, 4)
assert.ok(drafts.every((d) => d.lines.length === 3 && !d.ai))
assert.equal(localRoles({ ...plan, stops: [] }, planRoles).length, 0)
const prompts = JSON.stringify(roleMessages(plan, planRoles))
assert.ok(prompts.includes('苏稽古镇') && !prompts.includes(plan.brief.text) && !prompts.includes('example.com'))
const familyPrompt = JSON.stringify(roleMessages({
  ...plan, brief: { raw: '私密原文', constraints: { company: '带家人' } },
  summary: { ...plan.summary, available: 240 },
}, planRoles))
assert.ok(familyPrompt.includes('带家人') && familyPrompt.includes('240') && !familyPrompt.includes('私密原文'))
const raw = Object.fromEntries(drafts.map((d) => [d.id, d.lines]))
const valid = mergeRoleReplies(drafts, raw, plan)
assert.ok(valid.every((d) => d.ai))
const namedPlan = { stops: [{ spot: { name: '夹江年画（木版年画）' } }] }
const namedLines = ['在夹江年画中找出墨线和套色的次序。', '画出两种套色印版，标注观察依据。', '拿自己的图与档案对比，记录一个疑问。']
const checked = (lines) => mergeRoleReplies(drafts, { teacher: lines }, namedPlan).find((r) => r.id === 'teacher').ai
assert.ok(checked(namedLines))
assert.equal(checked(namedLines.map((s) => s.replace('夹江年画', '外地博物馆'))), false)
assert.equal(checked(Array(3).fill(namedLines[0])), false)
for (const bad of [null, [], ['<a>'], ['乐山大佛景区时间改成 19:00', '活动现场记录观察线索', '交流自己的见闻并核对事实']]) {
  const mixed = mergeRoleReplies(drafts, { ...raw, teacher: bad }, plan)
  assert.equal(mixed.filter((r) => r.ai).length, 3)
  assert.equal(mixed.find((r) => r.id === 'teacher').ai, false)
}
const one = roleReport(plan, valid.slice(0, 1), '2026-12-26')
assert.ok(one.includes('文旅策划师') && !one.includes('新媒体编导'))
const full = roleReport(plan, valid, '2026-12-26')
assert.ok(valid.every((r) => full.includes(r.name) && full.includes(r.output)))
assert.ok(plan.stops.every((s) => full.includes(s.time) && full.includes(s.spot.source)))
assert.ok(full.includes('注意开放时段') && !full.includes(plan.brief.text))
assert.equal(JSON.stringify(plan), original)
const bytes = new TextEncoder().encode([
  ': ping', '', 'data: {"choices":[{"delta":{"role":"assistant"}}]}',
  'data: {"choices":[{"delta":{"content":"嘉州"}}]}',
  'data: {"choices":[{"delta":{"content":"文脉"}}]}', '', 'data: [DONE]',
].join('\r\n'))
const body = new ReadableStream({ start(controller) {
  for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
  controller.close()
} })
assert.equal(await planStream(body), '嘉州文脉')
await assert.rejects(planStream(new Response('data: {"error":"bad"}').body))
console.log('通过：四类成果、站点信息、单角色和整单导出、错误响应回退与输入最小化')
