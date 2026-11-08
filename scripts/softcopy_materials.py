# -*- coding: utf-8 -*-
"""
嘉州文脉 · 软件著作权登记材料生成器（零第三方依赖）

产出（桌面/嘉州文脉-软著申请材料-YYYYMMDD/）：
  01/02/03/05 说明书 PDF + DOCX
  04 源程序鉴别材料 60 页 PDF（前 30 页 + 后 30 页，每页 50 行）
  06 提交须知与开发过程证据 TXT
  源程序-生成说明.txt
  可编辑源文件/*.md

用法：python scripts/softcopy_materials.py
依赖：Edge/Chrome 命令行 --headless --print-to-pdf（仅用于 HTML 转 PDF）
"""
import datetime
import hashlib
import html
import os
import re
import subprocess
import tempfile
import time
import zipfile
from xml.sax.saxutils import escape as xml_escape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(ROOT, 'docs', '软著')
DESKTOP = os.path.join(os.path.expanduser('~'), 'Desktop')
STAMP = datetime.date.today().strftime('%Y%m%d')
OUT = os.path.join(DESKTOP, '嘉州文脉-软著申请材料-' + STAMP)
SRC_OUT = os.path.join(OUT, '可编辑源文件')
BUILD = os.path.join(tempfile.gettempdir(), 'jz-softcopy-html')

EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
if not os.path.exists(EDGE):
    EDGE = r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'

SOFTWARE = '嘉州文脉·乐山乡土文化智能数字地图平台 V1.0'

# ---------------------------------------------------------------- 源码收集
SOURCE_DIRS = ['src', 'server/src', 'scripts']
EXTRA_FILES = [
    'vite.config.js', 'index.html', 'server/prisma/schema.prisma',
    'ecosystem.config.cjs', 'nginx.conf.example',
]
CODE_EXT = re.compile(r'\.(js|jsx|mjs|cjs|css|prisma|html)$', re.I)
# 含初始化口令 / 部署凭据的文件：不进正文，仅计入存证说明
EXCLUDE = {
    'server/prisma/seed.js', 'scripts/package-deploy.mjs',
    'scripts/deploy-windows.ps1', 'scripts/deploy-rdp.ps1',
}
FRONT = [
    'src/App.jsx',
    'src/components/Layout.jsx',
    'src/api/catalog.js',
    'src/pages/MapPage.jsx',
]
BACK = [
    'src/pages/CountyPage.jsx',
    'src/pages/DetailPage.jsx',
    'src/pages/Fengwu.jsx',
    'src/pages/TravelPage.jsx',
    'src/pages/TimelinePage.jsx',
    'src/pages/LibraryPage.jsx',
]
BAD_LINE = re.compile(r'copyright|©|all rights reserved|@author|spdx-|license:', re.I)
SECRET = re.compile(r'13540920378|jiazhouwenmai20060208|sk-[A-Za-z0-9_-]{20,}|118\.31\.124\.173|吕科治')


def collect_files():
    found = []

    def walk(base, rel):
        for name in sorted(os.listdir(base)):
            r = rel + '/' + name if rel else name
            p = os.path.join(base, name)
            if os.path.isdir(p):
                if name.startswith('.') or name == 'node_modules':
                    continue
                walk(p, r)
            elif CODE_EXT.search(name) and r not in EXCLUDE:
                found.append(r)

    for d in SOURCE_DIRS:
        absdir = os.path.join(ROOT, d)
        if os.path.isdir(absdir):
            walk(absdir, d)
    for f in EXTRA_FILES:
        if os.path.isfile(os.path.join(ROOT, f)) and f not in EXCLUDE:
            found.append(f)
    return sorted(set(found))


