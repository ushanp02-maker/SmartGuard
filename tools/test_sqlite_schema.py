"""Exercise the Android helper's SQL statements on a headless SQLite engine.

Bridge serialization and Android lifecycle still need a device run.
"""
import json
import re
import sqlite3
import unittest
from pathlib import Path

JAVA = (Path(__file__).resolve().parents[1] /
        "android/app/src/main/java/com/smartguardai/HealthHistoryDatabase.java").read_text()


def statement(name):
    expression = re.search(rf'String {name} = ("[^;]*");', JAVA).group(1)
    return "".join(json.loads(part) for part in re.findall(r'"[^"]*"', expression))


class HealthSchema(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute(statement("SAMPLE_SCHEMA"))

    def tearDown(self):
        self.db.close()

    def test_migrates_existing_sample_without_losing_measurements(self):
        self.db.execute(
            "INSERT INTO health_sample(captured_at_ms,battery_percent) VALUES (?,?)",
            (1000, 67),
        )
        self.db.execute(statement("SAMPLE_MIGRATION"))
        self.assertEqual(
            self.db.execute("SELECT captured_at_ms,battery_percent,payload FROM health_sample").fetchone(),
            (1000, 67, None),
        )

    def test_stores_queries_and_deletes_serialized_measurements(self):
        self.db.execute(statement("SAMPLE_MIGRATION"))
        self.db.executemany(
            "INSERT INTO health_sample(captured_at_ms,payload) VALUES (?,?)",
            [(1000, '{"temperature":42}'), (2000, '{"temperature":36}')],
        )
        actual = self.db.execute(
            "SELECT payload FROM health_sample WHERE captured_at_ms >= ? AND payload IS NOT NULL "
            "ORDER BY captured_at_ms DESC, id DESC LIMIT ?",
            (1500, 12),
        ).fetchone()
        self.assertEqual(json.loads(actual[0]), {"temperature": 36})
        self.db.execute("DELETE FROM health_sample WHERE captured_at_ms < ?", (1500,))
        self.assertEqual(self.db.execute("SELECT count(*) FROM health_sample").fetchone(), (1,))


if __name__ == "__main__":
    unittest.main()
