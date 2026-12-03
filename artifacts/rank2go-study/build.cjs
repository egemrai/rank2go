const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const ts = require('../../backend/node_modules/typescript');

const ROOT = path.resolve(__dirname, '../..');
const OUTPUT = path.resolve(__dirname, '../Rank2Go-Backend-Ders-Notlari.pdf');
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const p = text => `<p>${text}</p>`;
const h = text => `<h2>${text}</h2>`;
const note = (title, text, type = 'blue') => `<aside class="note ${type}"><b>${title}</b><div>${text}</div></aside>`;
const list = items => `<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
const table = (headers, rows) => `<table><thead><tr>${headers.map(v => `<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(v => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const steps = items => `<div class="steps">${items.map((item, i) => `<div class="step"><span>${String(i + 1).padStart(2, '0')}</span><div>${item}</div></div>`).join('')}</div>`;
const flow = items => `<div class="flow">${items.map((item, i) => `${i ? '<span class="arrow">→</span>' : ''}<div>${item}</div>`).join('')}</div>`;
const cols = (left, right) => `<div class="columns"><div>${left}</div><div>${right}</div></div>`;
function source(file, start, end) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
    const a = text.indexOf(start), b = end ? text.indexOf(end, a + start.length) : text.length;
    if (a < 0 || b < 0) throw new Error(`Source anchor missing: ${file}`);
    return text.slice(a, b).trim();
}
function highlight(code) {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, code);
    const tokens = [];
    for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
        tokens.push({ kind, text: scanner.getTokenText() });
    }
    const rows = [''];
    const control = /^(async|await|return|if|else|throw|try|catch|finally|for|of|in|from|import|export)$/;
    const types = /^(Promise|Map|Set|Date|Object|Number|String|Request|RequestHandler|Types|ClientSession|Socket|Server|UserModel|Model|Session)$/;
    tokens.forEach((token, i) => {
        let style = '';
        if ([ts.SyntaxKind.SingleLineCommentTrivia, ts.SyntaxKind.MultiLineCommentTrivia].includes(token.kind)) style = 'comment';
        else if ([ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TemplateHead, ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail].includes(token.kind)) style = 'string';
        else if (token.kind === ts.SyntaxKind.NumericLiteral) style = 'number';
        else if (token.kind >= ts.SyntaxKind.FirstKeyword && token.kind <= ts.SyntaxKind.LastKeyword) style = control.test(token.text) ? 'control' : 'keyword';
        else if (token.kind === ts.SyntaxKind.Identifier) {
            const next = tokens.slice(i + 1).find(t => t.text.trim());
            style = types.test(token.text) ? 'type' : next?.kind === ts.SyntaxKind.OpenParenToken ? 'function' : 'identifier';
        }
        token.text.split('\n').forEach((part, j) => {
            if (j) rows.push('');
            rows[rows.length - 1] += style ? `<span class="${style}">${esc(part)}</span>` : esc(part);
        });
    });
    return rows;
}
function code(text, caption = 'TypeScript · öğretici örnek', highlights = []) {
    const rows = highlight(text.trim());
    return `<div class="code"><div class="code-caption"><span class="dot"></span>${esc(caption)}</div><div class="code-body">${rows.map((row, i) => `<div class="code-line ${highlights.includes(i + 1) ? 'focus' : ''}"><span class="ln">${String(i + 1).padStart(2, '0')}</span><span class="src">${row || ' '}</span></div>`).join('')}</div></div>`;
}
const pages = require('./lessons.cjs')({ p, h, note, list, table, steps, flow, cols, code, source });
const total = pages.length;
const css = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #25262b; color: #f5f5f5; font-family: 'Segoe UI', Arial, sans-serif; }
body { font-size: 11pt; line-height: 1.52; }
.sheet { width: 210mm; height: 297mm; position: relative; padding: 22mm 16mm 21mm; break-after: page; background: #25262b; }
.sheet:last-child { break-after: auto; }
.running { position: absolute; top: 8mm; left: 16mm; right: 16mm; display: flex; justify-content: space-between; color: #acb1bd; font-size: 8pt; letter-spacing: .6px; border-bottom: 1px solid #42444d; padding-bottom: 7px; }
.content { height: 254mm; }
.footer { position: absolute; left: 16mm; right: 16mm; bottom: 8mm; display: flex; justify-content: space-between; border-top: 1px solid #42444d; padding-top: 7px; color: #acb1bd; font-size: 8pt; }
.eyebrow { font-size: 9pt; font-weight: 600; color: #8bc6f1; letter-spacing: 1.6px; margin: 0 0 9px; text-transform: uppercase; }
h1 { font-size: 25pt; line-height: 1.14; font-weight: 650; margin: 0 0 16px; letter-spacing: -.6px; }
h2 { font-size: 13.5pt; line-height: 1.3; margin: 19px 0 9px; color: #f5f5f5; font-weight: 600; }
p { margin: 0 0 11px; }
b, strong { color: #fff; font-weight: 650; }
em { font-style: normal; color: #9cdcfe; }
a { color: #9cdcfe; text-decoration: none; overflow-wrap: anywhere; }
ul, ol { padding-left: 20px; margin: 10px 0 16px; }
li { margin: 0 0 8px; padding-left: 3px; }
small, .small { font-size: 9.2pt; color: #b9bec9; }
.note { padding: 12px 15px; background: #30343e; border: 1px solid #434c60; border-left: 3px solid #569cd6; border-radius: 7px; margin: 15px 0; }
.note b { display: block; margin-bottom: 4px; color: #9cdcfe; font-size: 10.5pt; }
.note.green { background: #2b3630; border-color: #465a4a; border-left-color: #83b878; }
.note.green b { color: #acd69d; }
.note.purple { background: #36303d; border-color: #594962; border-left-color: #c586c0; }
.note.purple b { color: #d8a7d4; }
.note.yellow { background: #37362f; border-color: #575340; border-left-color: #dcdcaa; }
.note.yellow b { color: #e4ddb0; }
.code { border-radius: 8px; overflow: hidden; border: 1px solid #45464f; background: #1f2025; margin: 13px 0 15px; }
.code-caption { background: #303138; padding: 8px 12px; font-size: 8.1pt; color: #bdc2cd; font-family: Consolas, monospace; display: flex; gap: 8px; align-items: center; }
.dot { height: 7px; width: 7px; display: inline-block; border-radius: 50%; background: #569cd6; flex: 0 0 7px; }
.code-body { padding: 10px 10px 12px 0; }
.code-line { display: grid; grid-template-columns: 32px minmax(0,1fr); font-family: Consolas, 'Courier New', monospace; font-size: 8.5pt; line-height: 1.45; color: #d4d4d4; min-height: 1.45em; }
.code-line.focus { background: #343941; }
.ln { color: #7e8490; text-align: right; padding-right: 11px; user-select: none; }
.src { white-space: pre-wrap; overflow-wrap: anywhere; }
.keyword { color: #569cd6; } .control { color: #c586c0; } .function { color: #dcdcaa; }
.type { color: #4ec9b0; } .identifier { color: #9cdcfe; } .comment { color: #6a9955; }
.string { color: #ce9178; } .number { color: #b5cea8; }
table { width: 100%; border-collapse: collapse; font-size: 10pt; line-height: 1.4; margin: 14px 0 18px; }
th { background: #353740; color: #eaf0fa; text-align: left; font-weight: 600; padding: 10px 11px; }
td { border-bottom: 1px solid #42444d; padding: 10px 11px; vertical-align: top; }
tr:nth-child(even) td { background: #2b2c33; }
.steps { margin: 15px 0; }
.step { display: flex; gap: 13px; padding: 12px 0; border-bottom: 1px solid #41434c; }
.step > span { font-family: Consolas, monospace; color: #85c4ef; font-size: 17pt; flex: 0 0 30px; }
.step > div { align-self: center; }
.flow { display: flex; align-items: stretch; gap: 7px; margin: 18px 0; }
.flow > div { background: #313540; border: 1px solid #4a5971; border-radius: 7px; padding: 13px 10px; text-align: center; flex: 1; font-weight: 600; font-size: 10pt; }
.flow .arrow { align-self: center; color: #8bc6f1; }
.columns { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.cover h1 { font-size: 40pt; max-width: 620px; margin-top: 25px; line-height: 1.04; }
.cover .subtitle { font-size: 18pt; color: #c0c8d7; max-width: 580px; margin: 23px 0 33px; line-height: 1.4; }
.cover-badge { display: inline-block; border: 1px solid #506787; border-radius: 30px; padding: 6px 13px; color: #a6d7fa; font-size: 9pt; letter-spacing: 1px; }
.cover-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 25px 0; }
.cover-grid > div { border: 1px solid #484b57; background: #2e3038; border-radius: 8px; padding: 15px; font-size: 10pt; }
.cover-grid b { color: #94ccef; display: block; font-size: 16pt; margin-bottom: 4px; }
.spectrum { display: flex; gap: 8px; margin: 28px 0 18px; }.spectrum span { width: 48px; height: 5px; border-radius: 3px; }
.toc a { color: #f5f5f5; }
.toc td:last-child { color: #94ccef; width: 74px; text-align: right; }
.compact p, .compact li, .compact aside, .compact .step { font-size: 10.3pt; line-height: 1.45; }
.compact .code-line { font-size: 8pt; line-height: 1.38; }
.compact table { font-size: 9.4pt; }
.compact td, .compact th { padding: 8px 9px; }
.compact h1 { font-size: 23pt; }
.references p { margin-bottom: 10px; font-size: 9.3pt; line-height: 1.45; }
`;
const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Rank2Go · Backend Ders Notları</title><style>${css}</style></head><body>${pages.map((page, i) => `<section class="sheet ${page.className || ''}" id="sayfa-${i + 1}"><div class="running"><span>Rank2Go / BACKEND DERS NOTLARI</span><span>${esc(page.section || 'Çalışma rehberi')}</span></div><main class="content"><div class="eyebrow">${esc(page.kicker || page.section)}</div><h1>${page.title}</h1>${page.body}</main><div class="footer"><span>Proje kodu üzerinden · 02 Aralık 2026</span><span>${String(i + 1).padStart(2, '0')} / ${total}</span></div></section>`).join('')}</body></html>`;
const htmlPath = path.join(__dirname, 'ders-notlari.html');
fs.writeFileSync(htmlPath, html);

async function render() {
    const keepAlive = setInterval(() => {}, 1000);
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rank2go-study-chrome-'));
    const browser = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
        '--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', '--disable-background-networking',
        '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--user-data-dir=' + profile, 'about:blank',
    ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let socket;
    try {
        const url = await new Promise((resolve, reject) => {
            let stderr = '';
            const timeout = setTimeout(() => reject(new Error('Chrome startup timeout')), 15000);
            browser.once('error', reject);
            browser.stderr.on('data', chunk => {
                stderr += chunk;
                const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
                if (match) { clearTimeout(timeout); resolve(match[1]); }
            });
        });
        socket = new WebSocket(url);
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
        let sequence = 0;
        const waiting = new Map();
        socket.onmessage = event => {
            const message = JSON.parse(event.data);
            if (message.id && waiting.has(message.id)) {
                const { resolve, reject } = waiting.get(message.id);
                waiting.delete(message.id);
                message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
            }
        };
        function send(method, params = {}, sessionId) {
            return new Promise((resolve, reject) => {
                const id = ++sequence;
                const timeout = setTimeout(() => {
                    waiting.delete(id);
                    reject(new Error('Chrome command timeout: ' + method));
                }, 15000);
                waiting.set(id, {
                    resolve: result => { clearTimeout(timeout); resolve(result); },
                    reject: error => { clearTimeout(timeout); reject(error); },
                });
                socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
            });
        }
        const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
        const call = (method, params) => send(method, params, sessionId);
        await call('Page.enable');
        await call('Page.navigate', { url: pathToFileURL(htmlPath).href });
        for (let n = 0; n < 100; n++) {
            const state = await call('Runtime.evaluate', { expression: 'document.readyState === "complete" && document.querySelectorAll(".sheet").length', returnByValue: true });
            if (state.result.value === total) break;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        await call('Runtime.evaluate', { expression: 'document.fonts.ready', awaitPromise: true });
        await call('Emulation.setEmulatedMedia', { media: 'print' });
        let { result } = await call('Runtime.evaluate', { expression: `JSON.stringify([...document.querySelectorAll('.content')].map((el,i)=>({page:i+1,overflow:el.scrollHeight-el.clientHeight})))`, returnByValue: true });
        let metrics = JSON.parse(result.value);
        const overflow = metrics.filter(item => item.overflow > 2);
        if (overflow.length) {
            await call('Runtime.evaluate', { expression: `${JSON.stringify(overflow.map(x => x.page - 1))}.forEach(i=>document.querySelectorAll('.sheet')[i].classList.add('compact'))` });
            ({ result } = await call('Runtime.evaluate', { expression: `JSON.stringify([...document.querySelectorAll('.content')].map((el,i)=>({page:i+1,overflow:el.scrollHeight-el.clientHeight})))`, returnByValue: true }));
            metrics = JSON.parse(result.value);
        }
        const remaining = metrics.filter(item => item.overflow > 2);
        fs.writeFileSync(path.join(__dirname, 'layout-check.json'), JSON.stringify({ total, metrics }, null, 2));
        if (remaining.length) throw new Error('Page content overflow: ' + JSON.stringify(remaining));
        const pdf = await call('Page.printToPDF', {
            printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false,
            marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
            generateTaggedPDF: true, generateDocumentOutline: true,
        });
        fs.writeFileSync(OUTPUT, Buffer.from(pdf.data, 'base64'));
        await call('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 1.5, mobile: false });
        for (const page of [1, 5, 15, 23, 27]) {
            const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: (page - 1) * 297 * 96 / 25.4, width: 210 * 96 / 25.4, height: 297 * 96 / 25.4, scale: 1 } });
            fs.writeFileSync(path.join(__dirname, `preview-${page}.png`), Buffer.from(shot.data, 'base64'));
        }
        const structure = fs.readFileSync(OUTPUT).toString('latin1');
        const pdfPages = (structure.match(/\/Type\s*\/Page\b/g) || []).length;
        if (pdfPages !== total) throw new Error(`Unexpected PDF page count: ${pdfPages} vs ${total}`);
        console.log(JSON.stringify({ pdf: OUTPUT, pages: total, bytes: fs.statSync(OUTPUT).size, layout: 'all pages fit', previews: 5 }));
    } finally {
        clearInterval(keepAlive);
        socket?.close();
        browser.kill();
    }
}
render().catch(error => { console.error(error); process.exitCode = 1; });
