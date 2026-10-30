import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ChevronRight, ArrowDown, MapPin, CalendarDays, Quote } from 'lucide-react'
import './Fengwu.css'

// mode: photo=整图卡片 / cut=抠图透明底 / blur=整图虚化
const chapters = [
  {
    id: 'buddha',
    no: '壹',
    image: '/images/buddha_raw.jpg',
    mode: 'photo',
    tag: '世界文化与自然双重遗产',
    title: '乐山大佛',
    subtitle: '凌云西岸，弥勒临江',
    era: '唐开元元年（713）— 贞元十九年（803）',
    location: '乐山市市中区 · 凌云山栖鸾峰',
    paras: [
      '乐山大佛雄踞岷江、青衣江、大渡河三江汇流之处，为唐代摩崖石刻弥勒坐像。唐开元元年（713年），贵州籍僧人海通和尚见凌云山下江水汹涌、舟楫常毁，发愿凿佛以镇水势，募化钱财、历经艰辛。海通圆寂后工程一度中断，后由剑南西川节度使章仇兼琼、韦皋相继主持，朝廷一度赐麻盐税款以助其役，断续约九十年，至贞元十九年（803年）方告完工。',
      '佛像通高71米，头高14.7米、头宽10米，耳长7米，肩宽24米，脚背宽8.5米，脚面可围坐百人以上，是世界现存最大的石刻弥勒佛像。佛身螺髻、五官、衣纹皆依山而凿，体内暗藏一套巧妙的排水系统——头部、衣领、胸背处的沟槽与洞穴将雨水顺势导出，使其历经千年风雨而不毁。佛像之外原建有十三层重檐的"大像阁"覆护，宋代称天宁阁，明末毁于兵燹，今仅存梁柱孔眼。',
      '1996年12月，乐山大佛与峨眉山共同被联合国教科文组织列入世界文化与自然双重遗产名录。大佛所在的凌云山、乌尤山一带，还聚集着乌尤寺、麻浩崖墓、凌云寺、灵宝塔等古迹，构成"山水相依、佛城一体"的独特格局。',
    ],
    data: [
      { k: '通高', v: '71 米' },
      { k: '头高', v: '14.7 米' },
      { k: '耳长', v: '7 米' },
      { k: '历时', v: '约 90 年' },
    ],
    related: ['麻浩崖墓', '凌云寺', '乌尤寺', '灵宝塔'],
    to: '/detail/relics/leshan-buddha',
  },
  {
    id: 'train',
    no: '贰',
    // 原抠图透明底 train_cut.png 已不存于 public/images，改用整图呈现
    image: '/images/train_raw.jpg',
    mode: 'photo',
    tag: '工业革命活化石',
    title: '嘉阳小火车',
    subtitle: '窄轨穿云，白烟入画',
    era: '1958 年动工，1959 年通车至今',
    location: '乐山市犍为县 · 芭沟镇至黄村井',
    paras: [
      '嘉阳小火车运行于犍为县西北部的芭石窄轨铁路，其前身可追溯至抗战时期内迁的嘉阳煤矿。1958年为解决芭蕉沟矿区煤炭外运与职工通勤，工人们在崇山峻岭间开凿出这条铁路，1959年7月通车。铁路全长19.8公里，轨距仅762毫米，不足标准轨距（1435毫米）的一半，全线采用蒸汽机车牵引，是名副其实的"小火车"。',
      '这条铁路全线穿越6座隧道、109道弯，最高与最低处落差达238米，最大坡度超过千分之三十六，在陡峭的山势间呈"之"字形盘旋而上，其坡度与弯曲度在世界铁路史上都属罕见。喷着白烟的黑色蒸汽机车穿行于油菜花田、桫椤峡谷与隧道之间，蜜蜂岩的"人"字形掉头、段家湾的弯道花海、亮水沱的彩虹蒸汽，都是沿线经典画面。',
      '嘉阳小火车是目前全世界唯一仍在正常运营的窄轨蒸汽客运小火车，被誉为"工业革命的活化石""原生态的工业革命景观"。沿途还保留着可下井体验的黄村井观光矿井、苏式与英式建筑并存的芭蕉沟古镇。2018年，嘉阳煤矿老矿区（含芭石铁路）入选首批中国工业遗产保护名录。',
    ],
    data: [
      { k: '全长', v: '19.8 公里' },
      { k: '轨距', v: '762 毫米' },
      { k: '弯道', v: '109 道' },
      { k: '落差', v: '238 米' },
    ],
    related: ['黄村井矿井', '芭蕉沟古镇', '桫椤湖', '段家湾'],
    to: '/detail/relics/jiayang-train',
  },
  {
    id: 'yizu',
    no: '叁',
    image: '/images/yizu_raw.jpg',
    mode: 'blur',
    tag: '小凉山文化生态保护实验区',
    title: '小凉山彝族风情',
    subtitle: '火把照夜，银饰生辉',
    era: '峨边、马边两个彝族自治县',
    location: '乐山市南部 · 峨边彝族自治县、马边彝族自治县',
    paras: [
      '乐山南部的峨边彝族自治县、马边彝族自治县，地处小凉山腹地，与凉山彝族自治州山水相连，是官方设立的"小凉山（乐山）文化生态保护实验区"核心区域。这里群山叠翠、沟壑纵横，黑竹沟的原始森林、高山草甸与彝族村寨交织，孕育出独特而浓郁的彝族风情。',
      '彝族节庆热烈而庄重。每年农历六月二十四前后的火把节，是彝族最盛大的节日，人们点燃火把巡游田间、斗牛赛马、摔跤选美、欢跳达体舞，以火驱邪、祈求丰年；农历十月的彝族年（库施），家家户户杀年猪、祭祖灵、走亲访友。此外，彝族婚嫁、丧葬、祭祀等礼仪也保留着完整的传统仪轨。',
      '彝族服饰以黑、红、黄三色为尊，黑色象征庄重、红色代表勇敢、黄色寓意美丽。女子盛装头戴绣帕、缀满银饰，胸前悬挂银领牌、银须片，行走间叮当作响；男子身披羊毛织就的"察尔瓦"披毡。月琴弹唱、口弦传情、彝族刺绣、银饰打制、漆器彩绘等技艺代代相传，共同构成山水之外最热烈的民族色彩。',
    ],
    data: [
      { k: '核心县', v: '峨边 · 马边' },
      { k: '火把节', v: '农历六月廿四' },
      { k: '彝族年', v: '农历十月' },
      { k: '服色', v: '黑 · 红 · 黄' },
    ],
    related: ['黑竹沟', '彝族刺绣', '彝族银饰', '月琴'],
    to: '/county/mabian',
  },
]

