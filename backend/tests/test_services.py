from __future__ import annotations

import shutil
import unittest

from app.services.anomaly import analyze_anomalies
from app.services.chat import calculate
from app.services.forecast import forecast_series


class ChatCalculationTests(unittest.TestCase):
    def ask(self, question: str, dataset: dict) -> dict:
        return calculate({"workspaceId": "ws-test", "question": question, "activeDatasetId": dataset["id"], "datasets": [dataset]})

    def test_inventory_sales_percentage_uses_requested_date_and_actual_rows(self):
        dataset = {
            "id": "inventory-1", "workspaceId": "ws-test", "fileName": "inventory.xlsx",
            "reportDate": "2026-09-15", "datasetType": "Shop Inventory", "categoryColumn": "Item",
            "columnMappings": {"category": "Item", "date": "Date", "quantityPurchased": "Purchased", "quantitySold": "Sold", "remainingQuantity": "Remaining"},
            "rows": [
                {"Item": "Ragi flour", "Date": "2026-09-15", "Purchased": 100, "Sold": 75, "Remaining": 25},
                {"Item": "Rice", "Date": "2026-09-15", "Purchased": 200, "Sold": 100, "Remaining": 100},
                {"Item": "Ragi flour", "Date": "2026-09-16", "Purchased": 50, "Sold": 50, "Remaining": 0},
            ],
        }
        result = self.ask("Which item has the highest sales percentage on Sep 15 2026?", dataset)
        self.assertEqual(result["sourceDatasetId"], "inventory-1")
        self.assertIn("Ragi flour", result["answer"])
        self.assertIn("75.00%", result["answer"])
        self.assertNotIn("100.00%", result["answer"])

    def test_inventory_remaining_stock_is_calculated(self):
        dataset = {
            "id": "inventory-2", "workspaceId": "ws-test", "fileName": "stock.csv", "reportDate": "2026-09-15",
            "datasetType": "Inventory", "categoryColumn": "Item",
            "columnMappings": {"category": "Item", "remainingQuantity": "Stock Left"},
            "rows": [{"Item": "Rice", "Stock Left": 28}, {"Item": "Wheat", "Stock Left": 12}],
        }
        result = self.ask("How much remaining stock does rice have on 2026-09-15?", dataset)
        self.assertIn("28.00", result["answer"])
        self.assertIn("Rice", result["answer"])

    def test_school_subject_percentage(self):
        dataset = {
            "id": "school-1", "workspaceId": "ws-test", "fileName": "marks.xlsx", "reportDate": "2026-09-15",
            "datasetType": "School Marks", "categoryColumn": "Student",
            "columnMappings": {"category": "Student", "subjectColumns": ["English", "Maths", "Science", "Social"]},
            "rows": [
                {"Student": "Anu", "English": 90, "Maths": 80, "Science": 85, "Social": 95},
                {"Student": "Banu", "English": 70, "Maths": 90, "Science": 80, "Social": 85},
            ],
        }
        result = self.ask("Which student has the highest percentage?", dataset)
        self.assertIn("Anu", result["answer"])
        self.assertIn("87.50%", result["answer"])

    def test_school_total_maximum_marks_is_used_as_total_denominator(self):
        dataset = {
            "id": "school-2", "workspaceId": "ws-test", "fileName": "marks-total.xlsx", "reportDate": "2026-09-15",
            "datasetType": "School Marks", "categoryColumn": "Student",
            "columnMappings": {"category": "Student", "subjectColumns": ["English", "Maths", "Science", "Social"], "maximumMarks": "Total Maximum"},
            "rows": [
                {"Student": "Asha", "English": 90, "Maths": 80, "Science": 85, "Social": 95, "Total Maximum": 400},
                {"Student": "Bhavana", "English": 70, "Maths": 90, "Science": 80, "Social": 85, "Total Maximum": 400},
            ],
        }
        result = self.ask("Which student has the highest percentage?", dataset)
        self.assertIn("Asha", result["answer"])
        self.assertIn("87.50%", result["answer"])

    def test_hospital_case_share(self):
        dataset = {
            "id": "hospital-1", "workspaceId": "ws-test", "fileName": "cases.csv", "reportDate": "2026-09-15",
            "datasetType": "Hospital Disease Cases", "categoryColumn": "Disease",
            "columnMappings": {"category": "Disease", "primaryMetric": "Cases"},
            "rows": [{"Disease": "Dengue", "Cases": 30}, {"Disease": "Malaria", "Cases": 20}],
        }
        result = self.ask("Which disease has the highest percentage of cases?", dataset)
        self.assertIn("Dengue", result["answer"])
        self.assertIn("60.00%", result["answer"])

    def test_weather_condition_by_place(self):
        dataset = {
            "id": "weather-1", "workspaceId": "ws-test", "fileName": "weather.xlsx", "reportDate": "2026-09-15",
            "datasetType": "Weather", "categoryColumn": "Condition",
            "columnMappings": {"category": "Condition", "weather": "Condition", "location": "Place"},
            "rows": [
                {"Condition": "Rainy", "Place": "Bengaluru"},
                {"Condition": "Sunny", "Place": "Mysuru"},
                {"Condition": "Rainy", "Place": "Bengaluru"},
            ],
        }
        result = self.ask("Which weather is most common and in which place?", dataset)
        self.assertIn("Rainy", result["answer"])
        self.assertIn("Bengaluru", result["answer"])
        self.assertIn("2 record", result["answer"])

    def test_bank_largest_transaction(self):
        dataset = {
            "id": "bank-1", "workspaceId": "ws-test", "fileName": "bank.xlsx", "reportDate": "2026-09-15",
            "datasetType": "Bank Statement", "categoryColumn": "Description",
            "columnMappings": {"category": "Description", "amount": "Amount"},
            "rows": [{"Description": "Rent", "Amount": 10000}, {"Description": "Salary", "Amount": 25000}],
        }
        result = self.ask("Which bank transaction has the most money?", dataset)
        self.assertIn("Salary", result["answer"])
        self.assertIn("25,000.00", result["answer"])

    def test_bank_statement_compares_separate_debit_and_credit_columns(self):
        dataset = {
            "id": "bank-2", "workspaceId": "ws-test", "fileName": "bank-separate-columns.xlsx", "reportDate": "2026-09-15",
            "datasetType": "Bank Statement", "categoryColumn": "Narration",
            "columnMappings": {"category": "Narration", "date": "Date", "debit": "Debit", "credit": "Credit"},
            "rows": [
                {"Narration": "Office rent", "Date": "2026-09-15", "Debit": 18000, "Credit": 0},
                {"Narration": "Customer payment", "Date": "2026-09-15", "Debit": 0, "Credit": 42000},
                {"Narration": "Equipment", "Date": "2026-09-15", "Debit": 55000, "Credit": 0},
            ],
        }
        result = self.ask("Which bank transaction has the most money on Sep 15 2026?", dataset)
        self.assertIn("Equipment", result["answer"])
        self.assertIn("55,000.00", result["answer"])
        self.assertIn("debit", result["answer"])

    def test_missing_date_does_not_fabricate_answer(self):
        dataset = {
            "id": "inventory-3", "workspaceId": "ws-test", "fileName": "stock.xlsx", "reportDate": "2026-09-15",
            "datasetType": "Inventory", "categoryColumn": "Item", "columnMappings": {"category": "Item"},
            "rows": [{"Item": "Rice", "Sold": 10}],
        }
        result = self.ask("Which item sold most on 2026-10-01?", dataset)
        self.assertIn("could not find", result["answer"].lower())
        self.assertIsNone(result["sourceDatasetId"])


