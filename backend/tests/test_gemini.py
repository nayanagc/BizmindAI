from __future__ import annotations

import os
import unittest
from unittest.mock import patch

from app.services.gemini import build_dataset_context, gemini_settings


class GeminiConfigurationTests(unittest.TestCase):
    def test_gemini_requires_both_api_key_and_explicit_consent(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key", "BIZMIND_GEMINI_DATA_CONSENT": "false"}, clear=True):
            self.assertFalse(gemini_settings()["configured"])
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key", "BIZMIND_GEMINI_DATA_CONSENT": "true"}, clear=True):
            self.assertTrue(gemini_settings()["configured"])

    def test_context_sends_aggregates_not_raw_personal_rows(self):
        payload = {
            "activeDatasetId": "ds1",
            "datasets": [{
                "id": "ds1",
                "datasetType": "Shop Inventory",
                "reportDate": "2026-11-06",
                "categoryColumn": "Product",
                "columnMappings": {"quantitySold": "Sold", "primaryMetric": "Sold"},
                "rows": [
                    {"Product": "Rice", "Sold": "10", "Customer Name": "Private Person"},
                    {"Product": "Wheat", "Sold": "20", "Customer Name": "Other Person"},
                ],
            }],
        }
        context = build_dataset_context(payload, {"sourceDatasetId": "ds1", "answer": "Wheat sold most: 20."})
        self.assertEqual(context["row_count"], 2)
        self.assertEqual(context["numeric_summary"]["Sold"]["sum"], 30.0)
        self.assertNotIn("Customer Name", context["numeric_summary"])
        self.assertEqual(context["category_breakdown"][0]["category"], "Wheat")
        self.assertNotIn("Private Person", str(context))


if __name__ == "__main__":
    unittest.main()
