# -*- coding: utf-8 -*-
"""
软著材料生成器（第 2、3 项）：基于第一份生成器 softcopy_materials.py 的排版与打印能力。

产出（桌面，各一个文件夹）：
  01 需求规格说明书 / 02 设计说明书 / 03 用户操作手册 / 05 原创承诺  PDF + DOCX
  04 源程序鉴别材料 60 页 PDF（前 30 页 + 后 30 页，每页 50 行）
  06 提交须知与开发过程证据 TXT、源程序-生成说明.txt、可编辑源文件/*.md、界面截图/

用法：python scripts/softcopy_materials_2_3.py
依赖：Edge 命令行 --headless --print-to-pdf
"""
import datetime
import hashlib
import html
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import softcopy_materials as base  # noqa: E402  复用清洗/排版/打印能力

ROOT = base.ROOT
DESKTOP = base.DESKTOP
BUILD = os.path.join(os.path.expanduser('~'), 'AppData', 'Local', 'Temp', 'jz-softcopy-23-html')
STAMP = datetime.date.today().strftime('%Y%m%d')
SHOTS_Q = 'C:/Users/Public/jz-shots-02'
SHOTS_G = 'C:/Users/Public/jz-shots-03'
SECRET = base.SECRET
BAD_LINE = base.BAD_LINE


def item(rel, start=None, end=None):
    return (rel, start, end)


CONFIGS = [
    {
        'key': 'q',
        'name': '基于多角色检索增强的地方文化智能问答系统 V1.0',
        'folder': '基于多角色检索增强的地方文化智能问答系统 V1.0-软著申请材料-' + STAMP,
        'docs': os.path.join(ROOT, 'docs', '软著02'),
        'shots': SHOTS_Q,
        'shot_count': 10,
        'front': [item('src/utils/knowledge.js'), item('src/utils/agents.js'), item('src/utils/llm.js')],
        'back': [item('src/components/AIWidget.jsx'), item('src/pages/AIPage.jsx'),
                 item('src/pages/SearchPage.jsx'), item('src/api/client.js')],
        'front_pref': ['src/pages/AIPage.css', 'src/pages/SearchPage.css',
                       'src/components/AIWidget.css', 'src/utils/imageCompress.js',
                       'src/api/catalog.js', 'src/App.jsx'],
        'back_pref': ['src/pages/DetailPage.jsx', 'src/pages/Home.jsx',
                      'src/components/Layout.jsx', 'src/context/AuthContext.jsx'],
        'diff': '② 提问 → 8 类检索 → 角色 prompt 组装 → 大模型生成 → 出处回显；'
                'bigram 匹配；refreshCommunityDocs() 预热共建条目；无 key 降级',
        'srcfiles': 'src/utils/knowledge.js、agents.js、llm.js；src/components/AIWidget.jsx；'
                    'src/pages/AIPage.jsx、SearchPage.jsx；src/api/client.js',
    },
    {
        'key': 'g',
        'name': '面向乡土研学的文化众包共建与内容审核管理平台 V1.0',
        'folder': '面向乡土研学的文化众包共建与内容审核管理平台 V1.0-软著申请材料-' + STAMP,
        'docs': os.path.join(ROOT, 'docs', '软著03'),
        'shots': SHOTS_G,
        'shot_count': 12,
        'front': [item('server/prisma/schema.prisma'), item('server/src/middleware/auth.js'),
                  item('server/src/index.js', 1, 463)],
        'back': [item('server/src/index.js', 464, 1271), item('src/pages/ContributePage.jsx'),
                 item('src/pages/ReviewPage.jsx'), item('src/components/MomentReview.jsx'),
                 item('src/components/GovernanceReview.jsx'), item('src/pages/CirclePage.jsx'),
                 item('src/pages/ProfilePage.jsx'), item('src/pages/AdminPage.jsx')],
        'front_pref': ['server/src/load-env.js', 'src/api/client.js', 'src/context/AuthContext.jsx',
                       'src/App.jsx', 'src/components/Layout.jsx'],
        'back_pref': ['src/pages/ProfilePage.jsx', 'src/pages/AdminPage.jsx',
                      'src/components/MomentReview.css', 'src/pages/CirclePage.css'],
        'diff': '③ 线索投稿 → 管理员编辑 draft → 通过入库 cm-* → 检索纳入 / 撤销移出；'
                '动态发布 → 审核 → 研学圈公开 → 评论点赞举报；驳回理由回流',
        'srcfiles': 'server/prisma/schema.prisma、server/src/middleware/auth.js、'
                    'server/src/index.js（前段与后端审核/动态/导出段）、ContributePage、ReviewPage、'
                    'MomentReview、GovernanceReview、CirclePage、ProfilePage、AdminPage',
    },
]


