/**
 * Sample dataset for the BizMind AI MVP.
 * In production these shapes are served by the Express + MongoDB backend
 * (see `backend/models`) — the field names intentionally match the schemas.
 */

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);

export const compact = (n: number) =>
  new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export const kpis = {
  healthScore: 82,
  aiScore: 74,
  revenue: 12_480_000,
  expenses: 8_120_000,
  netProfit: 4_360_000,
  customers: 348,
  vendors: 96,
  fraudAlerts: 7,
  revenueDelta: 12.4,
  expenseDelta: -3.1,
  profitDelta: 18.6,
  customerDelta: 5.2,
};

export const monthly = [
  { month: "Apr", revenue: 820, expenses: 610, profit: 210 },
  { month: "May", revenue: 905, expenses: 640, profit: 265 },
  { month: "Jun", revenue: 870, expenses: 655, profit: 215 },
  { month: "Jul", revenue: 1010, expenses: 690, profit: 320 },
  { month: "Aug", revenue: 1140, expenses: 720, profit: 420 },
  { month: "Sep", revenue: 1080, expenses: 745, profit: 335 },
  { month: "Oct", revenue: 1230, expenses: 780, profit: 450 },
  { month: "Nov", revenue: 1320, expenses: 810, profit: 510 },
  { month: "Dec", revenue: 1465, expenses: 870, profit: 595 },
  { month: "Jan", revenue: 1390, expenses: 845, profit: 545 },
  { month: "Feb", revenue: 1520, expenses: 900, profit: 620 },
  { month: "Mar", revenue: 1680, expenses: 955, profit: 725 },
];

export const expenseBreakdown = [
  { name: "Raw Material", value: 3200 },
  { name: "Payroll", value: 2400 },
  { name: "Logistics", value: 1150 },
  { name: "Marketing", value: 780 },
  { name: "Utilities", value: 590 },
];

export const forecastSeries = [
  { day: "D+0", actual: 1680, predicted: 1680, upper: 1680, lower: 1680 },
  { day: "D+15", predicted: 1735, upper: 1830, lower: 1640 },
  { day: "D+30", predicted: 1802, upper: 1935, lower: 1670 },
  { day: "D+45", predicted: 1866, upper: 2040, lower: 1692 },
  { day: "D+60", predicted: 1948, upper: 2170, lower: 1726 },
  { day: "D+75", predicted: 2015, upper: 2290, lower: 1740 },
  { day: "D+90", predicted: 2104, upper: 2430, lower: 1778 },
];

export const growthSeries = monthly.map((m, i) => ({
  month: m.month,
  growth: Number((((m.revenue - 820) / 820) * 100).toFixed(1)),
  index: 100 + i * 4.5,
}));

export const riskDistribution = [
  { name: "Low", value: 612 },
  { name: "Medium", value: 184 },
  { name: "High", value: 47 },
  { name: "Critical", value: 9 },
];

export type TxnStatus = "Completed" | "Pending" | "Flagged" | "Failed";

export type Transaction = {
  id: string;
  date: string;
  party: string;
  category: string;
  type: "Credit" | "Debit";
  amount: number;
  status: TxnStatus;
  risk: "Low" | "Medium" | "High";
};

export const transactions: Transaction[] = [
  { id: "TXN-10241", date: "2026-08-05", party: "Arvind Textiles", category: "Sales", type: "Credit", amount: 480000, status: "Completed", risk: "Low" },
  { id: "TXN-10240", date: "2026-08-05", party: "Skyline Logistics", category: "Logistics", type: "Debit", amount: 92500, status: "Pending", risk: "Medium" },
  { id: "TXN-10239", date: "2026-08-04", party: "Unknown Vendor 88", category: "Consulting", type: "Debit", amount: 745000, status: "Flagged", risk: "High" },
  { id: "TXN-10238", date: "2026-08-04", party: "Meridian Retail", category: "Sales", type: "Credit", amount: 312000, status: "Completed", risk: "Low" },
  { id: "TXN-10237", date: "2026-08-03", party: "Nova Packaging", category: "Raw Material", type: "Debit", amount: 168400, status: "Completed", risk: "Low" },
  { id: "TXN-10236", date: "2026-08-03", party: "Bluewave Exports", category: "Sales", type: "Credit", amount: 921000, status: "Completed", risk: "Medium" },
  { id: "TXN-10235", date: "2026-08-02", party: "Zenith Ads", category: "Marketing", type: "Debit", amount: 54000, status: "Failed", risk: "Low" },
  { id: "TXN-10234", date: "2026-08-02", party: "Kaveri Steel", category: "Raw Material", type: "Debit", amount: 388000, status: "Completed", risk: "Low" },
  { id: "TXN-10233", date: "2026-08-01", party: "Orbit Software", category: "Software", type: "Debit", amount: 129000, status: "Pending", risk: "Medium" },
  { id: "TXN-10232", date: "2026-08-01", party: "Sunrise Distributors", category: "Sales", type: "Credit", amount: 655000, status: "Completed", risk: "Low" },
  { id: "TXN-10231", date: "2026-07-31", party: "Cipher Consulting", category: "Consulting", type: "Debit", amount: 899000, status: "Flagged", risk: "High" },
  { id: "TXN-10230", date: "2026-07-31", party: "Greenline Farms", category: "Raw Material", type: "Debit", amount: 213000, status: "Completed", risk: "Low" },
];

