"""Exact pins of homes and stays reach only the owner and admins."""

import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient

import app.main as main
from app import posts, security, social, trust
from scripts.test_reports import Query

LAT, LNG = -6.163123, 39.190234


def stay(ident, category="apartment_airbnb", **fit):
    return {"id": ident, "title": "Chumba", "category": category, "status": "active", "owner_id": "own", "price": 1000, "city": "Zanzibar",
            "location": f"Eneo lililochaguliwa ({LAT:.4f}, {LNG:.4f})", "description": "", "created_at": "2099-01-01T00:00:00+00:00",
            "attributes": {"lat": LAT, "lng": LNG, "location_text": f"({LAT:.4f}, {LNG:.4f})", **fit}}


class PinPrivacyTest(unittest.TestCase):
    def setUp(self):
        self.t = {
            "profiles": [{"id": "boss", "role": "admin"}, {"id": "own", "role": "user"}, {"id": "guest", "role": "user"}],
            "listings": [stay("s1"), stay("h1", "rooms-houses"), stay("open", show_exact=True), stay("p1", "plots", plot_number="77"),
                         {**stay("bare"), "attributes": None}],
        }
        fake = SimpleNamespace(table=lambda name: Query(self.t[name]))
        self.uid = None
        user = lambda *_: SimpleNamespace(id=self.uid, user_metadata={})
        for target, name, value in (
            *((module, "db", lambda: fake) for module in (main, security, posts)),
            (main, "current_user", user),
            (social, "attach_comment_counts", lambda items: None),
            (trust, "attach_week_views", lambda items: None),
            (main, "is_stale", lambda item: False),
            (posts, "claim", lambda *_: {}),
            (posts.reels_mod, "list_reels", lambda *_, **__: []),
            (posts, "_jobs_mine", lambda _: []),
        ):
            p = patch.object(target, name, value)
            p.start()
            self.addCleanup(p.stop)
        main.app.dependency_overrides[security.current_user] = lambda: user()
        self.addCleanup(main.app.dependency_overrides.clear)
        self.http = TestClient(main.app)

    def get(self, path, who=None):
        self.uid = who
        res = self.http.get(path, headers={"Authorization": "Bearer x"} if who else {})
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def assertHidden(self, item):
        text = json.dumps(item)
        for secret in ("6.1631", "39.1902"):
            self.assertNotIn(secret, text)
        self.assertLess(abs(item["lat"] - LAT), 0.0016)
        self.assertLess(abs(item["lng"] - LNG), 0.0016)

    def test_visitors_get_an_area(self):
        for ident in ("s1", "h1"):
            self.assertHidden(self.get(f"/listings/{ident}"))
            self.assertHidden(self.get(f"/listings/{ident}", "guest"))
        for item in self.get("/listings")["items"]:
            if item["id"] in {"s1", "h1"}:
                self.assertHidden(item)

    def test_owner_admin_and_opted_in_listings_are_exact(self):
        for who in ("own", "boss"):
            self.assertEqual(self.get("/listings/s1", who)["lat"], LAT)
        self.assertEqual(self.get("/listings?mine=true", "own")["items"][0]["lat"], LAT)
        self.assertEqual(posts.mine(SimpleNamespace(id="own"))["listings"][0]["lat"], LAT)
        self.assertEqual(self.get("/listings/open")["lat"], LAT)
        self.assertEqual(self.get("/listings/p1")["lat"], LAT)

    def test_plot_number_is_not_in_the_stored_copy(self):
        self.assertNotIn("77", json.dumps(self.get("/listings/p1")["attributes"]))

    def test_a_listing_without_a_pin_has_none(self):
        self.assertIsNone(self.get("/listings/bare").get("lat"))

    def pin(self, ident="bare", who="own", **body):
        self.uid = who
        return self.http.patch(f"/listings/{ident}/pin", json={"lat": LAT, "lng": LNG, **body})

    def test_owner_adds_a_pin_and_visitors_still_get_an_area(self):
        res = self.pin()
        self.assertEqual((res.status_code, res.json()["lat"]), (200, LAT))
        self.assertHidden(self.get("/listings/bare"))
        self.assertEqual(self.pin(show_exact=True).status_code, 200)
        self.assertEqual(self.get("/listings/bare")["lat"], LAT)

    def test_moving_a_pin_keeps_the_other_details(self):
        self.t["listings"][0]["attributes"]["cleaning_fee"] = 5000
        self.pin("s1", lat=-6.2)
        self.assertEqual(self.t["listings"][0]["attributes"]["cleaning_fee"], 5000)
        self.assertEqual(self.t["listings"][0]["attributes"]["lat"], -6.2)

    def test_pin_refusals(self):
        self.assertEqual(self.pin(who="guest").status_code, 403)
        self.assertEqual(self.pin("p1").status_code, 400)
        self.assertEqual(self.pin("hayupo").status_code, 404)
        self.assertEqual(self.pin(lat=51.5).status_code, 422)
        self.t["listings"][-1]["status"] = "rejected"
        self.assertEqual(self.pin().status_code, 403)


if __name__ == "__main__":
    unittest.main()
