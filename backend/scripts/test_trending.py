"""Trending counts different people in the last week."""

import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

import app.main as main
from app import security, trending
from scripts.test_reports import Query

TODAY = datetime.now(timezone.utc).date()


class Views(Query):
    def gte(self, key, value): self.tests.append(lambda r: r[key] >= value); return self
    def range(self, a, b): self.span = (a, b); return self

    def execute(self):
        rows = super().execute().data
        return SimpleNamespace(data=rows[self.span[0]: self.span[1] + 1] if hasattr(self, "span") else rows)


def listing(ident, **more):
    return {"id": ident, "title": ident, "category": "apartment_airbnb", "status": "active", "owner_id": "own", "price": 1,
            "created_at": "2026-12-01", "attributes": {"lat": -6.163123, "lng": 39.190234}, **more}


class TrendingTest(unittest.TestCase):
    def setUp(self):
        self.t = {"profiles": [{"id": "own", "role": "user"}], "listing_views": [],
                  "listings": [listing("a"), listing("b"), listing("c", created_at="2026-12-20"), listing("hid", status="rejected")]}
        fake = SimpleNamespace(table=lambda name: Views(self.t[name]))
        for module in (security, trending):
            p = patch.object(module, "db", lambda: fake)
            p.start()
            self.addCleanup(p.stop)
        trending._cache = None
        self.addCleanup(setattr, trending, "_cache", None)
        self.http = TestClient(main.app)

    def seen(self, ident, people, days_ago=0, times=1):
        day = (TODAY - timedelta(days=days_ago)).isoformat()
        for who in range(people):
            self.t["listing_views"] += [{"listing_id": ident, "viewer_key": f"p{who}", "day": day}] * times

    def ids(self, query=""):
        res = self.http.get(f"/listings/trending{query}")
        self.assertEqual(res.status_code, 200, res.text)
        return [(item["id"], item["viewers_7d"]) for item in res.json()["items"]]

    def test_people_count_not_repeat_views(self):
        self.seen("a", 3)
        self.seen("b", 4)
        self.seen("c", 2, times=50)
        self.assertEqual(self.ids(), [("b", 4), ("a", 3)])

    def test_old_views_and_hidden_listings_do_not_count(self):
        self.seen("a", 9, days_ago=7)
        self.seen("hid", 9)
        self.seen("b", 3, days_ago=6)
        self.assertEqual(self.ids(), [("b", 3)])

    def test_a_tie_goes_to_the_newer_listing_and_limit_holds(self):
        self.seen("a", 3)
        self.seen("c", 3)
        self.assertEqual(self.ids(), [("c", 3), ("a", 3)])
        self.assertEqual(self.ids("?limit=1"), [("c", 3)])

    def test_every_page_of_views_is_read(self):
        with patch.object(trending, "PAGE", 2):
            self.seen("a", 7)
            self.assertEqual(self.ids(), [("a", 7)])

    def test_cached_counts_still_drop_a_listing_that_was_hidden(self):
        self.seen("a", 3)
        self.assertEqual(self.ids(), [("a", 3)])
        self.t["listing_views"] = None  # a second read would fail
        self.assertEqual(self.ids(), [("a", 3)])
        self.t["listings"][0]["status"] = "rejected"
        self.assertEqual(self.ids(), [])

    def test_no_exact_pin_or_viewer_leaks(self):
        self.seen("a", 3)
        text = self.http.get("/listings/trending").text
        self.assertNotIn("6.163123", text)
        self.assertNotIn("viewer_key", text)

    def test_a_database_failure_is_an_empty_rail(self):
        self.t["listing_views"] = None
        with self.assertLogs("uvicorn.error", "WARNING"):
            self.assertEqual(self.ids(), [])


if __name__ == "__main__":
    unittest.main()
