import Papa from "papaparse";
import type { Database } from "sql.js";
import { QueryError, type Cell } from "./workspace.ts";

/** Loads a CSV file into one table. Types come from the values; examples go into the schema as comments, for the model to read. */
export function importCsv(db: Database, text: string) {
  const { data, errors } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" });
  const broken = errors.find((e) => e.type !== "Delimiter");
  if (broken) throw new QueryError(`The CSV file is broken${broken.row === undefined ? "" : ` at line ${broken.row + 1}`}: ${broken.message}`);
  if (data.length < 2) throw new QueryError("The CSV file needs a header line and at least one row.");
  const [header, ...lines] = data;
  const names = columnNames(header);
  const uneven = lines.findIndex((line) => line.length !== names.length);
  if (uneven >= 0) throw new QueryError(`Line ${uneven + 2} has ${lines[uneven].length} values, the header has ${names.length}.`);

  const columns = names.map((name, i) => ({ name, ...readColumn(lines.map((line) => line[i].trim())) }));
  const definitions = columns.map(({ name, type, values }, i) => {
    const examples = [...new Set(values.filter((v) => v !== null))].slice(0, 3).map((v) => String(v).replace(/\s+/g, " ").slice(0, 40));
    return `  "${name}" ${type}${i < columns.length - 1 ? "," : ""} -- "${header[i].replace(/\s+/g, " ")}", for example: ${examples.join("; ")}`;
  });
  db.run(`CREATE TABLE data (\n${definitions.join("\n")}\n)`);
  const insert = db.prepare(`INSERT INTO data VALUES (${names.map(() => "?").join(",")})`);
  db.run("BEGIN");
  for (let r = 0; r < lines.length; r++) insert.run(columns.map((c) => c.values[r]));
  db.run("COMMIT");
  insert.free();
}

function columnNames(header: string[]): string[] {
  const seen = new Map<string, number>();
  return header.map((title, i) => {
    const base = title.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || `column_${i + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
}

const NUMBER = /^-?[$€£]?-?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?%?$/;
const SLASH_DATE = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/;

function readColumn(raw: string[]): { type: "REAL" | "TEXT"; values: Cell[] } {
  const filled = raw.filter((v) => v !== "");
  // Codes such as 00123 stay text.
  if (filled.length && filled.every((v) => NUMBER.test(v) && !/^0\d/.test(v))) return { type: "REAL", values: raw.map((v) => (v === "" ? null : Number(v.replace(/[$€£,%]/g, "")))) };
  const dates = filled.map((v) => v.match(SLASH_DATE));
  if (filled.length && dates.every((d) => d !== null)) {
    const dayFirst = dates.some((d) => Number(d[1]) > 12);
    const monthFirst = dates.some((d) => Number(d[2]) > 12);
    // 03/04/2026 alone could be March or April. Convert only when the column shows which part is the day.
    if (dayFirst !== monthFirst) {
      const iso = (v: string) => {
        const [, a, b, year] = v.match(SLASH_DATE)!;
        return `${year}-${(dayFirst ? b : a).padStart(2, "0")}-${(dayFirst ? a : b).padStart(2, "0")}`;
      };
      return { type: "TEXT", values: raw.map((v) => (v === "" ? null : iso(v))) };
    }
  }
  return { type: "TEXT", values: raw.map((v) => (v === "" ? null : v)) };
}
