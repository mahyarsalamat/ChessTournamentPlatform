// One-off generator for the small fictional assets committed under seed-assets/.
// Run manually with: node scripts/generate-seed-assets.mjs
// Requires a local Chrome or Edge installation; it is not part of the app build.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "seed-assets");
const projectUrl = pathToFileURL(root).href;

const chromeCandidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

const chrome = chromeCandidates.find((candidate) => existsSync(candidate));
if (!chrome) {
  console.error("Chrome or Edge was not found. Set CHROME_PATH and run again.");
  process.exit(1);
}

const tempDir = mkdtempSync(path.join(os.tmpdir(), "chess-seed-assets-"));
mkdirSync(outDir, { recursive: true });

const fontFaces = `
  @font-face { font-family: "Vazirmatn"; font-weight: 400; src: url("${projectUrl}/src/app/fonts/Vazirmatn-Regular.woff2") format("woff2"); }
  @font-face { font-family: "Vazirmatn"; font-weight: 700; src: url("${projectUrl}/src/app/fonts/Vazirmatn-Bold.woff2") format("woff2"); }
`;

function runChrome(args) {
  execFileSync(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--allow-file-access-from-files",
    ...args,
  ], { stdio: "ignore", timeout: 60_000 });
}

function renderPdf(filename, html) {
  const htmlPath = path.join(tempDir, `${filename}.html`);
  writeFileSync(htmlPath, html, "utf8");
  const outPath = path.join(outDir, `${filename}.pdf`);
  runChrome(["--no-pdf-header-footer", `--print-to-pdf=${outPath}`, pathToFileURL(htmlPath).href]);
  return outPath;
}

function renderPng(filename, html, width, height) {
  const htmlPath = path.join(tempDir, `${filename}.html`);
  writeFileSync(htmlPath, html, "utf8");
  const outPath = path.join(outDir, `${filename}.png`);
  runChrome([
    "--hide-scrollbars",
    `--window-size=${width},${height}`,
    "--force-device-scale-factor=1",
    `--screenshot=${outPath}`,
    pathToFileURL(htmlPath).href,
  ]);
  return outPath;
}