class AnomalyDetectionTests(unittest.TestCase):
    def test_cross_upload_duplicate_invoice_is_flagged(self):
        payload = {
            "id": "current", "workspaceId": "ws-test", "datasetType": "Purchase Invoices",
            "categoryColumn": "Vendor", "columnMappings": {"vendor": "Vendor", "invoiceNumber": "Invoice No", "amount": "Amount"},
            "historyRows": [{"Vendor": "ABC Traders", "Invoice No": "INV-100", "Amount": 12000}],
            "rows": [{"Vendor": "ABC Traders", "Invoice No": "INV-100", "Amount": 12000}],
        }
        result = analyze_anomalies(payload)
        self.assertEqual(result["anomalyCount"], 1)
        self.assertIn("Possible duplicate invoice", result["anomalies"][0]["title"])
        self.assertAlmostEqual(result["anomalyRate"], 100.0)

    def test_split_payment_rule_requires_explicit_threshold(self):
        rows = [
            {"Vendor": "ABC", "Date": "2026-09-15", "Amount": 49000},
            {"Vendor": "ABC", "Date": "2026-09-15", "Amount": 48000},
        ]
        base = {"id": "split-1", "workspaceId": "ws-test", "datasetType": "Purchases", "columnMappings": {"vendor": "Vendor", "date": "Date", "amount": "Amount"}, "rows": rows}
        without_limit = analyze_anomalies(base)
        with_limit = analyze_anomalies({**base, "approvalLimit": 50000})
        self.assertEqual(without_limit["anomalyCount"], 0)
        self.assertEqual(with_limit["anomalyCount"], 2)
        self.assertTrue(all("split" in a["title"].lower() for a in with_limit["anomalies"]))

    def test_anomaly_rate_is_calculated_and_grouped_by_dataset_category(self):
        result = analyze_anomalies({
            "id": "stock-2", "workspaceId": "ws-test", "categoryColumn": "Item",
            "columnMappings": {"quantityPurchased": "Purchased", "quantitySold": "Sold"},
            "rows": [
                {"Item": "Rice", "Purchased": 10, "Sold": 12},
                {"Item": "Rice", "Purchased": 20, "Sold": 10},
                {"Item": "Wheat", "Purchased": 5, "Sold": 6},
            ],
        })
        self.assertEqual(result["anomalyCount"], 2)
        self.assertAlmostEqual(result["anomalyRate"], 66.67, places=2)
        by_category = {item["name"]: item for item in result["byCategory"]}
        self.assertEqual(by_category["Rice"]["total"], 2)
        self.assertEqual(by_category["Rice"]["flagged"], 1)
        self.assertAlmostEqual(by_category["Rice"]["rate"], 50.0)
        self.assertAlmostEqual(by_category["Wheat"]["rate"], 100.0)

    def test_inventory_inconsistency_is_flagged(self):
        result = analyze_anomalies({
            "id": "stock-1", "workspaceId": "ws-test", "categoryColumn": "Item",
            "columnMappings": {"quantityPurchased": "Purchased", "quantitySold": "Sold", "remainingQuantity": "Remaining"},
            "rows": [{"Item": "Rice", "Purchased": 10, "Sold": 12, "Remaining": -2}],
        })
        self.assertEqual(result["anomalyCount"], 1)
        self.assertIn("exceeds", result["anomalies"][0]["title"].lower())
        self.assertAlmostEqual(result["anomalyRate"], 100.0)

    def test_selected_report_date_does_not_discard_rows_with_earlier_transaction_dates(self):
        result = analyze_anomalies({
            "id": "nov-six-upload", "workspaceId": "ws-test", "reportDate": "2026-11-06",
            "datasetType": "Invoice Duplicate Test", "categoryColumn": "Vendor",
            "columnMappings": {"date": "Transaction Date", "amount": "Invoice Amount", "vendor": "Vendor", "invoiceNumber": "Invoice Number", "gstNumber": "Vendor GSTIN"},
            "rows": [
                {"Transaction Date": "2026-09-10", "Invoice Number": "INV-1", "Vendor": "ABC", "Vendor GSTIN": "GST-1", "Invoice Amount": 1000},
                {"Transaction Date": "2026-09-11", "Invoice Number": "INV-1", "Vendor": "ABC", "Vendor GSTIN": "GST-1", "Invoice Amount": 1000},
            ],
        })
        self.assertEqual(result["totalRecords"], 2)
        self.assertEqual(result["anomalyCount"], 1)
        self.assertAlmostEqual(result["anomalyRate"], 50.0)


