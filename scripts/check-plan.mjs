// ============================================================
// 活化方案引擎回归自检
// 覆盖：多意图配额、时长硬约束、忌口/爬坡、赶车、预算、
//       时令（冬天不排海棠）、闭馆日（周一不排乐山文庙）
// 运行：node scripts/check-plan.mjs
// 说明：用 esbuild 把引擎打成临时 bundle 再跑，避免给项目加运行时依赖。
// ============================================================
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const out = path.join(os.tmpdir(), `jz-plan-check-${Date.now()}.mjs`)
execFileSync(
  'npx',
  ['esbuild', 'src/utils/planEngine.js', '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
  { stdio: 'inherit', shell: true },
)
const { parseBrief, buildPlan } = await import(pathToFileURL(out).href)

const run = (text, dateISO) => {
  const b = parseBrief(text, {}, { date: dateISO })
  return { brief: b, plan: buildPlan(b, { shops: [] }) }
}

const names = (plan) => plan.stops.map((s) => s.spot.name)
const kinds = (plan) => plan.stops.map((s) => s.spot.kind)
const endMin = (plan) => {
  const last = plan.stops[plan.stops.length - 1]
  if (!last) return 0
  return Number(last.start || 0) + Number(last.minutes || 0)
}

let pass = 0
let fail = 0
const check = (label, ok, detail = '') => {
  if (ok) { pass++; console.log(`  ✓ ${label}`) }
  else { fail++; console.log(`  ✗ ${label}${detail ? ' — ' + detail : ''}`) }
}

console.log('\n[1] 看景点 + 吃东西（冬）')
{
  const { plan } = run('想看看景点，也想吃点东西', '2026-12-03')
  const k = kinds(plan)
  check('至少 1 个逛/拍点位', k.includes('逛') || k.includes('拍'), k.join(','))
  check('至少 1 个吃点位', k.includes('吃'), k.join(','))
  check('无重复点位', new Set(names(plan)).size === names(plan).length)
}

console.log('\n[2] 带爸妈、别爬坡、喝跷脚牛肉')
{
  const { plan } = run('带爸妈慢一点走，别爬坡，中午想喝跷脚牛肉汤', '2026-12-03')
  const effort = plan.stops.map((s) => s.spot.effort)
  check('没有爬坡点位', !effort.includes('爬坡'), effort.join(','))
  check('排进跷脚牛肉相关', names(plan).some((n) => n.includes('跷脚')), names(plan).join(','))
}

console.log('\n[3] 下午三点半赶高铁')
{
  const { plan } = run('下午三点半要去高铁站，两个人，想吃甜的、不想排太久的队', '2026-12-03')
  check('最后一项在 15:10 前结束', endMin(plan) <= 15 * 60 + 10, `实际 ${endMin(plan)} 分`)
}

console.log('\n[4] 雨天、安静、能坐一下午')
{
  const { plan } = run('下大雨也不想泡汤，找个能坐一下午、安静翻书的地方', '2026-12-03')
  const tags = plan.stops.flatMap((s) => s.spot.tags || [])
  check('命中安静/书店/室内类', tags.includes('安静') || tags.includes('书店') || tags.includes('避晒'), tags.slice(0, 8).join(','))
}

console.log('\n[5] 学生党 100 元以内')
{
  const { plan } = run('学生党，预算一百块以内，晚上想找热闹又不贵的地方', '2026-12-03')
  check('总花费不超过 135 元', plan.summary.totalBudget <= 135, `实际 ${plan.summary.totalBudget}`)
}

console.log('\n[6] 夜宵局、越晚越好')
{
  const { plan } = run('和两个朋友夜宵局，越晚越好，最好能带宠物', '2026-12-03')
  check('含夜里时段站点', plan.stops.some((s) => s.slot === 'evening'), plan.stops.map((s) => s.slot).join(','))
}

console.log('\n[7] 非遗手作、把成品带回去')
{
  const { plan } = run('想做一次非遗手作，把成品带回去，顺便吃碗豆腐脑', '2026-12-03')
  const tags = plan.stops.flatMap((s) => s.spot.tags || [])
  check('命中手作/非遗体验', tags.includes('手作') || tags.includes('非遗') || names(plan).some((n) => /纸|年画|草龙|扎染|手作/.test(n)), names(plan).join(','))
}

console.log('\n[8] 冬天想看海棠（应避开并把原因写进提示）')
{
  const { plan } = run('就想看海棠花，其他随便', '2026-12-03')
  check('未排嘉州绿心公园', !names(plan).includes('嘉州绿心公园'), names(plan).join(','))
  check('提示里说明不在花期', plan.warnings.some((w) => /不在花期|花期/.test(w)), plan.warnings.slice(0, 2).join(' / '))
}

console.log('\n[9] 周一去文庙（乐山文庙周一闭馆）')
{
  const { plan } = run('想去乐山文庙看看古建', '2026-12-07')
  check('未在周一排乐山文庙', !names(plan).includes('乐山文庙'), names(plan).join(','))
}

console.log('\n[10] 空输入也能出方案')
{
  const { plan } = run('', '2026-12-03')
  check('至少 2 站', plan.stops.length >= 2, `${plan.stops.length} 站`)
  check('有标题', !!plan.title)
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败\n`)
process.exit(fail ? 1 : 0)
