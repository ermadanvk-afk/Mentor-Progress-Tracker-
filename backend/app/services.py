from datetime import date, datetime, time, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Mentee, SessionLog, Ticket, User
from app.schemas import AlertItem, AttendanceItemOut, PolestarMonthlyStat, SessionOut


def current_week_bounds(ref_date: date | None = None) -> tuple[date, date]:
    today = ref_date or datetime.now(timezone.utc).date()
    monday = today - timedelta(days=today.weekday())
    sunday = monday + timedelta(days=6)
    return monday, sunday


def month_bounds(month_str: str) -> tuple[datetime, datetime]:
    year, month = map(int, month_str.split("-"))
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    if month == 12:
        end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end = datetime(year, month + 1, 1, tzinfo=timezone.utc)
    return start, end


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def format_session_out(
    session: SessionLog,
    mentee_names: dict[int, str],
    ticket_titles: dict[int, str],
    polestar_name: str | None = None,
) -> SessionOut:
    attendance_items = [
        AttendanceItemOut(
            mentee_id=att.mentee_id,
            mentee_name=mentee_names.get(att.mentee_id, f"Mentee #{att.mentee_id}"),
            present=att.present,
        )
        for att in session.attendance
    ]
    return SessionOut(
        id=session.id,
        polestar_id=session.polestar_id,
        polestar_name=polestar_name,
        ticket_id=session.ticket_id,
        ticket_title=ticket_titles.get(session.ticket_id) if session.ticket_id else None,
        session_datetime=ensure_utc(session.session_datetime),
        notes=session.notes,
        is_delayed=session.is_delayed,
        approval_status=session.approval_status,
        submitted_at=ensure_utc(session.submitted_at),
        attendance=attendance_items,
    )


async def compute_polestar_monthly_stat(
    db: AsyncSession,
    polestar: User,
    month_str: str,
) -> PolestarMonthlyStat:
    start_dt, end_dt = month_bounds(month_str)

    sess_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(
            SessionLog.polestar_id == polestar.id,
            SessionLog.session_datetime >= start_dt,
            SessionLog.session_datetime < end_dt,
        )
    )
    sessions = sess_res.scalars().all()

    tickets_res = await db.execute(
        select(Ticket).where(Ticket.target_month == month_str)
    )
    tickets = tickets_res.scalars().all()

    completed_ticket_ids = {s.ticket_id for s in sessions if s.ticket_id is not None}
    total_att_records = sum(len(s.attendance) for s in sessions)
    present_att_records = sum(
        sum(1 for a in s.attendance if a.present) for s in sessions
    )
    avg_att = round((present_att_records / total_att_records) * 100, 1) if total_att_records else 0.0

    return PolestarMonthlyStat(
        polestar_id=polestar.id,
        polestar_name=polestar.name,
        polestar_email=polestar.email,
        sessions_count=len(sessions),
        on_time_count=sum(1 for s in sessions if not s.is_delayed),
        delayed_count=sum(1 for s in sessions if s.is_delayed),
        pending_approval_count=sum(1 for s in sessions if s.approval_status == "pending_review"),
        avg_attendance_pct=avg_att,
        tickets_completed=sum(1 for t in tickets if t.id in completed_ticket_ids),
        tickets_total=len(tickets),
    )


async def compute_admin_alerts(db: AsyncSession) -> list[AlertItem]:
    """Compute alerts for Polestars missing a session this week, having delayed sessions, or pending approvals."""
    monday, sunday = current_week_bounds()
    week_start_dt = datetime.combine(monday, time.min, tzinfo=timezone.utc)
    week_end_dt = datetime.combine(sunday + timedelta(days=1), time.min, tzinfo=timezone.utc)
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")
    month_start_dt, month_end_dt = month_bounds(current_month)

    polestars_res = await db.execute(
        select(User).where(User.role == "polestar", User.status == "approved")
    )
    polestars = polestars_res.scalars().all()

    alerts: list[AlertItem] = []
    for p in polestars:
        week_sess_res = await db.execute(
            select(SessionLog).where(
                SessionLog.polestar_id == p.id,
                SessionLog.session_datetime >= week_start_dt,
                SessionLog.session_datetime < week_end_dt,
            )
        )
        week_sessions = week_sess_res.scalars().all()
        if not week_sessions:
            alerts.append(
                AlertItem(
                    polestar_id=p.id,
                    polestar_name=p.name,
                    polestar_email=p.email,
                    alert_type="missing_session",
                    message=f"No session logged for current week ({monday.isoformat()} to {sunday.isoformat()}).",
                )
            )

        month_sess_res = await db.execute(
            select(SessionLog).where(
                SessionLog.polestar_id == p.id,
                SessionLog.session_datetime >= month_start_dt,
                SessionLog.session_datetime < month_end_dt,
            )
        )
        month_sessions = month_sess_res.scalars().all()
        delayed_count = sum(1 for s in month_sessions if s.is_delayed)
        pending_count = sum(1 for s in month_sessions if s.approval_status == "pending_review")

        if delayed_count > 0:
            alerts.append(
                AlertItem(
                    polestar_id=p.id,
                    polestar_name=p.name,
                    polestar_email=p.email,
                    alert_type="delayed_session",
                    message=f"{delayed_count} delayed session(s) in {current_month}.",
                )
            )
        if pending_count > 0:
            alerts.append(
                AlertItem(
                    polestar_id=p.id,
                    polestar_name=p.name,
                    polestar_email=p.email,
                    alert_type="pending_approval",
                    message=f"{pending_count} session(s) awaiting your approval.",
                )
            )

    return alerts