export type Invoice = {
  number: string;
  vendor: string;
  gst: string;
  amount: number;
  status: "Paid" | "Pending" | "Overdue" | "Processing";
  uploadedAt: string;
  ocr: "Extracted" | "Queued" | "Review";
};

export const invoices: Invoice[] = [
  { number: "INV-2026-0431", vendor: "Kaveri Steel", gst: "29ABCDE1234F1Z5", amount: 388000, status: "Paid", uploadedAt: "2026-08-02", ocr: "Extracted" },
  { number: "INV-2026-0430", vendor: "Nova Packaging", gst: "27AAECN9988K1ZP", amount: 168400, status: "Pending", uploadedAt: "2026-08-03", ocr: "Extracted" },
  { number: "INV-2026-0429", vendor: "Skyline Logistics", gst: "07AAFCS4455M1Z2", amount: 92500, status: "Overdue", uploadedAt: "2026-07-24", ocr: "Review" },
  { number: "INV-2026-0428", vendor: "Orbit Software", gst: "36AAGCO1122H1ZQ", amount: 129000, status: "Processing", uploadedAt: "2026-08-04", ocr: "Queued" },
  { number: "INV-2026-0427", vendor: "Zenith Ads", gst: "19AAHCZ7788L1ZR", amount: 54000, status: "Paid", uploadedAt: "2026-07-29", ocr: "Extracted" },
  { number: "INV-2026-0426", vendor: "Cipher Consulting", gst: "24AAJCC3344P1ZT", amount: 899000, status: "Overdue", uploadedAt: "2026-07-18", ocr: "Review" },
];

export const fraudAlerts = [
  { id: "ALR-901", title: "Duplicate vendor payment detected", detail: "Cipher Consulting billed twice within 48h", severity: "Critical", time: "12m ago" },
  { id: "ALR-900", title: "Unusual invoice amount", detail: "745% above vendor's 6-month median", severity: "High", time: "1h ago" },
  { id: "ALR-899", title: "New payee added off-hours", detail: "Payee created at 02:41 IST by accountant role", severity: "Medium", time: "5h ago" },
  { id: "ALR-898", title: "GST number mismatch", detail: "INV-2026-0429 GSTIN not found in registry", severity: "High", time: "9h ago" },
  { id: "ALR-897", title: "Round-figure clustering", detail: "9 payments of exactly ₹50,000 in one day", severity: "Medium", time: "1d ago" },
];

export const heatmap = [
  { label: "Mon", cells: [4, 9, 22, 61, 18, 7] },
  { label: "Tue", cells: [6, 14, 31, 44, 12, 3] },
  { label: "Wed", cells: [3, 8, 19, 72, 26, 11] },
  { label: "Thu", cells: [9, 21, 38, 55, 15, 5] },
  { label: "Fri", cells: [12, 27, 49, 88, 34, 16] },
  { label: "Sat", cells: [2, 5, 11, 24, 8, 2] },
];

export const heatmapCols = ["00-04", "04-08", "08-12", "12-16", "16-20", "20-24"];

export const upcomingPayments = [
  { party: "Skyline Logistics", due: "Aug 09", amount: 92500, status: "Overdue" },
  { party: "Orbit Software", due: "Aug 12", amount: 129000, status: "Due soon" },
  { party: "Nova Packaging", due: "Aug 18", amount: 168400, status: "Scheduled" },
  { party: "Greenline Farms", due: "Aug 22", amount: 213000, status: "Scheduled" },
];

export const topCustomers = [
  { name: "Bluewave Exports", value: 3120000, share: 26 },
  { name: "Meridian Retail", value: 2380000, share: 20 },
  { name: "Sunrise Distributors", value: 1890000, share: 15 },
  { name: "Arvind Textiles", value: 1420000, share: 12 },
];

export const topVendors = [
  { name: "Kaveri Steel", value: 2210000, share: 27 },
  { name: "Nova Packaging", value: 1480000, share: 18 },
  { name: "Skyline Logistics", value: 980000, share: 12 },
  { name: "Orbit Software", value: 760000, share: 9 },
];

export const riskFactors = [
  { factor: "Liquidity", score: 78 },
  { factor: "Credit Exposure", score: 64 },
  { factor: "Vendor Concentration", score: 41 },
  { factor: "Compliance", score: 88 },
  { factor: "Fraud Exposure", score: 57 },
  { factor: "Market Volatility", score: 69 },
];

export const notifications = [
  { id: 1, type: "AI Alert", title: "AI detected margin compression in Logistics", time: "6m ago" },
  { id: 2, type: "Fraud Alert", title: "Duplicate vendor payment flagged", time: "12m ago" },
  { id: 3, type: "Payment Due", title: "Skyline Logistics ₹92,500 overdue", time: "2h ago" },
  { id: 4, type: "Invoice Processed", title: "INV-2026-0431 OCR extraction complete", time: "5h ago" },
  { id: 5, type: "Forecast Ready", title: "90-day cash flow forecast generated", time: "1d ago" },
];