# ---------------------------------------------------------------- 源程序 PDF
def read_raw(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8', errors='replace') as f:
        return f.read().replace('\r\n', '\n').split('\n')


def lines_for(it):
    rel, start, end = it
    raw = read_raw(rel)
    if start is not None or end is not None:
        seg = raw[(start or 1) - 1:end]
        marker = '// ===== 文件：%s[L%d-L%d] =====' % (rel, start or 1, end or len(raw))
    else:
        seg = raw
        marker = '// ===== 文件：%s =====' % rel
    out = [('MARK', marker)]
    for ln in seg:
        ln = ln.rstrip()
        if not ln.strip() or BAD_LINE.search(ln):
            continue
        for s in base.wrap(ln):
            out.append(('CODE', s))
    return out


def flatten(parts):
    return [x for p in parts for x in p]


def compose(spec_items, filler_lines, budget, cursor):
    """返回 (3000 行中的一段, 新的 filler 游标)。指定模块超额时按等额配额保证每个都出现。"""
    spec = [lines_for(i) for i in spec_items]
    total = sum(len(x) for x in spec)
    if total >= budget:
        q = budget // len(spec)
        parts = [x[:q] for x in spec]
        left = budget - sum(len(p) for p in parts)
        for i, x in enumerate(spec):
            if left <= 0:
                break
            rest = x[len(parts[i]):]
            take = min(left, len(rest))
            parts[i] = parts[i] + rest[:take]
            left -= take
        out = flatten(parts)
        if left > 0:
            out += filler_lines[cursor:cursor + left]
            cursor += left
        return out, cursor
    out = flatten(spec) + filler_lines[cursor:cursor + budget - total]
    cursor += budget - total
    return out[:budget], cursor


def build_source(cfg):
    all_files = base.collect_files()
    used_rel = {i[0] for i in cfg['front'] + cfg['back']}

    def filler_for(pref):
        picked = [f for f in pref if f in all_files and f not in used_rel]
        picked += [f for f in all_files if f not in used_rel and f not in picked]
        return picked, flatten([lines_for(item(f)) for f in picked])

    front_files, front_filler = filler_for(cfg['front_pref'])
    _, back_filler = filler_for(cfg['back_pref'])
    filler_files = front_files

    front, _ = compose(cfg['front'], front_filler, 1500, 0)
    back, _ = compose(cfg['back'], back_filler, 1500, 0)
    assert len(front) == 1500 and len(back) == 1500, (len(front), len(back))
    all_lines = front + back
    joined = '\n'.join(t for _, t in all_lines)
    assert not SECRET.search(joined), '源程序含敏感串，已中止'
    pages = [all_lines[i:i + 50] for i in range(0, 3000, 50)]
    assert len(pages) == 60

    css = """
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    html,body { margin:0; padding:0; }
    .page { width:210mm; height:296.4mm; position:relative; overflow:hidden;
            padding:13mm 11mm 10mm; page-break-after:always; page-break-inside:avoid; }
    .page:last-child { page-break-after:auto; }
    .hdr { position:absolute; top:5mm; left:11mm; right:11mm;
           display:flex; justify-content:space-between; align-items:baseline;
           font:8pt "Microsoft YaHei",sans-serif; color:#222;
           border-bottom:0.5pt solid #777; padding-bottom:1.6mm; }
    .hdr .pg { white-space:nowrap; }
    .code { margin-top:7mm; font-family:Consolas,"Microsoft YaHei",monospace;
            font-size:8.6pt; line-height:13.2pt; }
    .line { height:13.2pt; line-height:13.2pt; overflow:hidden; white-space:pre; }
    .mark { color:#333; font-weight:bold; }
    .ftr { position:absolute; bottom:4.5mm; left:11mm; right:11mm;
           font:7.5pt "Microsoft YaHei",sans-serif; color:#666;
           border-top:0.4pt solid #bbb; padding-top:1.2mm;
           display:flex; justify-content:space-between; }
    """
    chunks = ['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
              '<title>源程序鉴别材料</title><style>', css, '</style></head><body>']
    for i, page in enumerate(pages, 1):
        chunks.append('<div class="page">')
        chunks.append('<div class="hdr"><span>' + html.escape(cfg['name']) +
                      '　源程序鉴别材料</span><span class="pg">第 %d 页 / 共 60 页</span></div>' % i)
        line_html = ''.join(
            '<div class="line"%s>%s</div>' % (
                ' class="mark"' if kind == 'MARK' else '', html.escape(text))
            for kind, text in page)
        chunks.append('<div class="code">' + line_html + '</div>')
        seg = '前 30 页' if i <= 30 else '后 30 页'
        chunks.append('<div class="ftr"><span>计算机软件著作权登记 · 源程序鉴别材料</span>' +
                      '<span>%s · 每页 50 行</span></div>' % seg)
        chunks.append('</div>')
    chunks.append('</body></html>')
    source_html = '\n'.join(chunks)

    master = hashlib.sha256('\n'.join(
        '%s:%s' % (f, hashlib.sha256(open(os.path.join(ROOT, f), 'rb').read()).hexdigest())
        for f in all_files).encode()).hexdigest()
    front_names = ['%s%s' % (i[0], '（第 %d—%d 行）' % (i[1], i[2]) if i[1] else '')
                   for i in cfg['front']]
    back_names = ['%s%s' % (i[0], '（第 %d—%d 行）' % (i[1], i[2]) if i[1] else '')
                  for i in cfg['back']]
    note = [
        cfg['name'] + '　源程序鉴别材料 · 生成说明',
        '-' * 68,
        '生成时间：' + datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
        '纳入源码文件：%d 个（清洗后物理行按每页 50 行计）' % len(all_files),
        '本次提交：60 页（前 30 页 + 后 30 页），每页 50 行，行内无空行。',
        '页眉：软件全称与版本号；右上角：连续页码 第 X 页 / 共 60 页。',
        '',
        '【前 30 页选材顺序（优先）】',
    ] + ['  ' + x for x in front_names] + [
        '  指定模块不足 1500 行时，按同源工程内相邻模块顺序补足：' + ', '.join(filler_files[:8]) + ' …',
        '',
        '【后 30 页选材顺序（优先）】',
    ] + ['  ' + x for x in back_names] + [
        '  指定模块合计超过 1500 行时，按等额配额保留每个模块的起始段，保证全部模块均出现。',
        '',
        '【选材依据】',
        '  ' + cfg['srcfiles'],
        '  差异化流程：' + cfg['diff'],
        '',
        '【清洗规则】',
        '  1. 删除纯空行（非代码空行）；',
        '  2. 删除 Copyright / © / All rights reserved / @author / SPDX / License 等他人版权声明行；',
        '  3. 不含无关姓名、公司名；含初始化口令、超管账号、部署凭据的脚本整份排除；',
        '  4. 超长行按等宽字符宽度软折行显示，内容不删减、不截断；',
        '  5. 文件分隔标记以注释形式插入；index.js 按前段 / 后端接口段拆分，两段不重叠。',
        '',
        '【未纳入正文的文件（仅计存证）】',
    ] + ['  ' + f for f in sorted(base.EXCLUDE)] + [
        '',
        '源码汇总 SHA-256（全部纳入文件）：' + master,
        '完整源码与逐文件哈希：docs/代码存证-2026-11-06.md',
        '',
        '说明：受理材料按前后各 30 页节选属通行做法；本材料按受理清单指定模块顺序组织，',
        '页码连续编号 1—60。全部源码、设计文档、需求记录与 git 提交历史均留存备查。',
    ]
    return source_html, '\n'.join(note), all_files


# ---------------------------------------------------------------- 流程图
def disp_width(s):
    return base.disp_width(s)


def wrap_text(s, units):
    lines, cur, w = [], '', 0
    for ch in s:
        cw = 2 if ord(ch) > 0x2E80 else 1
        if w + cw > units and cur:
            lines.append(cur)
            cur, w = '', 0
        cur += ch
        w += cw
    if cur:
        lines.append(cur)
    return lines[:2]


def flow_svg(text, seq):
    lines = [x for x in text.split('\n') if x.strip()]
    caption = lines[0].split(':', 1)[1].strip() if lines and lines[0].startswith('FLOW:') else '流程说明'
    rows = [[c.strip() for c in ln.split('|') if c.strip()] for ln in lines[1:]]
    rows = [r for r in rows if r]
    W, M, GAP, BH, VG = 680.0, 10.0, 26.0, 46.0, 30.0
    y = 12.0
    svg = ['<svg viewBox="0 0 %d %d" width="100%%" xmlns="http://www.w3.org/2000/svg" '
           'style="display:block">' % (W, 12 + len(rows) * (BH + VG) + 6)]
    svg.append('<defs><marker id="ah%d" markerWidth="8" markerHeight="8" refX="7" refY="3" '
               'orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#8a7c68"/></marker></defs>' % seq)
    centers = []
    for ri, row in enumerate(rows):
        n = len(row)
        bw = (W - 2 * M - (n - 1) * GAP) / n
        branch = row[0].startswith('分支')
        fill = '#fbe9e2' if branch else ('#eef2f7' if ri == 0 and '架构' in caption else '#f7f3ed')
        stroke = '#c98b6b' if branch else '#b3a48a'
        xs = []
        for ci, cell in enumerate(row):
            x = M + ci * (bw + GAP)
            xs.append((x, x + bw))
            svg.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="6" '
                       'fill="%s" stroke="%s" stroke-width="1"/>' % (x, y, bw, BH, fill, stroke))
            txt = cell[2:].strip() if cell.startswith('分支') else cell
            segs = wrap_text(txt, max(8, int(bw / 6.0)))
            ty = y + (BH - (len(segs) - 1) * 13) / 2 + 4
            svg.append('<text x="%.1f" y="%.1f" text-anchor="middle" font-size="10.5" '
                       'fill="#252525" font-family="Microsoft YaHei,sans-serif">' %
                       (x + bw / 2, ty))
            for k, seg in enumerate(segs):
                svg.append('<tspan x="%.1f" dy="%s">%s</tspan>' %
                           (x + bw / 2, '0' if k == 0 else '13', html.escape(seg)))
            svg.append('</text>')
            if ci < n - 1:
                ax0, ax1 = x + bw + 4, x + bw + GAP - 6
                ay = y + BH / 2
                svg.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" '
                           'stroke="#8a7c68" stroke-width="1.4" marker-end="url(#ah%d)"/>' %
                           (ax0, ay, ax1, ay, seq))
        centers.append((xs[0][0] + xs[-1][1]) / 2)
        if ri < len(rows) - 1:
            ay0, ay1 = y + BH + 4, y + BH + VG - 4
            svg.append('<line x1="340" y1="%.1f" x2="340" y2="%.1f" '
                       'stroke="#8a7c68" stroke-width="1.4" marker-end="url(#ah%d)"/>' %
                       (ay0, ay1, seq))
        y += BH + VG
    svg.append('</svg>')
    return ('<div class="flowbox"><div class="flow-cap">流程图 %d｜%s</div>%s</div>' %
            (seq, html.escape(caption), ''.join(svg)))


