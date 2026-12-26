import { Link } from 'react-router-dom'

export default function SectionHeader({ title, count, views }) {
  return (
    <div className="pv-section-head">
      <h2 className="pv-sec">{title}{count != null && <small>{count} 条真实条目</small>}</h2>
      <nav aria-label={title + '功能'}>
        {views.map(({ to, label, icon: Icon, active }) => (
          <Link key={label} to={to} aria-current={active ? 'page' : undefined}>
            <Icon size={16} aria-hidden="true" />{label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