class ForecastTests(unittest.TestCase):
    def test_requires_three_distinct_months(self):
        rows = [{"Date": "2026-01-15", "Sales": 100}, {"Date": "2026-02-15", "Sales": 120}]
        result = forecast_series(rows, "Date", "Sales", 30)
        self.assertEqual(result["status"], "insufficient_data")
        self.assertEqual(result["observations"], 2)

    def test_monthly_trend_returns_labeled_projection(self):
        rows = [
            {"Date": "2026-01-15", "Sales": 100},
            {"Date": "2026-02-15", "Sales": 120},
            {"Date": "2026-03-15", "Sales": 140},
        ]
        result = forecast_series(rows, "Date", "Sales", 30)
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["observations"], 3)
        self.assertEqual(len(result["forecast"]), 1)
        self.assertEqual(result["forecast"][0]["date"], "2026-04-30")
        self.assertIn("not a guaranteed outcome", result["disclaimer"].lower())


@unittest.skipUnless(shutil.which("tesseract"), "Tesseract executable is required for OCR integration test")
class OcrTests(unittest.TestCase):
    def test_invoice_image_returns_draft_fields_for_human_review(self):
        from io import BytesIO
        from PIL import Image, ImageDraw, ImageFont
        from app.services.ocr import extract_document

        image = Image.new("RGB", (1200, 600), "white")
        draw = ImageDraw.Draw(image)
        try:
            font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 36)
        except OSError:
            font = None
        draw.text((50, 40), "TAX INVOICE", fill="black", font=font)
        draw.text((50, 110), "Vendor: ABC Traders", fill="black", font=font)
        draw.text((50, 180), "Invoice No: INV-2026-101", fill="black", font=font)
        draw.text((50, 250), "Invoice Date: 15/09/2026", fill="black", font=font)
        draw.text((50, 320), "Subtotal: 10000.00", fill="black", font=font)
        draw.text((50, 390), "GST: 1800.00", fill="black", font=font)
        draw.text((50, 460), "Grand Total: 11800.00", fill="black", font=font)
        stream = BytesIO()
        image.save(stream, format="PNG")
        result = extract_document(stream.getvalue(), "test-invoice.png")
        self.assertEqual(result["engine"], "Tesseract OCR")
        self.assertTrue(result["reviewRequired"])
        self.assertEqual(result["fields"]["invoiceNumber"], "INV-2026-101")
        self.assertEqual(result["fields"]["vendorCandidate"], "ABC Traders")
        self.assertEqual(result["fields"]["totalAmount"], 11800.0)


if __name__ == "__main__":
    unittest.main()
