import html
from datetime import datetime, timezone
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import Settings
from app.models import Mentee, SessionLog, Ticket, User
from app.services import ensure_utc

EMAIL_TEMPLATES: dict[str, dict] = {
    "progress_update": {
        "key": "progress_update",
        "label": "Progress Summary",
        "description": "Share the mentor's lifetime sessions, attendance rate, and ticket completion status.",
        "accent_start": "#6D28D9",
        "accent_end": "#4F46E5",
        "badge_bg": "#F3E8FF",
        "badge_text": "#6D28D9",
        "kicker": "PROGRESS UPDATE",
        "heading": "Your Polestar Progress Report",
        "subject_prefix": "Polestar Progress Summary",
        "intro": (
            "Here is your latest progress summary for the Polestar Mentorship Program (2026–27). "
            "Thank you for your consistency and support for your mentees."
        ),
        "closing": "Keep up the great work! Reply directly to this email if you need any help or have updates to share.",
    },
    "session_reminder": {
        "key": "session_reminder",
        "label": "Session Reminder",
        "description": "Friendly reminder to conduct open weekly sessions and log attendance on time.",
        "accent_start": "#2563EB",
        "accent_end": "#0EA5E9",
        "badge_bg": "#EFF6FF",
        "badge_text": "#1D4ED8",
        "kicker": "SESSION REMINDER",
        "heading": "Reminder: Conduct Your Weekly Session",
        "subject_prefix": "Reminder: Polestar Weekly Session",
        "intro": (
            "This is a quick reminder to conduct your upcoming Polestar mentoring session "
            "and submit mentee attendance against the open ticket before the deadline."
        ),
        "closing": "Once your session is done, please log attendance on the portal to close the ticket. Reply here if you need any scheduling support.",
    },
    "lagging_warning": {
        "key": "lagging_warning",
        "label": "Lagging Warning",
        "description": "Formal notice highlighting overdue/missed tickets and delayed sessions.",
        "accent_start": "#DC2626",
        "accent_end": "#EA580C",
        "badge_bg": "#FEE2E2",
        "badge_text": "#B91C1C",
        "kicker": "ACTION REQUIRED",
        "heading": "Attention: Pending / Overdue Sessions",
        "subject_prefix": "Action Required: Polestar Sessions Behind Schedule",
        "intro": (
            "Our records indicate that your mentorship sessions are currently behind schedule. "
            "Please review the pending and overdue tickets below and take prompt action."
        ),
        "closing": "Kindly complete the pending sessions at the earliest and reply to this email with a brief update on your plan.",
    },
}


def list_email_templates() -> list[dict]:
    return [
        {
            "key": t["key"],
            "label": t["label"],
            "description": t["description"],
            "accent_start": t["accent_start"],
            "accent_end": t["accent_end"],
        }
        for t in EMAIL_TEMPLATES.values()
    ]


async def gather_mentor_progress_stats(db: AsyncSession, polestar: User) -> dict:
    """Compute exact, unambiguous lifetime progress stats for a single mentor."""
    now = datetime.now(timezone.utc)

    sess_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(SessionLog.polestar_id == polestar.id)
    )
    all_sessions = list(sess_res.scalars().all())
    active_sessions = [s for s in all_sessions if s.approval_status != "rejected"]

    tickets_res = await db.execute(select(Ticket).order_by(Ticket.due_date))
    all_tickets = list(tickets_res.scalars().all())

    mentees_res = await db.execute(
        select(Mentee).where(Mentee.polestar_id == polestar.id, Mentee.is_active.is_(True))
    )
    active_mentees_count = len(mentees_res.scalars().all())

    completed_ticket_ids = {s.ticket_id for s in active_sessions if s.ticket_id is not None}

    open_tickets: list[dict] = []
    overdue_tickets: list[dict] = []
    for t in all_tickets:
        if t.id in completed_ticket_ids:
            continue
        due_utc = ensure_utc(t.due_date)
        item = {
            "id": t.id,
            "title": t.title,
            "due_date": due_utc.strftime("%d %b %Y"),
        }
        if now > due_utc:
            overdue_tickets.append(item)
        else:
            open_tickets.append(item)

    total_att = sum(len(s.attendance) for s in active_sessions)
    present_att = sum(sum(1 for a in s.attendance if a.present) for s in active_sessions)
    avg_att = round((present_att / total_att) * 100, 1) if total_att else 0.0

    tickets_completed = sum(1 for t in all_tickets if t.id in completed_ticket_ids)

    return {
        "mentor_name": polestar.name,
        "mentor_email": polestar.email,
        "active_mentees_count": active_mentees_count,
        "total_sessions": len(active_sessions),
        "on_time_sessions": sum(1 for s in active_sessions if not s.is_delayed),
        "delayed_sessions": sum(1 for s in active_sessions if s.is_delayed),
        "pending_approval_sessions": sum(
            1 for s in all_sessions if s.approval_status == "pending_review"
        ),
        "avg_attendance_pct": avg_att,
        "tickets_completed": tickets_completed,
        "tickets_total": len(all_tickets),
        "open_tickets": open_tickets,
        "overdue_tickets": overdue_tickets,
        "report_date": now.strftime("%d %b %Y"),
    }