def flow_for_docx(md):
    def repl(m):
        body = m.group(1)
        lines = [x for x in body.split('\n') if x.strip()]
        cap = lines[0].split(':', 1)[1].strip() if lines and lines[0].startswith('FLOW:') else '流程说明'
        out = ['【流程图：%s】' % cap]
        for i, ln in enumerate(lines[1:], 1):
            cells = [c.strip() for c in ln.split('|') if c.strip()]
            out.append('  %d) %s' % (i, '  →  '.join(cells)))
        return '```\n' + '\n'.join(out) + '\n```'
    return re.sub(r'```flow\n(.*?)\n```', repl, md, flags=re.S)


def md_to_html(md, title, draft_note=True):
    b = base.parse_md(md)
    css = """
    @page { size: A4; margin: 17mm 16mm 16mm; }
    body { font-family:"Microsoft YaHei","SimSun",sans-serif; font-size:10.5pt;
           line-height:1.75; color:#1b1b1b; }
    h1 { font-size:19pt; text-align:center; letter-spacing:1pt; margin:0 0 10pt; break-after:avoid; }
    h2 { font-size:13.5pt; margin:16pt 0 7pt; padding-bottom:3pt;
         border-bottom:0.8pt solid #8a8a8a; break-after:avoid; }
    h3 { font-size:11.5pt; margin:11pt 0 5pt; break-after:avoid; }
    h4 { font-size:10.5pt; margin:9pt 0 4pt; break-after:avoid; }
    p { margin:0 0 6pt; text-align:left; }
    ul { margin:3pt 0 8pt; padding-left:20pt; }
    li { margin:2pt 0; }
    table { border-collapse:collapse; width:100%; font-size:9pt; margin:6pt 0 10pt; break-inside:auto; }
    th,td { border:0.6pt solid #8b8b8b; padding:3.5pt 5pt; vertical-align:top; }
    th { background:#f0ece6; font-weight:bold; }
    tr { break-inside:avoid; }
    blockquote { border-left:2.5pt solid #8a3324; background:#faf6f1;
                 padding:6pt 10pt; margin:8pt 0; break-inside:avoid; }
    pre { font-family:Consolas,"Microsoft YaHei",monospace; font-size:8.2pt;
          line-height:1.45; background:#f4f4f4; border:0.5pt solid #ddd;
          padding:7pt 9pt; white-space:pre-wrap; break-inside:avoid; }
    code { font-family:Consolas,monospace; font-size:9pt; background:#f2f2f2; padding:0 2pt; }
    hr { border:none; border-top:0.6pt solid #ccc; margin:10pt 0; }
    .draft { border:0.8pt solid #8a3324; background:#fff8f3; color:#7a2e20;
             font-size:9pt; padding:6pt 9pt; margin:0 0 12pt; break-inside:avoid; }
    .flowbox { border:0.6pt solid #c9bda8; background:#fdfbf7; padding:8pt 10pt 4pt;
               margin:8pt 0 12pt; break-inside:avoid; }
    .flow-cap { font-size:9.5pt; font-weight:bold; color:#5a4530; margin-bottom:4pt; }
    """
    out = ['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
           '<title>' + html.escape(title) + '</title><style>', css,
           '</style></head><body>']
    if draft_note:
        out.append('<div class="draft">内部整理稿：本文件为辅助起草材料，'
                   '依 2026 年审查口径，AI 辅助生成的文档不可原样作为原创材料提交。'
                   '请由著作权人逐段人工审校、改写并补充本人开发细节后定稿；'
                   '定稿时可删除本提示框。</div>')
    seq = 0
    for kind, val in b:
        if kind in ('h1', 'h2', 'h3', 'h4'):
            out.append('<%s>%s</%s>' % (kind, html.escape(val, quote=False), kind))
        elif kind == 'p':
            out.append('<p>' + base.render_inline(val) + '</p>')
        elif kind == 'ul':
            out.append('<ul>' + ''.join('<li>' + base.render_inline(x) + '</li>' for x in val) + '</ul>')
        elif kind == 'quote':
            out.append('<blockquote>' + base.render_inline(val) + '</blockquote>')
        elif kind == 'code':
            if val.lstrip().startswith('FLOW:'):
                seq += 1
                out.append(flow_svg(val, seq))
            else:
                out.append('<pre>' + html.escape(val, quote=False) + '</pre>')
        elif kind == 'hr':
            out.append('<hr>')
        elif kind == 'table':
            head, rows = val
            out.append('<table><thead><tr>' + ''.join(
                '<th>' + base.render_inline(c) + '</th>' for c in head) + '</tr></thead><tbody>')
            for r in rows:
                out.append('<tr>' + ''.join('<td>' + base.render_inline(c) + '</td>' for c in r) + '</tr>')
            out.append('</tbody></table>')
    out.append('</body></html>')
    return '\n'.join(out), seq


