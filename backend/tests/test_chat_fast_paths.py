import unittest

from app.services.chat import classify_fast_path


class ChatFastPathTests(unittest.TestCase):
    def test_common_greetings_are_local(self):
        for question in ("Hi", "hello!", "Hey there", "Good morning", "thanks"):
            with self.subTest(question=question):
                self.assertEqual(classify_fast_path(question), "greeting")

    def test_help_prompt_is_local(self):
        self.assertEqual(classify_fast_path("What can you do?"), "help")

    def test_suggested_dataset_questions_use_direct_calculations(self):
        questions = (
            "Which item is sold the most?",
            "Which item has the highest sales percentage?",
            "Which student has the highest percentage?",
            "Which disease has more cases?",
            "Which transaction has the most money?",
            "Show the uploaded columns",
        )
        for question in questions:
            with self.subTest(question=question):
                self.assertEqual(classify_fast_path(question), "calculation")

    def test_open_ended_business_analysis_still_uses_gemini(self):
        self.assertIsNone(classify_fast_path("Analyse my business and suggest improvements."))


if __name__ == "__main__":
    unittest.main()