def clean_lines(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8', errors='replace') as fh:
        text = fh.read().replace('\r\n', '\n')
    out = []
    for ln in text.split('\n'):
        ln = ln.rstrip()
        if not ln.strip():          # 去掉非代码空行
            continue
        if BAD_LINE.search(ln):     # 去掉他人版权声明 / 作者署名
            continue
        out.append(ln)
    return out


def disp_width(s):
    return sum(2 if ord(c) > 0x2E80 else 1 for c in s)


def wrap(line, width=100):
    """按等宽显示宽度软折行，内容不截断。"""
    if disp_width(line) <= width:
        return [line]
    segs, cur, w = [], '', 0
    for ch in line:
        cw = 2 if ord(ch) > 0x2E80 else 1
        if w + cw > width:
            segs.append(cur)
            cur, w = '', 0
        cur += ch
        w += cw
    if cur:
        segs.append(cur)
    return segs


def physical_lines(seq):
    out = []
    for rel in seq:
        out.append(('MARK', '// ===== 文件：' + rel + ' ====='))
        for ln in clean_lines(rel):
            for seg in wrap(ln):
                out.append(('CODE', seg))
    return out


def build_source_html():
    files = collect_files()
    utils = [f for f in files if f.startswith('src/utils/')]
    back = BACK + [f for f in utils if f not in BACK]
    front = FRONT + [f for f in files if f not in FRONT and f not in back]

    fp, bp = physical_lines(front), physical_lines(back)
    front30 = fp[:1500]
    back30 = bp[:1500]
    # 后段不足 1500 行时，用中段剩余物理行补足（仍是真实源码）
    if len(back30) < 1500:
        back30 = (back30 + fp[1500:])[:1500]
    if len(front30) < 1500:
        front30 = (front30 + bp[1500:])[:1500]

    all_lines = front30 + back30
    assert len(all_lines) == 3000, ('源程序行数不足', len(all_lines))
    joined = '\n'.join(t for _, t in all_lines)
    assert not SECRET.search(joined), '输出含敏感串，已中止'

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
    chunks = [
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
        '<title>源程序鉴别材料</title><style>', css, '</style></head><body>',
    ]
    for i, page in enumerate(pages, 1):
        chunks.append('<div class="page">')
        chunks.append('<div class="hdr"><span>' + html.escape(SOFTWARE) +
                      '　源程序鉴别材料</span><span class="pg">第 %d 页 / 共 60 页</span></div>' % i)
        # 行与行之间不能有任何文本节点：否则会被渲染成额外空行，50 行装不下一页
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
    html_text = '\n'.join(chunks)

    # 生成说明
    master = hashlib.sha256('\n'.join(
        '%s:%s' % (f, hashlib.sha256(open(os.path.join(ROOT, f), 'rb').read()).hexdigest())
        for f in files).encode()).hexdigest()
    total_physical = len(fp) + len(bp)
    note = [
        SOFTWARE + '　源程序鉴别材料 · 生成说明',
        '-' * 68,
        '生成时间：' + datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'),
        '纳入源码文件：%d 个；清洗后物理行：%d 行；按每页 50 行折合 %.1f 页' %
        (len(files), total_physical, total_physical / 50),
        '本次提交：60 页（前 30 页 + 后 30 页），每页 50 行，行内无空行。',
        '页眉：软件全称与版本号；右上角：连续页码 第 X 页 / 共 60 页。',
        '',
        '【前 30 页选材顺序】',
    ] + ['  ' + f for f in FRONT] + [
        '  其余按路径字典序补足：' + ', '.join(front[4:4 + 12]) + ' …',
        '',
        '【后 30 页选材顺序】',
    ] + ['  ' + f for f in back] + [
        '',
        '【清洗规则】',
        '  1. 删除纯空行（非代码空行）；',
        '  2. 删除 Copyright / © / All rights reserved / @author / SPDX / License 等他人版权声明行；',
        '  3. 不含无关姓名、公司名；含初始化口令、超管账号、部署凭据的脚本整份排除；',
        '  4. 超长行按等宽字符宽度软折行显示，内容不删减、不截断；',
        '  5. 文件分隔标记以注释形式插入，便于辨认模块归属。',
        '',
        '【未纳入正文的文件（仅计存证）】',
    ] + ['  ' + f for f in sorted(EXCLUDE)] + [
        '',
        '源码汇总 SHA-256（纳入正文的文件）：' + master,
        '完整源码与逐文件哈希：docs/代码存证-2026-11-06.md',
        '',
        '说明：受理材料按前后各 30 页节选属通行做法；本材料按受理清单指定模块顺序组织，',
        '页码连续编号 1—60。全部源码、设计文档、需求记录与 git 提交历史均留存备查。',
    ]
    return html_text, '\n'.join(note), len(files), total_physical


# ---------------------------------------------------------------- Markdown
INLINE = re.compile(r'(\*\*[^*]+\*\*|`[^`]+`)')


def inline_runs(text, as_xml=False):
    parts = INLINE.split(text)
    runs = []
    for p in parts:
        if not p:
            continue
        if p.startswith('**') and p.endswith('**'):
            runs.append(('b', p[2:-2]))
        elif p.startswith('`') and p.endswith('`'):
            runs.append(('code', p[1:-1]))
        else:
            runs.append(('t', p))
    return runs


def parse_md(md):
    blocks, lines = [], md.split('\n')
    i, n = 0, len(lines)
    while i < n:
        ln = lines[i].rstrip()
        if not ln.strip():
            i += 1
            continue
        if ln.startswith('```'):
            buf = []
            i += 1
            while i < n and not lines[i].startswith('```'):
                buf.append(lines[i])
                i += 1
            i += 1
            blocks.append(('code', '\n'.join(buf)))
            continue
        if ln.startswith('|') and i + 1 < n and re.match(r'^\|[\s:|-]+\|$', lines[i + 1].strip()):
            head = [c.strip() for c in ln.strip().strip('|').split('|')]
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith('|'):
                rows.append([c.strip() for c in lines[i].strip().strip('|').split('|')])
                i += 1
            blocks.append(('table', (head, rows)))
            continue
        m = re.match(r'^(#{1,4})\s+(.*)$', ln)
        if m:
            blocks.append(('h%d' % len(m.group(1)), m.group(2).strip()))
            i += 1
            continue
        if ln.startswith('> '):
            buf = []
            while i < n and lines[i].startswith('> '):
                buf.append(lines[i][2:])
                i += 1
            blocks.append(('quote', ' '.join(buf)))
            continue
        if re.match(r'^[-*]\s+', ln):
            buf = []
            while i < n and re.match(r'^[-*]\s+', lines[i]):
                buf.append(re.sub(r'^[-*]\s+', '', lines[i]))
                i += 1
            blocks.append(('ul', buf))
            continue
        if re.match(r'^-{3,}$', ln.strip()):
            blocks.append(('hr', ''))
            i += 1
            continue
        if re.match(r'^_{3,}$', ln.strip()):   # 手写横线单独成行，不与上段合并
            blocks.append(('p', ln))
            i += 1
            continue
        buf = [ln]
        i += 1
        while i < n and lines[i].strip() and not re.match(r'^(#{1,4}\s|[-*]\s|> |\||```|-{3,}$)', lines[i].strip()):
            buf.append(lines[i].rstrip())
            i += 1
        blocks.append(('p', ' '.join(buf)))
    return blocks


def md_to_html(md, title, draft_note=True):
    b = parse_md(md)
    css = """
    @page { size: A4; margin: 17mm 16mm 16mm; }
    body { font-family:"Microsoft YaHei","SimSun",sans-serif; font-size:10.5pt;
           line-height:1.75; color:#1b1b1b; }
    h1 { font-size:19pt; text-align:center; letter-spacing:1pt; margin:0 0 10pt;
         break-after:avoid; }
    h2 { font-size:13.5pt; margin:16pt 0 7pt; padding-bottom:3pt;
         border-bottom:0.8pt solid #8a8a8a; break-after:avoid; }
    h3 { font-size:11.5pt; margin:11pt 0 5pt; break-after:avoid; }
    h4 { font-size:10.5pt; margin:9pt 0 4pt; break-after:avoid; }
    p { margin:0 0 6pt; text-align:left; }
    ul { margin:3pt 0 8pt; padding-left:20pt; }
    li { margin:2pt 0; }
    table { border-collapse:collapse; width:100%; font-size:9pt; margin:6pt 0 10pt;
            break-inside:auto; }
    th,td { border:0.6pt solid #8b8b8b; padding:3.5pt 5pt; vertical-align:top; }
    th { background:#f0ece6; font-weight:bold; }
    tr { break-inside:avoid; }
    blockquote { border-left:2.5pt solid #8a3324; background:#faf6f1;
                 padding:6pt 10pt; margin:8pt 0; break-inside:avoid; }
    pre { font-family:Consolas,"Microsoft YaHei",monospace; font-size:8.2pt;
          line-height:1.45; background:#f4f4f4; border:0.5pt solid #ddd;
          padding:7pt 9pt; white-space:pre-wrap; break-inside:avoid; }
    code { font-family:Consolas,monospace; font-size:9pt; background:#f2f2f2;
           padding:0 2pt; }
    hr { border:none; border-top:0.6pt solid #ccc; margin:10pt 0; }
    .draft { border:0.8pt solid #8a3324; background:#fff8f3; color:#7a2e20;
             font-size:9pt; padding:6pt 9pt; margin:0 0 12pt; break-inside:avoid; }
    .meta { text-align:center; font-size:9.5pt; color:#555; margin:0 0 12pt; }
    """
    out = ['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
           '<title>' + html.escape(title) + '</title><style>', css,
           '</style></head><body>']
    if draft_note:
        out.append('<div class="draft">内部整理稿：本文件为辅助起草材料，'
                   '依 2026 年审查口径，AI 辅助生成的文档不可原样作为原创材料提交。'
                   '请由著作权人逐段人工审校、改写并补充本人开发细节后定稿；'
                   '定稿时可删除本提示框。</div>')
    for kind, val in b:
        if kind in ('h1', 'h2', 'h3', 'h4'):
            out.append('<%s>%s</%s>' % (kind, html.escape(val, quote=False), kind))
        elif kind == 'p':
            out.append('<p>' + render_inline(val) + '</p>')
        elif kind == 'ul':
            out.append('<ul>' + ''.join('<li>' + render_inline(x) + '</li>' for x in val) + '</ul>')
        elif kind == 'quote':
            out.append('<blockquote>' + render_inline(val) + '</blockquote>')
        elif kind == 'code':
            out.append('<pre>' + html.escape(val, quote=False) + '</pre>')
        elif kind == 'hr':
            out.append('<hr>')
        elif kind == 'table':
            head, rows = val
            out.append('<table><thead><tr>' + ''.join(
                '<th>' + render_inline(c) + '</th>' for c in head) + '</tr></thead><tbody>')
            for r in rows:
                out.append('<tr>' + ''.join('<td>' + render_inline(c) + '</td>' for c in r) + '</tr>')
            out.append('</tbody></table>')
    out.append('</body></html>')
    return '\n'.join(out)


def render_inline(text):
    res = []
    for kind, val in inline_runs(text):
        v = html.escape(val, quote=False)
        if kind == 'b':
            res.append('<strong>' + v + '</strong>')
        elif kind == 'code':
            res.append('<code>' + v + '</code>')
        else:
            res.append(v.replace('&amp;nbsp;', '&nbsp;'))
    return ''.join(res)


# ---------------------------------------------------------------- DOCX
CT = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>'''
RELS = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>'''
STYLES = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft YaHei" w:hAnsi="Calibri"/><w:sz w:val="21"/></w:rPr></w:rPrDefault></w:docDefaults>
</w:styles>'''


def w_runs(text, bold=False):
    out = []
    for kind, val in inline_runs(text):
        v = xml_escape(val.replace('&nbsp;', ' '))
        rpr = ''
        if kind == 'b':
            rpr = '<w:rPr><w:b/></w:rPr>'
        elif kind == 'code':
            rpr = '<w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="18"/></w:rPr>'
        elif bold:
            rpr = '<w:rPr><w:b/></w:rPr>'
        out.append('<w:r>%s<w:t xml:space="preserve">%s</w:t></w:r>' % (rpr, v))
    return ''.join(out) or '<w:r><w:t xml:space="preserve"></w:t></w:r>'


def w_p(text, style=None, bold=False, indent=0):
    ppr = ''
    if style:
        ppr += '<w:pStyle w:val="%s"/>' % style
    if indent:
        ppr += '<w:ind w:left="%d"/>' % indent
    ppr = '<w:pPr>%s</w:pPr>' % ppr if ppr else ''
    return '<w:p>%s%s</w:p>' % (ppr, w_runs(text, bold))


def md_to_docx(md, path):
    b = parse_md(md)
    body = []
    for kind, val in b:
        if kind in ('h1', 'h2', 'h3', 'h4'):
            lvl = int(kind[1])
            size = {1: 36, 2: 27, 3: 23, 4: 21}[lvl]
            body.append('<w:p><w:pPr><w:spacing w:before="240" w:after="120"/>'
                        '<w:jc w:val="%s"/></w:pPr>%s</w:p>' %
                        ('center' if lvl == 1 else 'left',
                         '<w:r><w:rPr><w:b/><w:sz w:val="%d"/></w:rPr>'
                         '<w:t xml:space="preserve">%s</w:t></w:r>' % (size, xml_escape(val))))
        elif kind == 'p':
            body.append(w_p(val))
        elif kind == 'ul':
            for x in val:
                body.append(w_p('· ' + x, indent=360))
        elif kind == 'quote':
            body.append(w_p(val, indent=360))
        elif kind == 'code':
            for ln in val.split('\n'):
                body.append('<w:p><w:pPr><w:ind w:left="240"/></w:pPr>'
                            '<w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>'
                            '<w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">%s</w:t></w:r></w:p>' %
                            xml_escape(ln))
        elif kind == 'hr':
            body.append('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4"/></w:pBdr></w:pPr></w:p>')
        elif kind == 'table':
            head, rows = val
            body.append('<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>'
                        '<w:tblBorders>' + ''.join(
                            '<w:%s w:val="single" w:sz="4" w:color="888888"/>' % s
                            for s in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV')) +
                        '</w:tblBorders></w:tblPr>')
            for ri, row in enumerate([head] + rows):
                body.append('<w:tr>')
                for cell in row:
                    body.append('<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>' +
                                w_p(cell, bold=(ri == 0)) + '</w:tc>')
                body.append('</w:tr>')
            body.append('</w:tbl>')
    doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
           '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
           '<w:body>' + ''.join(body) +
           '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
           '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr>'
           '</w:body></w:document>')
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', CT)
        z.writestr('_rels/.rels', RELS)
        z.writestr('word/styles.xml', STYLES)
        z.writestr('word/document.xml', doc)


# ---------------------------------------------------------------- PDF 打印
def print_pdf(html_path, pdf_path):
    # 先输出到全新临时文件再覆盖：避免浏览器对已存在目标跳过写入，导致材料停留在旧版
    tmp = os.path.join(tempfile.gettempdir(), 'jz-pdf-%d.pdf' % time.time_ns())
    cmd = [EDGE, '--headless=new', '--disable-gpu', '--no-first-run',
           '--no-default-browser-check', '--no-pdf-header-footer',
           '--print-to-pdf-no-header',
           '--print-to-pdf=' + tmp,
           'file:///' + html_path.replace('\\', '/')]
    r = subprocess.run(cmd, capture_output=True, timeout=180)
    if not os.path.exists(tmp) or os.path.getsize(tmp) < 3000:
        raise RuntimeError('PDF 生成失败: %s %s' % (pdf_path, r.stderr[-300:]))
    os.replace(tmp, pdf_path)


def pdf_pages(pdf_path):
    with open(pdf_path, 'rb') as f:
        return len(re.findall(rb'/Type\s*/Page[^s]', f.read()))


# ---------------------------------------------------------------- main
def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(SRC_OUT, exist_ok=True)
    os.makedirs(BUILD, exist_ok=True)

    src_html, note, nfiles, nlines = build_source_html()
    src_html_path = os.path.join(BUILD, '04-source.html')
    with open(src_html_path, 'w', encoding='utf-8') as f:
        f.write(src_html)
    with open(os.path.join(OUT, '源程序-生成说明.txt'), 'w', encoding='utf-8') as f:
        f.write(note)

    docs = [
        ('01-软件需求规格说明书', '01-软件需求规格说明书.md', True),
        ('02-软件设计说明书', '02-软件设计说明书.md', True),
        ('03-用户操作手册', '03-用户操作手册.md', True),
        ('05-原创承诺与权属声明', '04-原创承诺与权属声明.md', False),
    ]
    jobs = []
    for outname, src, draft in docs:
        with open(os.path.join(DOCS, src), encoding='utf-8') as f:
            md = f.read()
        # 卷首连续的加粗元信息行拆成独立段落，避免被合并成挤在一起的一长行
        md = re.sub(r'(\*\*[^\n]+\*\*)\n(?=\*\*)', r'\1\n\n', md)
        with open(os.path.join(SRC_OUT, outname + '.md'), 'w', encoding='utf-8') as f:
            f.write(md)
        hpath = os.path.join(BUILD, outname + '.html')
        with open(hpath, 'w', encoding='utf-8') as f:
            f.write(md_to_html(md, outname, draft_note=draft))
        md_to_docx(md, os.path.join(OUT, outname + '.docx'))
        jobs.append((hpath, os.path.join(OUT, outname + '.pdf')))

    with open(os.path.join(DOCS, '05-提交须知与开发过程证据.md'), encoding='utf-8') as f:
        notice = f.read()
    with open(os.path.join(OUT, '06-提交须知与开发过程证据.txt'), 'w', encoding='utf-8') as f:
        f.write(notice.replace('**', '').replace('> ', ''))

    jobs.append((src_html_path, os.path.join(OUT, '04-源程序鉴别材料-60页.pdf')))
    for hp, pp in jobs:
        print_pdf(hp, pp)
        print('PDF:', os.path.basename(pp), os.path.getsize(pp), 'bytes', pdf_pages(pp), 'pages')

    print('OUT:', OUT)
    print('SOURCE FILES:', nfiles, 'PHYSICAL LINES:', nlines)


if __name__ == '__main__':
    main()