# ---------------------------------------------------------------- 附属文档模板
OATH = """# 原创承诺与权属声明

**软件名称：{name}**
**文件性质：签章页（需著作权人手写签署）**

---

## 一、权属声明

本软件由下列著作权人独立提出创意、完成需求调研与总体设计，并组织编码实现。本软件的业务范围（乐山市 11 个区县）、{scope}，均由著作权人自主设计，与同项目的其他软件在功能边界与源码选材上相互独立。

开发过程中使用了代码辅助工具提高编码效率，但**需求记录、设计文档、架构决策、数据编排与逐次提交的开发过程均真实留存**，可随时核查。随申请一并保留的证据包括：

- `docs/软著{idx}/01-软件需求规格说明书.md`（需求记录）
- `docs/软著{idx}/02-软件设计说明书.md`（设计文档）
- `docs/流程表-*.md`、`docs/阶段进度对照表-2026-11-06.md`（阶段演进记录）
- git 提交历史（首次提交 2026-10-31，之后随归档持续递增，以 `git rev-list --count HEAD` 为准）
- `docs/代码存证-2026-11-06.md`（逐文件 SHA-256 与源码汇总哈希）
- `docs/发布存证-*.md`（各版本发布产物哈希）

## 二、原创承诺（须手写）

> ⚠️ 依 2026 年审查口径，签章页的原创承诺须由著作权人**亲笔手写**，不得直接打印本段文字代替。请在本页预留的横线处，用黑色签字笔抄写下列承诺全文并签名。

**承诺全文（供抄写）：**

> 本人承诺：本软件为本人（本单位）独立设计并组织开发完成，申请材料中的源程序与文档均由本人审校确认，不存在抄袭、剽窃他人作品或侵犯第三方合法权益的情形。若因权属或原创性问题产生争议，由本人承担相应法律责任。

**手写区域（请勿打印文字）**

承诺抄写：

____________________________________________________________________

____________________________________________________________________

____________________________________________________________________

____________________________________________________________________

著作权人（亲笔签名）：____________________________

身份证件号后四位：____________________________

签署日期：__________ 年 ______ 月 ______ 日

（单位申请时加盖公章）

盖章处：

&nbsp;

&nbsp;

&nbsp;

## 三、共同开发人（如有）

| 姓名 | 承担工作 | 亲笔签名 | 日期 |
|---|---|---|---|
|  |  |  |  |
|  |  |  |  |
|  |  |  |  |

> 如为合作开发，须附合作协议复印件；如为职务开发，须附单位权属说明。第 1 周「定权属、签协议」即指完成本节内容。

## 四、提交前核对

- [ ] 承诺全文已由本人手写，非打印
- [ ] 签名、日期、盖章齐全
- [ ] 三份说明书已逐段人工审校改写，无模板化表述
- [ ] 功能描述字数在 500—1300 字区间，已写清研发背景、核心架构、功能模块、技术实现、应用场景
- [ ] 60 页源程序 PDF 页眉、页码、每页行数已核对
- [ ] {shots} 张运行界面截图已按手册清单准备
- [ ] 以中国版权保护中心官网最新通知为准，本声明按当前解读整理
"""

