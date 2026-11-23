import { X, FileText, Printer, ClipboardList, Target, BookOpen } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import quiz from '../data/quiz.json'
import './StudyCourseKit.css'

// 评价量表：通用四维，适用于所有研学路线
const RUBRIC = [
  { dim: '观察记录', good: '任务卡逐项完成，记录具体、有细节', ok: '完成大部分任务，记录较笼统', weak: '记录零散或缺失' },
  { dim: '问题思考', good: '能提出有深度的问题并尝试解释', ok: '能回答思考题但较少追问', weak: '思考题未作答' },
  { dim: '资料引用', good: '能引用出处支撑自己的说法', ok: '有引用但不完整', weak: '没有引用意识' },
  { dim: '团队协作', good: '分工明确、互相补充', ok: '有合作但分工一般', weak: '各自为战' },
]

export default function StudyCourseKit({ open, onClose, route, countyName }) {
  const stops = route && Array.isArray(route.stops) ? route.stops : []
  const goals = route && Array.isArray(route.goals) ? route.goals : []
  const routeQuiz = Array.isArray(quiz) ? quiz.filter((q) => q.route === route?.id) : []
  const cn = countyName || route?.countyName || ''

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="sck-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div className="sck-sheet" role="dialog" aria-label="研学课程包"
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}>
            <div className="sck-grab" />
            <div className="sck-head">
              <div>
                <span className="sck-kicker">教师研学工具包</span>
                <h2>{route?.name || '研学路线'} · 课程包</h2>
              </div>
              <div className="sck-head-btns">
                <button className="sck-print" onClick={() => window.print()}><Printer size={14} /> 打印</button>
                <button className="sck-close" onClick={onClose} aria-label="关闭"><X size={20} /></button>
              </div>
            </div>

            {/* 卡片一：教学概览 */}
            <section className="sck-card">
              <h3><Target size={16} /> 一、研学目标与概览</h3>
              <div className="sck-meta">
                <span>适用学段：<b>{route?.grade || '小学高段 · 初中'}</b></span>
                <span>建议时长：<b>{route?.duration || '半天'}</b></span>
                <span>站点数：<b>{stops.length} 处</b></span>
              </div>
              <div className="sck-goal-desc">{route?.desc}</div>
              <ul className="sck-goals">
                {goals.map((g, i) => <li key={i}>{g}</li>)}
              </ul>
              <p className="sck-source-line">资料依据：{route?.sourceName || '本站收录条目'} · 由本站依据地方志与公开资料编写</p>
            </section>

            {/* 卡片二：任务单 */}
            <section className="sck-card">
              <h3><ClipboardList size={16} /> 二、学生任务单（打印分发）</h3>
              <div className="sck-tasklist">
                {stops.map((s) => (
                  <div className="sck-task" key={s.order}>
                    <div className="sck-task-head"><span className="sck-task-no">{s.order}</span><strong>{s.name}</strong><small>{s.minutes} 分钟</small></div>
                    <p className="sck-task-line"><b>观察：</b>{s.task}</p>
                    <p className="sck-task-line think"><b>思考：</b>{s.think}</p>
                    <div className="sck-write">我的记录：______________________________________</div>
                  </div>
                ))}
              </div>
            </section>

            {/* 卡片三：测验题（教师版含答案） */}
            {routeQuiz.length > 0 && (
              <section className="sck-card">
                <h3><BookOpen size={16} /> 三、随团测验（教师版 · 含答案）</h3>
                <ol className="sck-quiz">
                  {routeQuiz.map((q, i) => (
                    <li key={q.id}>
                      <p className="sck-q">{i + 1}. {q.q}</p>
                      <p className="sck-opts">{(Array.isArray(q.options) ? q.options : []).map((o, oi) => <span key={oi}>{String.fromCharCode(65 + oi)}. {o}</span>)}</p>
                      <p className="sck-ans">答案：{String.fromCharCode(65 + q.answer)} · {q.explain}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* 卡片四：评价量表 */}
            <section className="sck-card">
              <h3><FileText size={16} /> 四、研学评价量表</h3>
              <div className="sck-rubric">
                <div className="sck-rub-head"><span>维度</span><span>优秀</span><span>达标</span><span>待提升</span></div>
                {RUBRIC.map((r) => (
                  <div className="sck-rub-row" key={r.dim}>
                    <span><b>{r.dim}</b></span><span>{r.good}</span><span>{r.ok}</span><span>{r.weak}</span>
                  </div>
                ))}
              </div>
            </section>

            <p className="sck-foot">本工具包由本站依据公开地方志资料与已收录条目编写，供教学参考。所有站点坐标、任务与出处可在对应详情页核对；文中估算信息请勿用于正式测绘或声称实测。</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