def _render_ticket_list_html(items: list[dict], heading: str, color: str, bg: str) -> str:
    if not items:
        return ""
    rows = "".join(
        f'<li style="margin:6px 0;color:#1E293B;font-size:14px;">'
        f'<strong>{html.escape(item["title"])}</strong> '
        f'<span style="color:#64748B;font-size:13px;">(Due: {html.escape(item["due_date"])})</span>'
        f"</li>"
        for item in items
    )
    return (
        f'<div style="margin-top:16px;padding:14px 16px;border-radius:10px;background:{bg};'
        f'border-left:4px solid {color};">'
        f'<div style="font-size:12px;font-weight:700;letter-spacing:0.6px;color:{color};'
        f'text-transform:uppercase;margin-bottom:6px;">{html.escape(heading)} ({len(items)})</div>'
        f'<ul style="margin:0;padding-left:18px;">{rows}</ul>'
        f"</div>"
    )


def render_mentor_email(
    template_key: str,
    stats: dict,
    custom_note: str | None = None,
) -> tuple[str, str, str]:
    """Return (subject, html_body, text_body) for a given template and exact mentor stats."""
    tpl = EMAIL_TEMPLATES.get(template_key)
    if tpl is None:
        raise ValueError(f"Unknown email template: {template_key}")

    safe_name = html.escape(stats["mentor_name"])
    safe_date = html.escape(stats["report_date"])
    subject = f"{tpl['subject_prefix']} — {stats['mentor_name']} ({stats['report_date']})"

    note_clean = (custom_note or "").strip()
    note_html = ""
    note_text = ""
    if note_clean:
        safe_note = html.escape(note_clean).replace("\n", "<br/>")
        note_html = (
            f'<div style="margin-top:16px;padding:14px 16px;border-radius:10px;'
            f'background:#F8FAFC;border:1px solid #CBD5E1;">'
            f'<div style="font-size:12px;font-weight:700;color:#475569;text-transform:uppercase;'
            f'letter-spacing:0.6px;margin-bottom:6px;">Message from Coordinator</div>'
            f'<div style="font-size:14px;line-height:1.55;color:#0F172A;">{safe_note}</div>'
            f"</div>"
        )
        note_text = f"\nMessage from Coordinator:\n{note_clean}\n"

    overdue_html = _render_ticket_list_html(
        stats["overdue_tickets"], "Overdue Tickets", "#B91C1C", "#FEF2F2"
    )
    open_html = _render_ticket_list_html(
        stats["open_tickets"], "Open Upcoming Tickets", "#1D4ED8", "#EFF6FF"
    )

    if not overdue_html and not open_html:
        tickets_status_html = (
            '<div style="margin-top:16px;padding:12px 16px;border-radius:10px;'
            'background:#F0FDF4;border-left:4px solid #16A34A;color:#166534;font-size:14px;">'
            "<strong>All caught up!</strong> You have no open or overdue tickets right now."
            "</div>"
        )
    else:
        tickets_status_html = overdue_html + open_html

    gradient = f"linear-gradient(135deg, {tpl['accent_start']} 0%, {tpl['accent_end']} 100%)"

    html_body = f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px 12px;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;">
    <tr>
      <td style="background:{tpl['accent_start']};background-image:{gradient};padding:26px 28px;color:#FFFFFF;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;opacity:0.88;text-transform:uppercase;">
          Polestar Program 2026–27 &bull; {html.escape(tpl['kicker'])}
        </div>
        <h1 style="margin:6px 0 4px 0;font-size:22px;font-weight:800;line-height:1.25;color:#FFFFFF;">
          {html.escape(tpl['heading'])}
        </h1>
        <div style="font-size:13px;opacity:0.9;color:#FFFFFF;">Report date: {safe_date}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;">
        <p style="margin:0 0 12px 0;font-size:15px;color:#0F172A;">Hi <strong>{safe_name}</strong>,</p>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:1.6;color:#334155;">
          {html.escape(tpl['intro'])}
        </p>

        <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border-collapse:separate;border-spacing:8px;">
          <tr>
            <td width="50%" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 14px;text-align:center;">
              <div style="font-size:22px;font-weight:800;color:{tpl['accent_start']};">{stats['total_sessions']}</div>
              <div style="font-size:12px;color:#64748B;margin-top:2px;">Sessions Conducted ({stats['on_time_sessions']} on time)</div>
            </td>
            <td width="50%" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 14px;text-align:center;">
              <div style="font-size:22px;font-weight:800;color:#0F766E;">{stats['avg_attendance_pct']}%</div>
              <div style="font-size:12px;color:#64748B;margin-top:2px;">Avg Attendance ({stats['active_mentees_count']} mentees)</div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:12px 14px;text-align:center;">
              <div style="font-size:22px;font-weight:800;color:#15803D;">{stats['tickets_completed']}/{stats['tickets_total']}</div>
              <div style="font-size:12px;color:#64748B;margin-top:2px;">Tickets Completed</div>
            </td>
            <td width="50%" style="background:{'#FEF2F2' if stats['overdue_tickets'] else '#F8FAFC'};border:1px solid {'#FECACA' if stats['overdue_tickets'] else '#E2E8F0'};border-radius:10px;padding:12px 14px;text-align:center;">
              <div style="font-size:22px;font-weight:800;color:{'#B91C1C' if stats['overdue_tickets'] else '#475569'};">{len(stats['overdue_tickets'])}</div>
              <div style="font-size:12px;color:#64748B;margin-top:2px;">Overdue Tickets ({stats['delayed_sessions']} delayed)</div>
            </td>
          </tr>
        </table>

        {tickets_status_html}
        {note_html}

        <p style="margin:20px 0 0 0;font-size:14px;line-height:1.6;color:#334155;">
          {html.escape(tpl['closing'])}
        </p>
        <p style="margin:14px 0 0 0;font-size:14px;color:#0F172A;">
          Regards,<br/>
          <strong>Polestar Program Coordinator</strong>
        </p>
      </td>
    </tr>
    <tr>
      <td style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:14px 28px;font-size:12px;color:#64748B;text-align:center;">
        Polestar Mentorship Program &bull; Automated update generated on {safe_date}
      </td>
    </tr>
  </table>