NOTICE = """# 提交须知与开发过程证据（{name}）

> 内部核对用，不随申请材料装订提交。

## 一、本次交付的材料清单

| 序号 | 文件 | 用途 | 格式 |
|---|---|---|---|
| 1 | 01-软件需求规格说明书 | 14 章骨架，兼作需求记录 | PDF / DOCX / MD |
| 2 | 02-软件设计说明书 | 14 章骨架，含流程图与功能描述 | PDF / DOCX / MD |
| 3 | 03-用户操作手册 | 14 章骨架，含逐步操作与截图清单 | PDF / DOCX / MD |
| 4 | 04-源程序鉴别材料-60页 | 前 30 页 + 后 30 页，每页 50 行 | PDF |
| 5 | 05-原创承诺与权属声明 | 手写签章页 | PDF / DOCX / MD |
| 6 | 06-提交须知与开发过程证据 | 本文件 | TXT |
| 7 | 源程序-生成说明.txt | 选材顺序、清洗规则、源码哈希 | TXT |
| 8 | 界面截图/ | {shots} 张运行界面图 | PNG |
| 9 | 可编辑源文件/ | 供人工改写 | MD |

## 二、源程序鉴别材料的组织规则

- 前 30 页优先取：{front}
- 后 30 页优先取：{back}
- 差异化流程：{diff}
- 指定模块不足 1500 行时，用同源工程内相邻模块按路径顺序补足；合计超过 1500 行时按等额配额保留各模块起始段。**全部为本项目真实源码，未拼接示例或占位代码。**
- 每页 50 行，页眉为软件全称与版本号，右上角连续页码 1—60；已删除非代码空行、他人版权声明、无关姓名与公司名。
- 含初始化口令、超管账号与部署凭据的脚本整份排除，只在生成说明中计入哈希存证。

## 三、2026 年审查趋严的四条硬要求

1. **AI 生成文档不可原样提交**：三份说明书首页的红色「内部整理稿」提示框已提示须逐段人工审校改写；定稿时删除该框，DOCX / MD 源文件即为改写用底稿。
2. **手写原创承诺**：05 页留 4 行手写横线与签名、日期、盖章位，须亲笔抄写，不得打印代替。
3. **保留开发过程证据**：git 提交历史、逐文件 SHA-256、发布存证、流程表与阶段对照表均可核查。
4. **界面截图须为真实运行界面**：本次 {shots} 张均取自同一套可运行系统；静态预览下空库列表为空、管理端显示门禁提示属真实状态，未使用设计稿冒充。

## 四、开发过程证据（本项目实有）

| 证据 | 位置 |
|---|---|
| 首次提交 | 2026-10-31，`82f4ca2` |
| 源码逐文件哈希 | `docs/代码存证-2026-11-06.md` |
| 发布产物哈希 | `docs/发布存证-*.md` |
| 阶段演进 | `docs/流程表-*.md`、`docs/阶段进度对照表-2026-11-06.md` |
| 版本标记建议 | `git tag -a v1.0-softcopy -m "软著申请定稿"` |

## 五、提纲中的一处技术性更正（重要）

通用提纲第 11 章写 `npm ci --omit=dev`，**本工程不可照抄**：Prisma CLI 位于 devDependencies，省略后 `npx prisma generate` / `db push` 会因缺少命令而失败。本项目部署脚本已按实测改为 `npm ci`，三份说明书第 11 章均按正确写法给出并加了提示框。

## 六、仍需著作权人本人完成

1. 逐段改写三份说明书，补入团队真实开发细节，删除首页提示框；
2. 亲笔抄写承诺、签名、盖章；
3. 定权属、签合作协议、打 git tag；
4. 以中国版权保护中心官网最新通知为最终口径核对格式。
"""


