import os
from datetime import datetime, timedelta, timezone
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

# Configure isolated test environment before importing app
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_polestar.db"
os.environ["ADMIN_EMAIL"] = "coord@gmail.com"
os.environ["DEV_AUTH_BYPASS"] = "true"
os.environ["JWT_SECRET"] = "test-secret-key"

from app.config import get_settings
get_settings.cache_clear()

from app.database import Base, engine
from app.main import app


@pytest_asyncio.fixture(scope="module", autouse=True)
async def setup_database():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()
    if os.path.exists("test_polestar.db"):
        os.remove("test_polestar.db")


@pytest.mark.asyncio
async def test_full_polestar_workflow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Admin logs in
        res = await client.post(
            "/api/auth/google",
            json={"dev_email": "coord@gmail.com", "dev_name": "Coordinator"},
        )
        assert res.status_code == 200
        admin_data = res.json()
        assert admin_data["status"] == "approved"
        assert admin_data["user"]["role"] == "admin"
        admin_headers = {"Authorization": f"Bearer {admin_data['access_token']}"}

        # 2. Unwhitelisted Gmail tries to log in -> pending_approval -> requests access
        res = await client.post(
            "/api/auth/google",
            json={"dev_email": "newmentor@gmail.com", "dev_name": "New Mentor"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "pending_approval"

        res = await client.post(
            "/api/auth/request-access",
            json={"email": "newmentor@gmail.com", "name": "New Mentor", "note": "Batch A mentor"},
        )
        assert res.status_code == 200
        pending_user_id = res.json()["id"]

        # 3. Admin pre-whitelists Polestar 1 with 5 mentees
        res = await client.post(
            "/api/admin/users/whitelist",
            headers=admin_headers,
            json={
                "email": "polestar1@gmail.com",
                "name": "Polestar One",
                "mentee_names": ["Mentee A", "Mentee B", "Mentee C", "Mentee D", "Mentee E"],
            },
        )
        assert res.status_code == 201
        polestar1_id = res.json()["id"]

        # Admin also approves New Mentor
        res = await client.post(
            f"/api/admin/users/{pending_user_id}/decision",
            headers=admin_headers,
            json={"decision": "approved"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "approved"

        # 4. Admin sees missing_session alerts for both Polestars before they log sessions
        res = await client.get("/api/admin/overview", headers=admin_headers)
        assert res.status_code == 200
        alerts = res.json()["alerts"]
        assert any(a["polestar_id"] == polestar1_id and a["alert_type"] == "missing_session" for a in alerts)

        # 5. Admin broadcasts a weekly ticket and raises a query
        now = datetime.now(timezone.utc)
        current_month = now.strftime("%Y-%m")
        monday = (now - timedelta(days=now.weekday())).date()
        future_due = (now + timedelta(days=3)).isoformat()

        res = await client.post(
            "/api/admin/tickets",
            headers=admin_headers,
            json={
                "title": "Week 1 Python Basics",
                "description": "Cover loops and functions",
                "target_week_start": monday.isoformat(),
                "target_month": current_month,
                "due_date": future_due,
            },
        )
        assert res.status_code == 201
        ticket_id = res.json()["id"]

        res = await client.post(
            "/api/admin/queries",
            headers=admin_headers,
            json={
                "polestar_id": polestar1_id,
                "subject": "Attendance Check",
                "message": "Please confirm Mentee C is joining regularly.",
            },
        )
        assert res.status_code == 201
        query_id = res.json()["id"]

        # 6. Polestar 1 logs in and checks dashboard
        res = await client.post(
            "/api/auth/google",
            json={"dev_email": "polestar1@gmail.com"},
        )
        assert res.status_code == 200
        p1_token = res.json()["access_token"]
        p1_headers = {"Authorization": f"Bearer {p1_token}"}

        res = await client.get("/api/polestar/dashboard", headers=p1_headers)
        assert res.status_code == 200
        dash = res.json()
        assert len(dash["mentees"]) == 5
        assert len(dash["current_week_tickets"]) == 1
        assert len(dash["queries"]) == 1

        # 7. Polestar 1 logs an on-time session with 4/5 mentees present
        present_ids = [m["id"] for m in dash["mentees"][:4]]
        res = await client.post(
            "/api/polestar/sessions",
            headers=p1_headers,
            json={
                "session_datetime": now.isoformat(),
                "ticket_id": ticket_id,
                "present_mentee_ids": present_ids,
                "notes": "Great participation",
            },
        )
        assert res.status_code == 201
        sess_data = res.json()
        assert sess_data["is_delayed"] is False
        assert sess_data["approval_status"] == "approved"
        assert sum(1 for a in sess_data["attendance"] if a["present"]) == 4

        # 7b. Prevent future date/time, date before ticket posting, missing ticket_id, or duplicate
        res_future = await client.post(
            "/api/polestar/sessions",
            headers=p1_headers,
            json={
                "session_datetime": (now + timedelta(hours=2)).isoformat(),
                "ticket_id": ticket_id,
                "present_mentee_ids": present_ids,
            },
        )
        assert res_future.status_code == 400

        res_before_post = await client.post(
            "/api/polestar/sessions",
            headers=p1_headers,
            json={
                "session_datetime": (now - timedelta(days=2)).isoformat(),
                "ticket_id": ticket_id,
                "present_mentee_ids": present_ids,
            },
        )
        assert res_before_post.status_code == 400

        res_no_ticket = await client.post(
            "/api/polestar/sessions",
            headers=p1_headers,
            json={"session_datetime": now.isoformat(), "present_mentee_ids": present_ids},
        )
        assert res_no_ticket.status_code == 422

        res_dup = await client.post(
            "/api/polestar/sessions",
            headers=p1_headers,
            json={
                "session_datetime": now.isoformat(),
                "ticket_id": ticket_id,
                "present_mentee_ids": present_ids,
            },
        )
        assert res_dup.status_code == 400

        # 7c. Admin can remove a mentee
        mentee_to_remove = dash["mentees"][0]["id"]
        res_del = await client.delete(
            f"/api/admin/mentees/{mentee_to_remove}", headers=admin_headers
        )
        assert res_del.status_code == 204

        # 8. Polestar 1 replies to Coordinator query
        res = await client.post(
            f"/api/polestar/queries/{query_id}/reply",
            headers=p1_headers,
            json={"response": "Yes, Mentee C joined today."},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "resolved"

        # 9. Polestar 1 checks month-wise lifetime progress
        res = await client.get(f"/api/polestar/progress?month={current_month}", headers=p1_headers)
        assert res.status_code == 200
        prog = res.json()
        assert prog["stats"]["sessions_count"] == 1
        assert prog["stats"]["avg_attendance_pct"] == 80.0
        assert current_month in prog["available_months"]

        # 10. Admin broadcasts monthly progress -> Polestar 1 can read it
        res = await client.post(
            "/api/admin/broadcast-month",
            headers=admin_headers,
            json={"month": current_month},
        )
        assert res.status_code == 201

        res = await client.get("/api/polestar/broadcasts", headers=p1_headers)
        assert res.status_code == 200
        broadcasts = res.json()
        assert len(broadcasts) == 1
        assert broadcasts[0]["month"] == current_month

        # 11. Admin views complete mentor history (session reviews + attendance + queries)
        res = await client.get(f"/api/admin/polestars/{polestar1_id}/history", headers=admin_headers)
        assert res.status_code == 200
        hist = res.json()
        assert len(hist["sessions"]) == 1
        assert hist["sessions"][0]["notes"] == "Great participation"
        assert len(hist["queries"]) == 1
        assert hist["queries"][0]["response"] == "Yes, Mentee C joined today."

        # 12. Admin edits and deletes a ticket
        res = await client.patch(
            f"/api/admin/tickets/{ticket_id}",
            headers=admin_headers,
            json={"title": "Week 1 Python Updated"},
        )
        assert res.status_code == 200
        assert res.json()["title"] == "Week 1 Python Updated"

        res_del_ticket = await client.delete(
            f"/api/admin/tickets/{ticket_id}",
            headers=admin_headers,
        )
        assert res_del_ticket.status_code == 204

        # 13. Email templates, live preview (with HTML escaping), send (mocked), and email_logs
        res_tpls = await client.get("/api/admin/emails/templates", headers=admin_headers)
        assert res_tpls.status_code == 200
        assert {t["key"] for t in res_tpls.json()} == {
            "progress_update",
            "session_reminder",
            "lagging_warning",
        }

        res_prev = await client.post(
            "/api/admin/emails/preview",
            headers=admin_headers,
            json={
                "polestar_id": polestar1_id,
                "template_key": "lagging_warning",
                "custom_note": "Please reply <script>alert(1)</script>",
            },
        )
        assert res_prev.status_code == 200
        prev_data = res_prev.json()
        assert prev_data["stats"]["total_sessions"] == 1
        assert "<script>" not in prev_data["html_body"]
        assert "&lt;script&gt;" in prev_data["html_body"]
        assert "linear-gradient" in prev_data["html_body"]

        from unittest.mock import AsyncMock, patch
        with patch("app.routers.admin.send_via_apps_script", new=AsyncMock(return_value=None)):
            res_send = await client.post(
                "/api/admin/emails/send",
                headers=admin_headers,
                json={
                    "polestar_id": polestar1_id,
                    "template_key": "progress_update",
                    "custom_note": "Great work this week!",
                },
            )
            assert res_send.status_code == 201
            assert res_send.json()["status"] == "sent"

        res_hist2 = await client.get(f"/api/admin/polestars/{polestar1_id}/history", headers=admin_headers)
        assert res_hist2.status_code == 200
        assert len(res_hist2.json()["email_logs"]) == 1
        assert res_hist2.json()["email_logs"][0]["template_key"] == "progress_update"