</body>
</html>"""

    overdue_txt = (
        "\nOverdue Tickets:\n"
        + "\n".join(f"- {t['title']} (Due: {t['due_date']})" for t in stats["overdue_tickets"])
        + "\n"
        if stats["overdue_tickets"]
        else ""
    )
    open_txt = (
        "\nOpen Upcoming Tickets:\n"
        + "\n".join(f"- {t['title']} (Due: {t['due_date']})" for t in stats["open_tickets"])
        + "\n"
        if stats["open_tickets"]
        else ""
    )
    text_body = (
        f"Hi {stats['mentor_name']},\n\n"
        f"{tpl['intro']}\n\n"
        f"Progress Summary ({stats['report_date']}):\n"
        f"- Sessions Conducted: {stats['total_sessions']} ({stats['on_time_sessions']} on time, {stats['delayed_sessions']} delayed)\n"
        f"- Avg Attendance: {stats['avg_attendance_pct']}% ({stats['active_mentees_count']} active mentees)\n"
        f"- Tickets Completed: {stats['tickets_completed']}/{stats['tickets_total']}\n"
        f"- Overdue Tickets: {len(stats['overdue_tickets'])}\n"
        f"{overdue_txt}{open_txt}{note_text}\n"
        f"{tpl['closing']}\n\n"
        f"Regards,\nPolestar Program Coordinator"
    )

    return subject, html_body, text_body


async def send_via_apps_script(
    settings: Settings,
    to_email: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> None:
    """POST email payload to the user's Google Apps Script Web App webhook."""
    if not settings.mail_webhook_url or not settings.mail_webhook_secret:
        raise RuntimeError(
            "Email webhook is not configured. Set MAIL_WEBHOOK_URL and MAIL_WEBHOOK_SECRET in backend environment."
        )

    payload = {
        "secret": settings.mail_webhook_secret,
        "to": to_email,
        "subject": subject,
        "htmlBody": html_body,
        "textBody": text_body,
        "fromName": settings.mail_from_name or "Polestar Coordinator",
    }

    async with httpx.AsyncClient(follow_redirects=True, timeout=25.0) as client:
        resp = await client.post(settings.mail_webhook_url, json=payload)

    if resp.status_code >= 400:
        raise RuntimeError(f"Email webhook returned HTTP {resp.status_code}")

    try:
        body = resp.json()
    except ValueError as exc:
        raise RuntimeError("Email webhook did not return valid JSON. Check deployment URL and access='Anyone'.") from exc

    if not body.get("ok"):
        raise RuntimeError(str(body.get("error") or "Unknown error from Google Apps Script"))