# ---------------------------------------------------------------- main
def main():
    os.makedirs(BUILD, exist_ok=True)
    for cfg in CONFIGS:
        out = os.path.join(DESKTOP, cfg['folder'])
        src_out = os.path.join(out, '可编辑源文件')
        shot_out = os.path.join(out, '界面截图')
        for d in (out, src_out, shot_out):
            os.makedirs(d, exist_ok=True)
        os.makedirs(cfg['docs'], exist_ok=True)

        # 附属文档：写入项目 docs 便于 git 留证，同时进可编辑源文件
        idx = '02' if cfg['key'] == 'q' else '03'
        scope = ('多角色人格设定、8 类文档检索与出处回显机制' if cfg['key'] == 'q'
                 else '双审核闭环、四级 RBAC 与研学圈 UGC 治理机制')
        oath = OATH.format(name=cfg['name'], scope=scope, idx=idx, shots=cfg['shot_count'])
        front_desc = '、'.join(i[0] + ('（第 %d—%d 行）' % (i[1], i[2]) if i[1] else '')
                              for i in cfg['front'])
        back_desc = '、'.join(i[0] + ('（第 %d—%d 行）' % (i[1], i[2]) if i[1] else '')
                             for i in cfg['back'])
        notice = NOTICE.format(name=cfg['name'], shots=cfg['shot_count'],
                               front=front_desc, back=back_desc, diff=cfg['diff'])
        with open(os.path.join(cfg['docs'], '05-原创承诺与权属声明.md'), 'w', encoding='utf-8') as f:
            f.write(oath)
        with open(os.path.join(cfg['docs'], '06-提交须知与开发过程证据.md'), 'w', encoding='utf-8') as f:
            f.write(notice)
        with open(os.path.join(out, '06-提交须知与开发过程证据.txt'), 'w', encoding='utf-8') as f:
            f.write(notice.replace('**', '').replace('> ', ''))

        docs = [
            ('01-软件需求规格说明书', '01-软件需求规格说明书.md', True),
            ('02-软件设计说明书', '02-软件设计说明书.md', True),
            ('03-用户操作手册', '03-用户操作手册.md', True),
            ('05-原创承诺与权属声明', oath, False),
        ]
        jobs = []
        total_flows = 0
        for outname, src, draft in docs:
            if isinstance(src, str) and src.endswith('.md'):
                with open(os.path.join(cfg['docs'], src), encoding='utf-8') as f:
                    md = f.read()
            else:
                md = src
            md = re.sub(r'(\*\*[^\n]+\*\*)\n(?=\*\*)', r'\1\n\n', md)
            with open(os.path.join(src_out, outname + '.md'), 'w', encoding='utf-8') as f:
                f.write(md)
            hpath = os.path.join(BUILD, cfg['key'] + '-' + outname + '.html')
            htext, nflow = md_to_html(md, outname, draft_note=draft)
            total_flows += nflow
            with open(hpath, 'w', encoding='utf-8') as f:
                f.write(htext)
            base.md_to_docx(flow_for_docx(md), os.path.join(out, outname + '.docx'))
            jobs.append((hpath, os.path.join(out, outname + '.pdf')))

        src_html, note, all_files = build_source(cfg)
        spath = os.path.join(BUILD, cfg['key'] + '-04-source.html')
        with open(spath, 'w', encoding='utf-8') as f:
            f.write(src_html)
        with open(os.path.join(out, '源程序-生成说明.txt'), 'w', encoding='utf-8') as f:
            f.write(note)
        jobs.append((spath, os.path.join(out, '04-源程序鉴别材料-60页.pdf')))

        for hp, pp in jobs:
            base.print_pdf(hp, pp)
            print(cfg['key'], 'PDF:', os.path.basename(pp), os.path.getsize(pp),
                  'bytes', base.pdf_pages(pp), 'pages')

        n = 0
        if os.path.isdir(cfg['shots']):
            for f in sorted(os.listdir(cfg['shots'])):
                if f.lower().endswith('.png'):
                    shutil.copyfile(os.path.join(cfg['shots'], f), os.path.join(shot_out, f))
                    n += 1
        print(cfg['key'], 'FLOWS:', total_flows, 'SHOTS:', n, 'OUT:', out)
        if total_flows < 3:
            print('  ⚠ 设计说明书流程图少于 3 张，请检查 FLOW 块')
        if n != cfg['shot_count']:
            print('  ⚠ 截图数量与清单不一致，期望', cfg['shot_count'], '实得', n)


if __name__ == '__main__':
    main()