// 三章之外的更多景点（图片均为本地，介绍据地方志 / 官方资料）
const moreSpots = [
  {
    id: 'qianwei-wenmiao', type: 'relics', image: '/images/wenmiao.jpg',
    name: '犍为文庙', tag: '全国重点文物保护单位',
    desc: '始建于北宋，规模居全国文庙第四、四川第一，九大部分对称布局，常年举行祭孔祈福与成人礼。',
  },
  {
    id: 'luocheng-town', type: 'relics', image: '/images/luocheng.jpg',
    name: '罗城古镇', tag: '国家AAAA级景区',
    desc: '明末始建于山顶，船形街俯瞰如"云中一把梭"，被联合国官员称为"中国的诺亚方舟"。',
  },
  {
    id: 'jiajiang-zhuzhi', type: 'heritage', image: '/images/zhuzhi.jpg',
    name: '夹江竹纸', tag: '国家级非物质文化遗产',
    desc: '始于唐代、康乾为贡纸，张大千两度优化工艺，夹江书画纸产量约占全国七成，"中国书画纸之乡"。',
  },
  {
    id: 'jiajiang-nianhua', type: 'heritage', image: '/images/nianhua.jpg',
    name: '夹江年画', tag: '国家级非物质文化遗产',
    desc: '明代中叶兴起，四川三大年画之一，木版套色印制，"黄丹门神"最受欢迎，色彩艳丽久不褪色。',
  },
  {
    id: 'muchuan-caolong', type: 'heritage', image: '/images/caolong.jpg',
    name: '沐川草龙', tag: '国家级非物质文化遗产',
    desc: '精选稻草编扎，2003年以200.8米获吉尼斯世界纪录，舞龙祈愿风调雨顺、五谷丰登。',
  },
  {
    id: 'emei-mountain', type: 'relics', image: '/images/emeishan.jpg',
    name: '峨眉山', tag: '世界文化与自然双重遗产',
    desc: '中国四大佛教名山、普贤菩萨道场，东汉建寺，金顶云海、日出佛光，1996年列入世界双遗产。',
  },
  {
    id: 'jinkou-canyon', type: 'relics', image: '/images/jinkou.jpg',
    name: '金口大峡谷', tag: '国家地质公园',
    desc: '谷深2646米，比美国科罗拉多大峡谷还深，中国最美十大峡谷之一，成昆铁路穿峡而过。',
  },
  {
    id: 'qianfoyan', type: 'relics', image: '/images/qianfoyan.jpg',
    name: '夹江千佛岩', tag: '全国重点文物保护单位',
    desc: '青衣江畔摩崖造像石刻群，与世界灌溉工程遗产东风堰相邻，为夹江"四张名片"之一。',
  },
  {
    id: 'guomruo-former', type: 'relics', image: '/images/guomoruo.jpg',
    name: '郭沫若故居', tag: '全国重点文物保护单位',
    desc: '位于沙湾，清嘉庆年间建，四进三井、36间房，是郭沫若诞生与少年生活之地，启功题匾。',
  },
  {
    id: 'heizhugou', type: 'relics', image: '/images/heizhugou.jpg',
    name: '黑竹沟', tag: '国家级森林公园',
    desc: '峨边小凉山腹地，北纬30°，原始森林、高山草甸、杜鹃花海与彝族村寨交织，十里不同天。',
  },
]

