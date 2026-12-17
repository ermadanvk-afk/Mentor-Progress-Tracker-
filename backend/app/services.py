from datetime import date, datetime, time, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import SessionLog, Ticket, User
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


def _aggregate_stat(
    polestar: User,
    sessions: list[SessionLog],
    month_ticket_ids: set[int],
) -> PolestarMonthlyStat:
    completed_ticket_ids = {
        s.ticket_id
        for s in sessions
        if s.ticket_id is not None and s.approval_status != "rejected"
    }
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
        tickets_completed=sum(1 for tid in month_ticket_ids if tid in completed_ticket_ids),
        tickets_total=len(month_ticket_ids),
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
    sessions = list(sess_res.scalars().all())
    ticket_ids = set(
        (await db.execute(select(Ticket.id).where(Ticket.target_month == month_str)))
        .scalars()
        .all()
    )
    return _aggregate_stat(polestar, sessions, ticket_ids)


async def compute_all_polestars_monthly_stats(
    db: AsyncSession,
    polestars: list[User],
    month_str: str,
) -> list[PolestarMonthlyStat]:
    """Compute monthly stats for all Polestars in 2 batched queries instead of N+1."""
    if not polestars:
        return []
    start_dt, end_dt = month_bounds(month_str)

    sess_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(
            SessionLog.session_datetime >= start_dt,
            SessionLog.session_datetime < end_dt,
        )
    )
    sessions_by_polestar: dict[int, list[SessionLog]] = {}
    for s in sess_res.scalars().all():
        sessions_by_polestar.setdefault(s.polestar_id, []).append(s)

    ticket_ids = set(
        (await db.execute(select(Ticket.id).where(Ticket.target_month == month_str)))
        .scalars()
        .all()
    )

    return [
        _aggregate_stat(p, sessions_by_polestar.get(p.id, []), ticket_ids)
        for p in polestars
    ]


async def compute_admin_alerts(
    db: AsyncSession,
    polestars: list[User] | None = None,
) -> list[AlertItem]:
    """Compute alerts for all Polestars in 2 batched queries instead of 2*N+1."""
    monday, sunday = current_week_bounds()
    week_start_dt = datetime.combine(monday, time.min, tzinfo=timezone.utc)
    week_end_dt = datetime.combine(sunday + timedelta(days=1), time.min, tzinfo=timezone.utc)
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")
    month_start_dt, month_end_dt = month_bounds(current_month)

    if polestars is None:
        polestars_res = await db.execute(
            select(User).where(User.role == "polestar", User.status == "approved")
        )
        polestars = list(polestars_res.scalars().all())

    if not polestars:
        return []

    range_start = min(week_start_dt, month_start_dt)
    range_end = max(week_end_dt, month_end_dt)

    sess_res = await db.execute(
        select(
            SessionLog.polestar_id,
            SessionLog.session_datetime,
            SessionLog.is_delayed,
            SessionLog.approval_status,
        ).where(
            SessionLog.session_datetime >= range_start,
            SessionLog.session_datetime < range_end,
        )
    )
    rows_by_polestar: dict[int, list[tuple]] = {}
    for pid, sdt, is_delayed, approval_status in sess_res.all():
        rows_by_polestar.setdefault(pid, []).append(
            (ensure_utc(sdt), is_delayed, approval_status)
        )

    alerts: list[AlertItem] = []
    for p in polestars:
        p_rows = rows_by_polestar.get(p.id, [])
        has_week_session = any(week_start_dt <= sdt < week_end_dt for sdt, _, _ in p_rows)
        if not has_week_session:
            alerts.append(
                AlertItem(
                    polestar_id=p.id,
                    polestar_name=p.name,
                    polestar_email=p.email,
                    alert_type="missing_session",
                    message=f"No session logged for current week ({monday.isoformat()} to {sunday.isoformat()}).",
                )
            )

        month_rows = [r for r in p_rows if month_start_dt <= r[0] < month_end_dt]
        delayed_count = sum(1 for _, is_delayed, _ in month_rows if is_delayed)
        pending_count = sum(1 for _, _, status in month_rows if status == "pending_review")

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
