export type PayslipDeduction = { key: string; label: string; amount: number };

function decodeHtml(value: string) {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function amount(value: string) {
  const match = value.match(/(?:PKR|Rs\.?|₨)?\s*(-?\(?\d[\d,]*(?:\.\d{1,2})?\)?)/i);
  if (!match) return null;
  const negative = match[1].startsWith("-") || (match[1].startsWith("(") && match[1].endsWith(")"));
  const parsed = Number(match[1].replace(/[(),-]/g, ""));
  return Number.isFinite(parsed) ? (negative ? -parsed : parsed) : null;
}

const fields = [
  { key: "gross", label: "Gross salary", pattern: /\bgross\s*(?:salary|pay|earning|amount)?\b/i },
  { key: "net", label: "Net salary", pattern: /\bnet\s*(?:salary|pay|amount|payable)?\b/i },
  { key: "total", label: "Total deductions", pattern: /\btotal\s*deduction(?:s)?\b/i },
  { key: "absence", label: "Absence deduction", pattern: /\b(?:absent|absence)\s*(?:days?\s*)?(?:deduction|deducted|amount|cut)?\b/i },
  { key: "late", label: "Late deduction", pattern: /\blate\s*(?:days?\s*)?(?:deduction|deducted|amount|cut)?\b/i },
  { key: "food", label: "Food allowance deduction", pattern: /\b(?:food|meal|mess)\s*(?:allowance\s*)?(?:deduction|deducted|recovery|amount|cut)?\b/i },
  { key: "tax", label: "Income tax", pattern: /\b(?:income\s*)?tax\b/i },
  { key: "loan", label: "Loan deduction", pattern: /\bloan\s*(?:deduction|installment|amount)?\b/i },
  { key: "advance", label: "Advance deduction", pattern: /\badvance\s*(?:salary\s*)?(?:deduction|recovery|amount)?\b/i },
  { key: "provident", label: "Provident fund", pattern: /\b(?:provident\s*fund|p\.?f\.?)\b/i },
  { key: "eobi", label: "EOBI", pattern: /\beobi\b/i },
  { key: "other", label: "Other deductions", pattern: /\bother\s*deduction(?:s)?\b/i },
] as const;

export function extractPayslipDeductions(html: string) {
  const cells = [...html.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((match) => decodeHtml(match[1])).filter(Boolean);
  const pageText = decodeHtml(html);
  const values = new Map<string, number>();
  for (const field of fields) {
    const index = cells.findIndex((cell) => field.pattern.test(cell));
    if (index >= 0) {
      for (let offset = 1; offset <= 3 && index + offset < cells.length; offset += 1) {
        const parsed = amount(cells[index + offset]);
        if (parsed !== null) { values.set(field.key, parsed); break; }
      }
    }
    if (!values.has(field.key)) {
      const labelMatch = pageText.match(field.pattern);
      if (labelMatch?.index !== undefined) {
        const parsed = amount(pageText.slice(labelMatch.index + labelMatch[0].length, labelMatch.index + labelMatch[0].length + 80));
        if (parsed !== null) values.set(field.key, parsed);
      }
    }
  }
  const grossSalary = values.get("gross") ?? null;
  const netSalary = values.get("net") ?? null;
  const explicitTotal = values.get("total") ?? null;
  const totalDeductions = explicitTotal ?? (grossSalary !== null && netSalary !== null ? Math.max(0, grossSalary - netSalary) : null);
  const deductions: PayslipDeduction[] = fields
    .filter((field) => !["gross", "net", "total"].includes(field.key) && values.has(field.key))
    .map((field) => ({ key: field.key, label: field.label, amount: Math.abs(values.get(field.key) ?? 0) }));
  return { grossSalary, netSalary, totalDeductions, totalSource: explicitTotal !== null ? "payslip" as const : totalDeductions !== null ? "gross-minus-net" as const : null, deductions };
}