function documentHtml({ titleFa, titleEn, intro, sections }) {
  const utf8Title = `${titleFa} — ${titleEn} (sample)`;
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${utf8Title}</title>
<style>
${fontFaces}
@page { size: A4; margin: 16mm 15mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Vazirmatn", Tahoma, sans-serif; color: #16211c; font-size: 11pt; line-height: 1.85; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
header { border-bottom: 3px solid #0f6b4f; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
h1 { margin: 0; font-size: 20pt; color: #0f6b4f; }
.subtitle { color: #53615a; font-size: 10pt; letter-spacing: 0.02em; }
.badge { display: inline-block; background: #e5f1ec; color: #0f6b4f; border-radius: 999px; padding: 2px 12px; font-size: 9pt; font-weight: 700; white-space: nowrap; }
.intro { background: #f5f7f5; border: 1px solid #e0e6e2; border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; }
h2 { font-size: 12.5pt; margin: 14px 0 4px; color: #16211c; }
p { margin: 4px 0; }
.ltr { direction: ltr; text-align: left; font-size: 9.5pt; color: #53615a; }
table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10.5pt; }
th, td { border: 1px solid #cfd8d3; padding: 6px 9px; text-align: right; }
th { background: #e5f1ec; color: #0f6b4f; }
footer { margin-top: 20px; border-top: 1px solid #e0e6e2; padding-top: 8px; font-size: 9pt; color: #53615a; display: flex; justify-content: space-between; }
</style>
</head>
<body>
<header>
  <div>
    <h1>${titleFa}</h1>
    <div class="subtitle">${titleEn}</div>
  </div>
  <span class="badge">نمونه · sample</span>
</header>
<div class="intro">${intro}</div>
${sections}
<footer>
  <span>میدان شطرنج · نسخهٔ نمایشی (نمونه)</span>
  <span class="ltr">Chess Arena demo document · sample</span>
</footer>
</body>
</html>`;
}

function posterHtml({
  titleFa,
  titleEn,
  tagFa,
  tagEn,
  accent,
  accent2,
  background,
  glyph,
}) {
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<style>
${fontFaces}
* { box-sizing: border-box; }
html, body { margin: 0; width: 800px; height: 1000px; overflow: hidden; }
body {
  font-family: "Vazirmatn", Tahoma, sans-serif;
  color: #ffffff;
  background: radial-gradient(circle at 18% 12%, ${accent}55, transparent 42%), radial-gradient(circle at 85% 88%, ${accent2}45, transparent 40%), ${background};
  padding: 44px;
  display: flex; flex-direction: column; justify-content: space-between;
  position: relative;
}
.checker { position: absolute; inset-inline: 0; height: 22px; display: grid; grid-template-columns: repeat(40, 1fr); }
.checker.top { top: 0; }
.checker.bottom { bottom: 0; }
.checker span { width: 20px; height: 22px; background: ${accent}; }
.checker span:nth-child(even) { background: ${accent2}; }
.eyebrow { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 20px; color: ${accent}; font-weight: 700; margin-top: 18px; }
.badge { background: #ffffff18; border: 1px solid #ffffff40; border-radius: 999px; padding: 6px 20px; color: #ffffff; font-size: 18px; }
.hero { display: flex; align-items: center; justify-content: space-between; gap: 24px; }
.title { max-width: 520px; }
.title h1 { font-size: 62px; line-height: 1.25; margin: 0 0 14px; font-weight: 700; }
.title .en { direction: ltr; text-align: left; font-size: 27px; color: #ffffffcc; font-weight: 400; line-height: 1.35; }
.glyph { font-size: 240px; line-height: 1; color: #ffffff; text-shadow: 0 18px 50px #00000055; opacity: 0.94; }
.tags { display: flex; flex-wrap: wrap; gap: 12px; }
.tags span { border-radius: 12px; padding: 10px 18px; background: #ffffff14; border: 1px solid #ffffff30; font-size: 21px; }
.footer { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding-bottom: 10px; }
.footer .brand { font-size: 24px; font-weight: 700; }
.footer .brand small { display: block; direction: ltr; text-align: right; font-size: 16px; font-weight: 400; color: #ffffffb3; margin-top: 4px; }
.footer .date { text-align: left; font-size: 18px; color: #ffffffd9; direction: ltr; }
</style>
</head>
<body>
  <div class="checker top">${"<span></span>".repeat(40)}</div>
  <div class="eyebrow"><span>مسابقهٔ شطرنج · رویداد نمونه</span><span class="badge">(نمونه) · (sample)</span></div>
  <div class="hero">
    <div class="title">
      <h1>${titleFa}</h1>
      <div class="en">${titleEn}</div>
    </div>
    <div class="glyph" aria-hidden="true">${glyph}</div>
  </div>
  <div class="tags"><span>${tagFa}</span><span>${tagEn}</span><span>جزئیات در صفحهٔ مسابقه</span></div>
  <div class="footer">
    <div class="brand">میدان شطرنج<small>Chess Arena · Demo Poster</small></div>
    <div class="date">${tagEn}<br/>Sample poster asset</div>
  </div>
  <div class="checker bottom">${"<span></span>".repeat(40)}</div>
</body>
</html>`;
}

function logoHtml({ initial, nameFa, nameEn, background, accent }) {
  return `<!doctype html>
<html lang="fa" dir="ltr">
<head>
<meta charset="utf-8" />
<style>
${fontFaces}
* { box-sizing: border-box; }
html, body { margin: 0; width: 400px; height: 400px; overflow: hidden; }
body {
  position: relative;
  font-family: "Vazirmatn", Tahoma, sans-serif;
  background: radial-gradient(circle at 25% 20%, ${accent}88, transparent 45%), ${background};
  color: #ffffff;
  text-align: center;
}
.board { position: absolute; inset: 0; opacity: 0.08; background-image: conic-gradient(#fff 25%, transparent 0 50%, #fff 0 75%, transparent 0); background-size: 50px 50px; }
.frame { position: absolute; inset: 14px; border: 2px solid #ffffff33; border-radius: 18px; }
.content { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 26px; }
.knight { font-size: 124px; line-height: 1; }
.initial { font-size: 21px; letter-spacing: 0.16em; font-weight: 700; color: ${accent}; direction: ltr; }
.fa { font-size: 25px; font-weight: 700; }
.en { font-size: 14px; color: #ffffffcc; direction: ltr; }
</style>
</head>
<body>
  <div class="board"></div>
  <div class="frame"></div>
  <div class="content">
    <div class="knight">♞</div>
    <div class="initial">${initial}</div>
    <div class="fa">${nameFa}</div>
    <div class="en">${nameEn}</div>
  </div>
</body>
</html>`;
}

const regulations = documentHtml({
  titleFa: "آیین‌نامهٔ مسابقهٔ نمونه (نمونه)",
  titleEn: "Sample Tournament Regulations (sample)",
  intro:
    "این آیین‌نامه یک سند نمونه برای نسخهٔ نمایشی میدان شطرنج است. همهٔ نام‌ها، مبلغ‌ها و قوانین آن ساختگی‌اند و برای آزمودن نمایش فایل‌ها در صفحهٔ مسابقه به کار می‌روند.",
  sections: `
  <h2>۱. ساختار و سیستم بازی</h2>
  <p>مسابقه در جدول‌های اعلام‌شده در صفحهٔ رویداد برگزار می‌شود. سیستم بازی بر اساس تعداد شرکت‌کنندگان هر جدول پیش از آغاز مسابقه توسط برگزارکننده اعلام می‌شود.</p>
  <h2>۲. شرایط شرکت</h2>
  <p>هر بازیکن تنها می‌تواند در یک جدول از مسابقه ثبت‌نام کند. رعایت محدودیت‌های سنی، جنسیتی و ریتینگ هر جدول بر عهدهٔ بازیکن و برگزارکننده است. همراه داشتن کارت شناسایی یا مدارک درخواستی در روز مسابقه الزامی است.</p>
  <h2>۳. ورودیه و خوابگاه</h2>
  <p>ورودیه بر اساس نخستین قاعدهٔ فعال هر جدول محاسبه می‌شود. استفاده از خوابگاه اختیاری است و هزینهٔ آن جداگانه به مبلغ ورودیه افزوده می‌شود.</p>
  <h2>۴. زمان‌بندی و تأخیر</h2>
  <p>حاضر شدن بازیکنان پیش از آغاز هر دور الزامی است. تأخیر بیش از میزان اعلام‌شده در جدول مسابقه ممکن است به باخت دور بیانجامد. برنامهٔ زمانی در سند «برنامهٔ زمانی» منتشر می‌شود.</p>
  <h2>۵. رفتار حرفه‌ای</h2>
  <p>استفاده از تلفن همراه در سالن مسابقه ممنوع است. رفتار محترمانه با دیگر بازیکنان، داوران و میزبانان انتظار می‌رود. رأی داور در موارد انضباطی قطعی است.</p>
  <p class="ltr">Sample document only. All names, amounts and rules are fictional and exist to demonstrate file uploads and downloads in the demo.</p>
  `,
});

const prizes = documentHtml({
  titleFa: "جدول جوایز نمونه (نمونه)",
  titleEn: "Sample Prize Table (sample)",
  intro:
    "جوایز زیر نمونه و ساختگی‌اند. مبلغ‌ها به تومان و برای هر جدول جداگانه در نظر گرفته می‌شوند؛ جزئیات نهایی در صفحهٔ مسابقه و اعلام برگزارکننده آمده است.",
  sections: `
  <table>
    <thead><tr><th>رتبه</th><th>جایزهٔ جدول آزاد (نمونه)</th><th>جایزهٔ جدول بانوان (نمونه)</th><th>جایزهٔ جدول نوجوانان (نمونه)</th></tr></thead>
    <tbody>
      <tr><td>نفر اول</td><td>۱۵٬۰۰۰٬۰۰۰ تومان</td><td>۸٬۰۰۰٬۰۰۰ تومان</td><td>۵٬۰۰۰٬۰۰۰ تومان</td></tr>
      <tr><td>نفر دوم</td><td>۱۰٬۰۰۰٬۰۰۰ تومان</td><td>۵٬۰۰۰٬۰۰۰ تومان</td><td>۳٬۰۰۰٬۰۰۰ تومان</td></tr>
      <tr><td>نفر سوم</td><td>۶٬۰۰۰٬۰۰۰ تومان</td><td>۳٬۰۰۰٬۰۰۰ تومان</td><td>۲٬۰۰۰٬۰۰۰ تومان</td></tr>
      <tr><td>جوایز ویژه</td><td>بهترین بازیکن بومی: ۳٬۰۰۰٬۰۰۰ تومان</td><td>بهترین ردهٔ سنی: ۲٬۰۰۰٬۰۰۰ تومان</td><td>بهترین بازیکن زیر ۱۰ سال: ۱٬۵۰۰٬۰۰۰ تومان</td></tr>
    </tbody>
  </table>
  <h2>یادداشت</h2>
  <p>جوایز نقدی پس از پایان مسابقه و تأیید نتایج توسط برگزارکننده پرداخت می‌شود. این جدول صرفاً یک نمونهٔ نمایشی است.</p>
  <p class="ltr">Sample prize table (sample). Fictional amounts in Toman for demonstration only.</p>
  `,
});

const scheduleText = `برنامهٔ زمانی مسابقهٔ نمونه (نمونه)
Sample Tournament Schedule (sample)

روز اول
- ۰۸:۳۰ تا ۰۹:۳۰: ثبت حضور و تأیید مدارک
- ۱۰:۰۰: مراسم آغاز و قرعه‌کشی
- ۱۰:۳۰ تا ۱۴:۳۰: دور اول
- ۱۶:۰۰ تا ۲۰:۰۰: دور دوم

روز پایانی
- ۰۹:۰۰ تا ۱۳:۰۰: دور پایانی
- ۱۴:۳۰: اعلام نتایج موقت
- ۱۷:۰۰: مراسم اهدای جوایز

All times are sample times in Tehran. This schedule is fictional content for the demo (sample).
`;

const onlineScheduleText = `برنامهٔ زمانی مسابقهٔ آنلاین نمونه (نمونه)
Online Tournament Schedule (sample)

- ۱۵ دقیقه پیش از شروع: ورود به سامانه و آزمون اتصال
- دور اول تا هفتم: هر ۱۰ دقیقه، با زمان استراحت کوتاه پس از دور چهارم
- پایان مسابقه: اعلام نتایج در همین صفحه

این برنامه نمونه است و همهٔ ساعت‌ها ساختگی‌اند (نمونه / sample).
`;

const notesText = `یادداشت‌های اجرایی (نمونه)
Additional Notes (sample)

- همراه داشتن کارت شناسایی برای همهٔ شرکت‌کنندگان الزامی است.
- درخواست‌های تغییر جدول تا ۲۴ ساعت پیش از آغاز مسابقه بررسی می‌شود.
- برای هماهنگی ظرفیت اضافه یا انصراف با برگزارکننده تماس بگیرید.
- این متن یک سند نمونه برای آزمودن نمایش فایل متنی در صفحهٔ مسابقه است.

Sample text document for the demo. All details are fictional (sample).
`;

const outputs = [
  renderPdf("regulations-sample", regulations),
  renderPdf("prizes-sample", prizes),
  renderPng(
    "poster-classical-sample",
    posterHtml({
      titleFa: "قهرمانی فکری نمونه",
      titleEn: "Sample Classical Championship",
      tagFa: "فکری · حضوری",
      tagEn: "Classical · In person",
      accent: "#f2b441",
      accent2: "#46c598",
      background: "#0c2f25",
      glyph: "♞",
    }),
    800,
    1000,
  ),
  renderPng(
    "poster-rapid-sample",
    posterHtml({
      titleFa: "جام رپید نمونه",
      titleEn: "Sample Rapid Cup",
      tagFa: "رپید · حضوری",
      tagEn: "Rapid · In person",
      accent: "#8ec5ff",
      accent2: "#f2b441",
      background: "#142c4f",
      glyph: "♜",
    }),
    800,
    1000,
  ),
  renderPng(
    "poster-blitz-sample",
    posterHtml({
      titleFa: "بلیتز آزاد نمونه",
      titleEn: "Sample Open Blitz",
      tagFa: "بلیتز · حضوری",
      tagEn: "Blitz · In person",
      accent: "#ffb07a",
      accent2: "#ff6f61",
      background: "#481d1d",
      glyph: "♝",
    }),
    800,
    1000,
  ),
  renderPng(
    "poster-online-sample",
    posterHtml({
      titleFa: "بلیتز آنلاین نمونه",
      titleEn: "Sample Online Blitz",
      tagFa: "بلیتز · آنلاین",
      tagEn: "Blitz · Online",
      accent: "#7ae5d0",
      accent2: "#8bb8ff",
      background: "#17293d",
      glyph: "♛",
    }),
    800,
    1000,
  ),
  renderPng(
    "logo-meydan-sample",
    logoHtml({
      initial: "MC",
      nameFa: "میدان نمونه",
      nameEn: "Meydan Sample",
      background: "#0f6b4f",
      accent: "#f2b441",
    }),
    400,
    400,
  ),
  renderPng(
    "logo-ala-sample",
    logoHtml({
      initial: "AC",
      nameFa: "الا نمونه",
      nameEn: "Ala Sample",
      background: "#1f4e8c",
      accent: "#8ec5ff",
    }),
    400,
    400,
  ),
  renderPng(
    "logo-pars-sample",
    logoHtml({
      initial: "PC",
      nameFa: "پارس نمونه",
      nameEn: "Pars Sample",
      background: "#3f3b73",
      accent: "#f2b441",
    }),
    400,
    400,
  ),
];

await Promise.all(outputs);

writeFileSync(path.join(outDir, "schedule-sample.txt"), scheduleText, "utf8");
writeFileSync(path.join(outDir, "schedule-online-sample.txt"), onlineScheduleText, "utf8");
writeFileSync(path.join(outDir, "notes-sample.txt"), notesText, "utf8");

rmSync(tempDir, { recursive: true, force: true });

for (const name of [
  "regulations-sample.pdf",
  "prizes-sample.pdf",
  "schedule-sample.txt",
  "schedule-online-sample.txt",
  "notes-sample.txt",
  "poster-classical-sample.png",
  "poster-rapid-sample.png",
  "poster-blitz-sample.png",
  "poster-online-sample.png",
  "logo-meydan-sample.png",
  "logo-ala-sample.png",
  "logo-pars-sample.png",
]) {
  const file = path.join(outDir, name);
  console.log(`${name}: ${statSync(file).size} bytes`);
}
