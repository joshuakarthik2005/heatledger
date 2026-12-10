// Gateway CSV through the Studio's parseSeries. SIMULATED meter output only: no hardware, no real data.
//   node studio/test_gateway.js [file.csv ...]     default: the kit's sample and the Studio's 20-minute sample
const fs = require("fs"), path = require("path"), E = require("./engine.js");
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log("FAIL", m); } };
const root = path.join(__dirname, "..");
const files = process.argv.length > 2 ? process.argv.slice(2) : [path.join(root, "hardware_kit", "test", "gateway_sim_sample.csv"), path.join(__dirname, "samples", "SIMULATED_gateway_20min.csv")];
const HEAD = "Timestamp,Total_kW,Voltage_V,Current_A,PF,Freq_Hz,Samples,Energy_counter_kWh,Counter_vs_mean_pct";

for (const f of files) {
  const name = path.basename(f), text = fs.readFileSync(f, "utf8"), lines = text.split(/\r?\n/).filter(l => l.trim()), rows = lines.slice(1).map(l => l.split(","));
  ok(lines[0] === HEAD, name + ": the gateway's column header");
  // The gateway writes local clock time with no time zone, so a fixed "now" keeps the future-date check from depending on the machine running the test.
  const r = E.parseSeries(text, { now: new Date(2030, 0, 1) });
  ok(r.errors.length === 0 && !r.needsMapping, name + ": imports with no errors " + JSON.stringify(r.errors));
  ok(r.warnings.length === 0, name + ": no warnings " + JSON.stringify(r.warnings));
  ok(r.mapping.kw === "Total_kW" && r.wattsConverted === false, name + ": unit is kW, read from Total_kW, not converted from watts");
  ok(r.n >= 3, name + ": at least 3 rows");
  ok(r.step === 1, name + ": step is 1 minute (" + r.step + ")");
  ok(r.n === rows.length && r.missing === 0 && r.skipped === 0 && r.duplicates === 0 && r.gaps.length === 0, name + ": every row read, no gaps, duplicates or skipped rows");
  ok(r.dated === true, name + ": timestamps carry a date");
  ok(Array.from(r.p).every((x, i) => Math.abs(x - +rows[i][1]) < 1e-9), name + ": the values are the Total_kW column");
  // Energy. Each row is the mean kW of one minute and its counter is read at the end of that minute, so the counter
  // difference from the first row to the last covers rows 2..n. Compare it with those rows' kWh (kW x 1/60 h).
  const kwh = Array.from(r.p).slice(1).reduce((a, b) => a + b, 0) * r.step / 60, counter = +rows[rows.length - 1][7] - +rows[0][7];
  ok(counter > 0 && Math.abs(kwh - counter) <= 0.03 * counter, name + ": rows give " + kwh.toFixed(4) + " kWh, counter difference " + counter.toFixed(4) + " kWh, within 3 percent");
  console.log(name + ": " + r.n + " rows, step " + r.step + " min, rows " + kwh.toFixed(4) + " kWh vs counter " + counter.toFixed(4) + " kWh (" + (100 * (kwh - counter) / counter).toFixed(2) + "%)");
}

// The Studio's embedded copy of the sample must equal the committed CSV
if (process.argv.length === 2) {
  const S = require("./gateway_sample.js"), csv = fs.readFileSync(path.join(__dirname, "samples", "SIMULATED_gateway_20min.csv"), "utf8");
  ok(S.csv.replace(/\r/g, "") === csv.replace(/\r/g, "") && /SIMULATED/.test(S.label), "gateway_sample.js matches studio/samples/SIMULATED_gateway_20min.csv and says SIMULATED");
}
console.log(fail ? fail + " FAILED" : "GATEWAY CSV TESTS PASS");
process.exit(fail ? 1 : 0);