export default function Fengwu() {
  return (
    <div className="fengwu">
      {/* 页首引子 */}
      <section className="fw-intro">
        <div className="container">
          <motion.p className="fw-kicker"
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            山水有形 · 风物留名
          </motion.p>
          <motion.h1 className="fw-h1"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1 }}
          >
            嘉州风物志
          </motion.h1>
          <motion.div className="title-ornament"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
          >
            <span>三章风物，一卷嘉州</span>
          </motion.div>
          <motion.p className="fw-lead"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4, duration: 0.7 }}
          >
            佛是一座山，火车穿云过，彝家灯火明。
            滚动长卷，走进乐山最具代表性的三幅山水人文。
          </motion.p>
          <motion.div className="fw-scroll"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}
          >
            <ArrowDown size={17} />
          </motion.div>
        </div>
      </section>

      {/* 三章 */}
      {chapters.map((c) => {
        return (
          <section key={c.id} className="fw-chapter">
            <div className="container fw-chapter-inner">
              {/* 图片 */}
              <motion.div
                className="fw-figure"
                initial={{ opacity: 0, x: -70 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              >
                {c.mode === 'cut' && <span className="fw-halo" />}
                {c.mode === 'blur' && <img className="fw-blur-bg" src={c.image} alt="" />}
                <motion.img
                  src={c.image}
                  alt={c.title}
                  className={
                    c.mode === 'photo' ? 'fw-photo'
                    : c.mode === 'cut' ? 'fw-cut'
                    : 'fw-blur-front'
                  }
                  animate={c.mode === 'cut' ? {
                    y: [0, -12, 0],
                    transition: { duration: 6, repeat: Infinity, ease: 'easeInOut' },
                  } : {}}
                />
                <span className="fw-no">{c.no}</span>
              </motion.div>

              {/* 文字框 */}
              <motion.article
                className="fw-panel"
                initial={{ opacity: 0, y: 36 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.8, delay: 0.12, ease: 'easeOut' }}
              >
                <div className="fw-panel-scroll">
                <span className="seal fw-tag">{c.tag}</span>
                <h2 className="fw-title">{c.title}</h2>
                <p className="fw-subtitle">
                  <Quote size={14} className="fw-quote-icon" /> {c.subtitle}
                </p>

                <div className="fw-meta">
                  <span><CalendarDays size={14} /> {c.era}</span>
                  <span><MapPin size={14} /> {c.location}</span>
                </div>

                <div className="fw-paras">
                  {c.paras.map((p, pi) => <p key={pi}>{p}</p>)}
                </div>

                <div className="fw-data">
                  {c.data.map(d => (
                    <div key={d.k} className="fw-data-item">
                      <span className="fw-data-v">{d.v}</span>
                      <span className="fw-data-k">{d.k}</span>
                    </div>
                  ))}
                </div>

                <div className="fw-related">
                  <span className="fw-related-label">相关：</span>
                  {c.related.map(r => <span key={r} className="fw-related-tag">{r}</span>)}
                </div>

                <Link to={c.to} className="fw-link">
                  进入详细档案 <ChevronRight size={15} />
                </Link>
                </div>
              </motion.article>
            </div>
          </section>
        )
      })}

      {/* 查看更多：三章之外的景点 */}
      <section className="fw-more">
        <div className="container">
          <motion.div className="fw-more-head"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2>三章之外，更有满城文脉</h2>
            <p>文物古迹、非遗民俗、千年通史，点击卡片进入详细档案。</p>
          </motion.div>

          <div className="fw-more-grid">
            {moreSpots.map((s, i) => (
              <motion.div key={s.id}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: (i % 4) * 0.07 }}
              >
                <Link to={`/detail/${s.type}/${s.id}`} className="fw-more-card">
                  <div className="fw-more-img">
                    <img src={s.image} alt={s.name} loading="lazy" />
                  </div>
                  <div className="fw-more-body">
                    <span className="fw-more-tag">{s.tag}</span>
                    <h3>{s.name}</h3>
                    <p>{s.desc}</p>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>

          <motion.div className="fw-more-foot"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <Link to="/map" className="fw-more-btn">
              进入乐山文化地图 <ChevronRight size={17} />
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
