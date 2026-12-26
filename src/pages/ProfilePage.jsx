import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Camera, User as UserIcon, Send, LogOut, LockKeyhole,
  Bell, CalendarPlus, MapPin, BookOpen, X, ArrowRight, Clock3,
  Download, FileText, Package, Image as ImageIcon, Store, ShieldCheck,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { assetUrl, profile, social, uploadFiles, exportsApi } from '../api/client'
import { routes } from '../api/catalog'
import { BOARD_LABEL } from '../data/boards'
import counties from '../data/counties.json'
import {
  readTrip, removeFromTrip, clearTrip,
  readTripReminder, saveTripReminder, todayKey, tripReminderState,
} from '../utils/trip'
import { detailPath } from '../utils/spotDetail'
import MomentComposer from '../components/MomentComposer'
import './ProfilePage.css'

const STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  passed: { label: '已公开', cls: 'passed' },
  rejected: { label: '已驳回', cls: 'rejected' },
}

const COUNTY_NAME = Object.fromEntries(
  (Array.isArray(counties) ? counties : []).map((c) => [c.id, c.name]),
)
// 老数据里 county 可能是中文名，新方案点位存的是区县 id；两种都显示成人话
const countyLabel = (v) => {
  const s = String(v || '').trim()
  if (!s) return ''
  return /[\u4e00-\u9fa5]/.test(s) ? s : (COUNTY_NAME[s] || '')
}

const notifyTripChange = () => window.dispatchEvent(new Event('jz-trip-change'))

/** 主页顶部提醒条：有行程才会出现，点「知道了」当天不再打扰 */
function TripAlert({ trip, reminder }) {
  const state = tripReminderState(trip, reminder)
  if (state.level === 'none' || reminder.dismissedOn === todayKey()) return null
  return (
    <div className={'pf-trip-alert ' + state.level} role="status">
      <span className="pf-trip-alert-icon"><Bell size={17} /></span>
      <div className="pf-trip-alert-body">
        <strong>{state.title}</strong>
        <p>{state.text}</p>
      </div>
      <button type="button" onClick={() => saveTripReminder({ dismissedOn: todayKey() })}>
        知道了
      </button>
    </div>
  )
}

