// Writes docs/plant-a-pilot-report.html: a one-page report computed from the files in data/plant-a.
//   node tools/plant_report.js           write it
//   node tools/plant_report.js --check   exit 1 if the committed report differs from what the data gives
const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
const E = require(path.join(root, "studio", "engine.js")), P = require(path.join(root, "studio", "plant.js"));
const OUT = path.join(root, "docs", "plant-a-pilot-report.html");

function build() {
  const texts = {}; for (const k in P.FILES) texts[k] = fs.readFileSync(path.join(root, "data", "plant-a", P.FILES[k]), "utf8");
  const A = P.analyse(E, texts), s = A.series, t = A.time, n = A.note;
  const f = (x, d) => Number(x).toFixed(d === undefined ? 1 : d);
  const esc = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const table = (head, rows) => "<table><tr>" + head.map(h => "<th>" + h + "</th>").join("") + "</tr>" + rows.map(r => "<tr>" + r.map(c => "<td>" + c + "</td>").join("") + "</tr>").join("") + "</table>";
  const log = (name, x) => [name, x.heats, f(x.kwh, 0), f(x.tonnes, 2), f(x.kwh_t)];
  return "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><title>HeatLedger pilot report: Plant A</title><style>" +
    "@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:9.5pt/1.35 system-ui,Segoe UI,Roboto,Arial,sans-serif;color:#111;background:#fff;margin:0 auto;padding:14px;max-width:190mm}" +
    "h1{font-size:16pt;margin:0 0 2px}h2{font-size:11pt;margin:10px 0 4px;border-bottom:1px solid #999}table{width:100%;border-collapse:collapse;font-size:8.8pt}th,td{border-bottom:1px solid #bbb;padding:2px 4px;text-align:right}" +
    "th:first-child,td:first-child{text-align:left}th{background:#eee}.w{border:1px solid #a60;background:#fff4e5;padding:4px 8px;margin:6px 0}.pl{display:block;font-size:13pt;font-weight:700;color:#000;background:#ffe2b0;border:2px solid #a60;padding:6px 8px;margin:6px 0}ul{margin:2px 0 0 18px;padding:0}</style></head><body>\n" +
    "<h1>HeatLedger pilot report: Plant A</h1><div>One induction foundry, identity withheld at the plant's request. Every figure below is computed from the files in data/plant-a.</div>\n" +
    "<div class=\"w\"><b>Heat logs: plant-supplied, not independently audited. Analyzer series: plant-supplied analyzer export (not independently audited).</b><br>Analyzer values: " + esc(n) + ".</div><div class=\"pl\">" + esc(P.SOURCE_LINE) + "</div>\n" +
    "<h2>Heat logs, 27 Nov to 7 Dec 2026</h2>" + table(["Log", "Heats", "Panel kWh", "Charge t", "kWh/t"], [log("27-29 Nov", A.log1), log("29 Nov-7 Dec", A.log2), log("Both", A.all)]) + "\n" +
    "<h2>Analyzer export, 27-29 Nov (" + esc(n) + ")</h2>" + table(["Quantity", "Value"], [
      ["One-minute rows; time gaps; rows with kVA below kW", s.rows + "; " + s.gaps + "; " + s.kvaBelowKw],
      ["Energy, as recorded", f(s.rawKwh, 0) + " kWh"], ["Energy after the factor", f(s.correctedKwh, 0) + " kWh"],
      ["kWh/t after the factor", f(s.correctedKwhT)], ["Peak power after the factor", f(s.peakKw, 0) + " kW (rated " + P.PLANT.rated + " kW)"],
      ["Current, derived from kVA and voltage after the factor (the file has no current column)", "at most " + f(s.derivedAmps, 0) + " A"], ["Mean power between heats after the factor", f(s.betweenKw) + " kW"]]) + "\n" +
    "<h2>Time and holding (heat logs)</h2>" + table(["Quantity", "Value"], [
      ["Melt duration, " + t.durations + " heats", "mean " + f(t.durMean) + " min, median " + f(t.durMedian, 0) + " (range " + t.durMin + " to " + t.durMax + ")"],
      ["Gap between heats, " + t.gaps + " gaps", "mean " + f(t.gapMean) + " min, median " + f(t.gapMedian, 0) + "; " + t.longGaps.length + " gaps over 4 h are included"],
      ["Time anomaly, left out of duration and gap figures only", t.excluded.map(x => x.replace("H-2411-", "H-")).join(", ")],
      ["Logged holding, 27-29 Nov", A.hold1.total + " min; over 15 min on " + A.hold1.over15.length + " heats (" + f(A.hold1.over15KwhT) + " kWh/t against " + f(A.hold1.restKwhT) + ")"],
      ["Logged holding, 29 Nov-7 Dec", A.hold2.total + " min; over 15 min on " + A.hold2.over15.length + " heats (" + f(A.hold2.over15KwhT) + " kWh/t against " + f(A.hold2.restKwhT) + ")"]]) + "\n" +
    "<h2>Data checks, 29 heats and analyzer series (" + esc(n) + ")</h2>" + table(["Check", "Result"], A.checks.checks.map(c => [c.n + ". " + esc(c.title), c.status])) + (E.reconLine(A.checks, "analyzer") ? "<div><b>" + esc(E.reconLine(A.checks, "analyzer")) + "</b></div>" : "") +
    "<div>Overall: " + A.checks.verdict + ". Check 1 warns on the last heat, H-115; the plant's log remark attributes that short heat to a power cut for analyzer removal at 05:40. These checks only flag inconsistencies; they do not show that the data is genuine, and a PASS does not confirm the panel log. The two datasets are not treated as independent of each other.</div>\n" +
    "<h2>Limits</h2><ul><li>One plant, 128 heats. The analyzer covers 29 of them; the other 99 rest on the plant's log alone.</li><li>The 1.5 scale factor and the correction are plant-stated, not independently checked.</li>" +
    "<li>Nothing here is audited, certified or independently verified. See data/plant-a/README.md for known limitations.</li><li>Higher kWh/t on long-hold heats is an observation, not proof that holding caused it.</li></ul>\n</body></html>\n";
}

if (require.main === module) {
  const html = build();
  if (process.argv.includes("--check")) { const same = fs.existsSync(OUT) && fs.readFileSync(OUT, "utf8").replace(/\r\n/g, "\n") === html; console.log(same ? "report matches the data" : "report is out of date; run: node tools/plant_report.js"); process.exit(same ? 0 : 1); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, html); console.log("wrote", path.relative(root, OUT));
}
module.exports = { build, OUT };
