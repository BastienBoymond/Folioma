import { readSheet } from "read-excel-file/node";

export async function readEtfWorkbook(bytes: Uint8Array): Promise<string[][]> {
  const rows = await readSheet(Buffer.from(bytes));
  if (!rows.length || rows.length > 10000 || rows.some(row => row.length > 30)) throw new Error("Format de composition Excel non reconnu");
  return rows.map(row => row.map(value => {
    if (value === null || value === undefined) return "";
    if (typeof value === "string" || typeof value === "number") return String(value).trim();
    throw new Error("Cellule de composition Excel non prise en charge");
  }));
}