/** 我的行程：清单 + 出发提醒设置。清单存在本机，未登录也能查看 */
function TripSection({ trip, reminder }) {
  // 日期由父组件用 key 同步（提醒日期一变就重挂），不在 effect 里 setState
  const [date, setDate] = useState(reminder.date || '')
  const [confirmClear, setConfirmClear] = useState(false)

  const removeOne = (t) => { removeFromTrip(t); notifyTripChange() }
  const clearAll = () => { clearTrip(); notifyTripChange(); setConfirmClear(false) }
  const saveDate = () => {
    if (!date) return
    saveTripReminder({ date, dismissedOn: '' })
  }
  const cancelDate = () => {
    setDate('')
    saveTripReminder({ date: '', dismissedOn: '' })
  }
  const state = tripReminderState(trip, reminder)

  return (
    <section id="pf-trip" className="pv-panel pf-trip">
      <div className="pf-trip-head">
        <h3><CalendarPlus size={17} /> 我的行程 <span className="pf-trip-count">{trip.length} 站</span></h3>
        <Link to="/ai?view=plan">去做一版方案 <ArrowRight size={13} /></Link>
      </div>
      <p className="pf-trip-tip">
        {state.fresh > 0 && <span className="pf-trip-fresh">刚刚加入 {state.fresh} 站 · </span>}
        清单只存在本机浏览器，不会上传；从活化方案、智能体或点位档案加入的点位都会出现在这里。
      </p>

      {trip.length === 0 ? (
        <div className="pf-trip-empty">
          <CalendarPlus size={26} />
          <p>还没有收进任何点位</p>
          <Link to="/ai?view=plan">去生成一版活化方案 <ArrowRight size={13} /></Link>
        </div>
      ) : (
        <>
          <ol className="pf-trip-list">
            {trip.map((t, i) => {
              const key = `${t.type}-${t.id}`
              const info = [t.typeName || '点位', countyLabel(t.county)].filter(Boolean).join(' · ')
              return (
                <li key={key} className="pf-trip-item">
                  <span className="pf-trip-no">{String(i + 1).padStart(2, '0')}</span>
                  <div className="pf-trip-item-main">
                    <strong>{t.name || '未命名点位'}</strong>
                    {info && <small>{info}</small>}
                  </div>
                  <div className="pf-trip-item-ops">
                    {COUNTY_NAME[t.county] && (
                      <Link to={`/map?county=${t.county}`} title="在地图上看这个区县">
                        <MapPin size={13} /> 地图
                      </Link>
                    )}
                    <Link to={detailPath(t.type, t.id)} title="查看点位档案">
                      <BookOpen size={13} /> 档案
                    </Link>
                    <button
                      type="button"
                      className="pf-trip-remove"
                      aria-label={`把 ${t.name || '该点位'} 移出行程`}
                      title="移出行程"
                      onClick={() => removeOne(t)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>

          <div className="pf-trip-remind">
            <div className="pf-trip-remind-head">
              <Clock3 size={15} /> 出发提醒
              <span>{reminder.date ? `已设 ${reminder.date}` : '未设置'}</span>
            </div>
            <div className="pf-trip-remind-row">
              <label htmlFor="pf-trip-date">出发日期</label>
              <input
                id="pf-trip-date"
                type="date"
                value={date}
                min={todayKey()}
                onChange={(e) => setDate(e.target.value)}
              />
              <button
                type="button"
                className="pf-trip-save"
                onClick={saveDate}
                disabled={!date || date === reminder.date}
              >
                保存提醒
              </button>
              {reminder.date && (
                <button type="button" className="pf-trip-cancel" onClick={cancelDate}>取消提醒</button>
              )}
            </div>
            <p className="pf-trip-remind-note">
              {reminder.date
                ? '出发当天与前一天打开「我的」，主页顶部会提醒你；导航「我的」上的小红点是行程站数。'
                : '设好日期后不用登录也能收到主页提醒；临时改行程，随时回来改日期。'}
            </p>
          </div>

          <div className="pf-trip-foot">
            <Link to="/ai">去智能体继续加点位 <ArrowRight size={13} /></Link>
            <button
              type="button"
              className={confirmClear ? 'is-confirm' : ''}
              onClick={() => (confirmClear ? clearAll() : setConfirmClear(true))}
            >
              {confirmClear ? '再点一次确认清空' : '清空清单'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

/** 我的导出：把原先分散在研学页的三种导出入口收进个人中心，链接仍指向真实服务端接口 */
function ExportSection() {
  const list = Array.isArray(routes) ? routes : []
  return (
    <section id="pf-export" className="pv-panel pf-export">
      <div className="pf-export-head">
        <h3><Download size={17} /> 我的导出</h3>
        <span>研学手册 · 离线包 · 分享卡</span>
      </div>
      <p className="pf-export-tip">
        按研学路线导出，内容全部带出处；用时与花费为规划估算、非实测。下载走服务端真实接口，无需登录。
      </p>
      {list.length === 0 ? (
        <p className="pf-export-empty">暂无可导出的研学路线。</p>
      ) : (
        <div className="pf-export-list">
          {list.map((r) => (
            <div className="pf-export-row" key={r.id}>
              <div className="pf-export-name">
                <strong>{r.name}</strong>
                <small>{r.countyName || ''} · {r.duration || ''}</small>
              </div>
              <div className="pf-export-links">
                <a href={exportsApi.handbook(r.id)} download><FileText size={14} /> 研学手册</a>
                <a href={exportsApi.offline(r.id)} download><Package size={14} /> 离线包</a>
                <a href={exportsApi.share(r.id)} download><ImageIcon size={14} /> 分享卡</a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default function ProfilePage() {
  const { session, openEntrance, updateProfile, logout } = useAuth()
  const location = useLocation()
  const [displayName, setDisplayName] = useState('')
  const [editingName, setEditingName] = useState(false)
  const [nameErr, setNameErr] = useState('')
  const [nameSaving, setNameSaving] = useState(false)
  const [moments, setMoments] = useState([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [composer, setComposer] = useState(false)
  const [pw, setPw] = useState({ oldPassword: '', newPassword: '', confirm: '' })
  const [pwBusy, setPwBusy] = useState(false)
  const [pwErr, setPwErr] = useState('')
  const [pwMsg, setPwMsg] = useState('')
  const [trip, setTrip] = useState(() => readTrip())
  const [reminder, setReminder] = useState(() => readTripReminder())

  useEffect(() => {
    if (session) {
      setDisplayName(session.name || '')
      loadMoments()
    }
  }, [session])

  // 顶栏「导出 / 行程」用 /profile#hash 直达：路由换页后滚动到对应区块
  useEffect(() => {
    if (!location.hash) return undefined
    const id = location.hash.replace('#', '')
    const t = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 160)
    return () => clearTimeout(t)
  }, [location.hash])

  // 行程存在本机，任何页面加入 / 移除 / 改提醒都会派发事件；跨标签页用 storage 兜底
  useEffect(() => {
    const sync = () => { setTrip(readTrip()); setReminder(readTripReminder()) }
    window.addEventListener('jz-trip-change', sync)
    window.addEventListener('storage', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.removeEventListener('jz-trip-change', sync)
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', sync)
    }
  }, [])

  const loadMoments = async () => {
    setLoading(true)
    setErr('')
    try {
      const data = await social.mine()
      // 后端未启动 / token 失效时可能返回 {error:...} 而非数组，
      // 直接 .map 会让整页 React 树卸载白屏，这里做类型兜底。
      setMoments(Array.isArray(data) ? data : [])
    } catch (e) {
      setErr(e.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  if (!session) {
    return (
      <div className="pf pv">
        <TripAlert trip={trip} reminder={reminder} />
        <h2 className="pv-sec">个人中心 · 我的嘉州</h2>
        <p className="pv-sub">
          头像昵称、我的动态、账号与安全都在这里；行程清单只存在本机浏览器，未登录也能查看与提醒。
        </p>

        <div className="pf-gate pv-panel">
          <span className="pf-gate-icon"><UserIcon size={26} /></span>
          <div className="pf-gate-main">
            <h3>还没有登录</h3>
            <p>账号用于发布研学动态、查看投稿审核进度；行程清单与出发提醒只存在本机，不登录也能用。</p>
            <div className="pf-gate-ops">
              <button className="pv-btn p" onClick={openEntrance}>登录 / 注册</button>
              <span className="pf-gate-tip">忘记密码？请联系编辑部重置临时口令。</span>
            </div>
          </div>
        </div>

        <TripSection key={reminder.date || 'unset'} trip={trip} reminder={reminder} />
        <ExportSection />
      </div>
    )
  }

  const saveName = async () => {
    const v = displayName.trim()
    if (!v) {
      setNameErr('昵称不能为空')
      return
    }
    setNameSaving(true)
    setNameErr('')
    try {
      const u = await profile.update({ displayName: v })
      updateProfile(u)
      setEditingName(false)
    } catch (e) {
      setNameErr(e.message || '保存失败')
    } finally {
      setNameSaving(false)
    }
  }

  const changePassword = async () => {
    setPwErr('')
    setPwMsg('')
    if (!pw.oldPassword || !pw.newPassword) return setPwErr('请填写原密码与新密码')
    if (pw.newPassword.length < 6) return setPwErr('新密码至少 6 位')
    if (pw.newPassword !== pw.confirm) return setPwErr('两次输入的新密码不一致')
    setPwBusy(true)
    try {
      await profile.changePassword({ oldPassword: pw.oldPassword, newPassword: pw.newPassword })
      setPw({ oldPassword: '', newPassword: '', confirm: '' })
      setPwMsg('密码已修改，请牢记新密码')
    } catch (e) {
      setPwErr(e.message || '修改失败')
    } finally {
      setPwBusy(false)
    }
  }

  const onAvatar = async (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      const urls = await uploadFiles([f])
      if (urls[0]) {
        const u = await profile.update({ avatarUrl: urls[0] })
        updateProfile(u)
      }
    } catch (er) {
      setErr(er.message || '头像上传失败')
    }
    e.target.value = ''
  }

  return (
    <div className="pf pv">
      <TripAlert trip={trip} reminder={reminder} />
      <h2 className="pv-sec">个人中心 · 我的嘉州</h2>
      <p className="pv-sub">
        头像昵称、我的动态、账号与安全都在这里；行程清单只存在本机浏览器，未登录也能查看与提醒。
      </p>

      <motion.div className="pf-profile-head" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <div className="pf-avatar-box">
          {session.avatarUrl ? (
            <img className="pf-avatar" src={assetUrl(session.avatarUrl)} alt="" />
          ) : (
            <div className="pf-avatar pf-avatar-empty">
              {(session.name || '').trim().slice(0, 1) || <UserIcon size={28} />}
            </div>
          )}
          <label className="pf-avatar-edit" title="更换头像">
            <Camera size={13} />
            <input type="file" accept="image/*" hidden onChange={onAvatar} />
          </label>
        </div>

        <div className="pf-id">
          {editingName ? (
            <div className="pf-name-edit">
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={20} />
              <button onClick={saveName} disabled={nameSaving}>保存</button>
              <button
                onClick={() => {
                  setEditingName(false)
                  setDisplayName(session.name || '')
                }}
              >
                取消
              </button>
            </div>
          ) : (
            <div className="pf-name-row">
              <h3>{session.name}</h3>
              <button className="pf-edit-btn" onClick={() => setEditingName(true)}>修改昵称</button>
            </div>
          )}
          <p className="pf-username">
            {session.username ? `账号：${session.username}` : '已登录'}
            <span className="pf-id-dot">·</span>
            行程只存本机，动态审核通过后公开
          </p>
          <p className="pf-username pf-username-dim">
            手机号登录、JWT 会话、多角色权限判断；改密需验证原密码，忘记可由编辑部重置临时口令。
          </p>
          {nameErr && <p className="pf-err">{nameErr}</p>}
        </div>

        <a className="pf-head-btn" href="#pf-security">账号设置</a>
      </motion.div>

      <div className="pv-mini-grid pf-mini">
        <a className="mg" href="#pf-trip">
          <div className="i"><MapPin size={19} /></div>
          <b>我的行程</b>
          <small>{trip.length} 站</small>
        </a>
        <Link className="mg" to="/contribute">
          <div className="i"><FileText size={19} /></div>
          <b>我的投稿</b>
          <small>审核进度</small>
        </Link>
        <a className="mg" href="#pf-moments">
          <div className="i"><Send size={19} /></div>
          <b>我的动态</b>
          <small>{moments.length} 条</small>
        </a>
        <a className="mg" href="#pf-export">
          <div className="i"><Download size={19} /></div>
          <b>我的导出</b>
          <small>手册 · 离线包</small>
        </a>
        <Link className="mg" to="/shops">
          <div className="i"><Store size={19} /></div>
          <b>嘉州好店</b>
          <small>真实店铺</small>
        </Link>
        <a className="mg" href="#pf-security">
          <div className="i"><ShieldCheck size={19} /></div>
          <b>安全设置</b>
          <small>密码与登录</small>
        </a>
      </div>

      <div className="pv-two-col pf-two">
        <motion.div id="pf-security" className="pv-panel pf-security" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <h3><LockKeyhole size={17} /> 账号与安全</h3>
          <p className="pf-sec-tip">
            修改密码需验证原密码。若忘记密码，请联系编辑部由超级管理员重置临时口令，登录后在此修改。
          </p>
          <div className="pf-pw-form">
            <input
              type="password"
              value={pw.oldPassword}
              onChange={(e) => setPw((p) => ({ ...p, oldPassword: e.target.value }))}
              placeholder="原密码"
              autoComplete="off"
            />
            <input
              type="password"
              value={pw.newPassword}
              onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))}
              placeholder="新密码（至少 6 位）"
              autoComplete="off"
            />
            <input
              type="password"
              value={pw.confirm}
              onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
              placeholder="确认新密码"
              autoComplete="off"
            />
            <button className="pv-btn p" onClick={changePassword} disabled={pwBusy}>
              {pwBusy ? '提交中…' : '修改密码'}
            </button>
          </div>
          {pwErr && <p className="pf-err">{pwErr}</p>}
          {pwMsg && <p className="pf-ok">{pwMsg}</p>}
          <div className="pf-sec-foot">
            <span className="pf-sec-id">
              {session.username ? `登录账号 · ${session.username}` : '已登录'}
            </span>
            <button className="pf-logout" onClick={logout}>
              <LogOut size={14} /> 退出登录
            </button>
          </div>
        </motion.div>

        <div id="pf-moments" className="pv-panel pf-moments">
          <div className="pf-moments-head">
            <h3><Send size={17} /> 我的动态</h3>
            <button className="pv-btn p sm" onClick={() => setComposer(true)}>
              <Send size={13} /> 发动态
            </button>
          </div>

          {loading ? (
            <p className="pf-loading">加载中…</p>
          ) : err ? (
            <p className="pf-err">{err}</p>
          ) : moments.length === 0 ? (
            <div className="pf-empty">
              <p>还没有动态，记录你的第一次研学吧。</p>
            </div>
          ) : (
            <ul className="pf-moment-list">
              {moments.map((m) => {
                const st = STATUS[m.status] || STATUS.pending
                const title = (m.content || '未命名动态').replace(/\s+/g, ' ').slice(0, 18)
                return (
                  <li key={m.id} className="pf-moment">
                    <details>
                      <summary>
                        <span className="pf-moment-title">{title}{(m.content || '').length > 18 ? '…' : ''}</span>
                        <span className="pf-moment-meta">
                          <span className={'pf-badge ' + st.cls}>{st.label}</span>
                          {m.images?.length > 0 && <em>{m.images.length} 张图</em>}
                        </span>
                      </summary>
                      <div className="pf-moment-body">
                        {m.board && <span className="pf-site">#{BOARD_LABEL[m.board] || m.board}</span>}
                        {m.siteName && <span className="pf-site">@{m.siteName}</span>}
                        <p className="pf-moment-text">{m.content}</p>
                        {m.images?.length > 0 && (
                          <div className="pf-moment-imgs">
                            {m.images.map((img, i) => (
                              <img key={i} src={assetUrl(img)} alt="" />
                            ))}
                          </div>
                        )}
                        {m.status === 'rejected' && m.reviewNote && (
                          <div className="pf-reject-note">
                            <b>驳回理由：</b>
                            {m.reviewNote}
                          </div>
                        )}
                      </div>
                    </details>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="pf-moments-foot">
            <Link to="/circle">去研学圈看大家的动态 <ArrowRight size={13} /></Link>
          </div>
        </div>
      </div>

      <TripSection key={reminder.date || 'unset'} trip={trip} reminder={reminder} />

      <ExportSection />

      {composer && <MomentComposer onClose={() => setComposer(false)} onPosted={loadMoments} />}
    </div>
  )
}
