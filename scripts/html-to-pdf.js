#!/usr/bin/env node
/**
 * Convert k6 HTML report to PDF. Uses Puppeteer; falls back to system Chrome on macOS if needed.
 * Usage: node scripts/html-to-pdf.js [path/to/report.html]
 *        If no path given, uses latest history/report-*.html
 */

const fs = require('fs');
const path = require('path');

async function main() {
  const htmlPath = process.argv[2] || getLatestReport();
  if (!htmlPath || !fs.existsSync(htmlPath)) {
    console.error('Usage: node scripts/html-to-pdf.js <report.html>');
    console.error('Or run from project root with no args to use latest history/report-*.html');
    process.exit(1);
  }

  const outDir = path.join(path.dirname(htmlPath), '..', 'historypdf');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const pdfPath = path.join(outDir, path.basename(htmlPath, '.html') + '.pdf');

  const absoluteHtml = path.resolve(htmlPath);
  const fileUrl = 'file://' + absoluteHtml.replace(/\\/g, '/');

  let puppeteer;
  try {
    puppeteer = require('puppeteer');
  } catch (e) {
    console.error('puppeteer not found. Run: npm install');
    process.exit(1);
  }

  let executablePath;
  if (process.platform === 'darwin') {
    const chromePaths = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ];
    for (const p of chromePaths) {
      if (fs.existsSync(p)) {
        executablePath = p;
        break;
      }
    }
  }

  const browser = await puppeteer.launch({
    headless: true,
    executablePath: executablePath || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage();
    await page.goto(fileUrl, { waitUntil: 'networkidle0', timeout: 10000 });
    await page.pdf({
      path: pdfPath,
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' },
    });
    console.log('PDF written to', pdfPath);
  } finally {
    await browser.close();
  }
}

function getLatestReport() {
  const historyDir = path.join(process.cwd(), 'history');
  if (!fs.existsSync(historyDir)) return null;
  const files = fs.readdirSync(historyDir)
    .filter((f) => f.startsWith('report-') && f.endsWith('.html'))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(historyDir, f)).mtime }))
    .sort((a, b) => b.mtime - a.mtime);
  return files.length ? path.join(historyDir, files[0].name) : null;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
