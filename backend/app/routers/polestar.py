from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query as QueryParam, status
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import require_approved_user
from app.database import get_db
from app.models import Mentee, MonthlyBroadcast, Query, SessionAttendance, SessionLog, Ticket, User
from app.schemas import (
    MenteeOut,
    MonthlyBroadcastOut,
    QueryOut,
    QueryReply,
    SessionCreate,
    SessionOut,
    TicketOut,
)
from app.services import (
    compute_polestar_monthly_stat,
    current_week_bounds,
    ensure_utc,
    format_session_out,
    month_bounds,
)

router = APIRouter(prefix="/api/polestar", tags=["polestar"])


def _ticket_status(completed: bool, due_date: datetime, now: datetime) -> str:
    if completed:
        return "done"
    if now > ensure_utc(due_date):
        return "overdue"
    return "open"


@router.get("/dashboard")
async def get_dashboard(
    user: User = Depends(require_approved_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    current_month = now.strftime("%Y-%m")
    monday, sunday = current_week_bounds(now.date())

    mentees_res = await db.execute(
        select(Mentee).where(Mentee.polestar_id == user.id, Mentee.is_active.is_(True)).order_by(Mentee.id)
    )
    mentees = [MenteeOut.model_validate(m) for m in mentees_res.scalars().all()]

    sess_res = await db.execute(
        select(SessionLog.ticket_id).where(
            SessionLog.polestar_id == user.id,
            SessionLog.ticket_id.is_not(None),
            SessionLog.approval_status != "rejected",
        )
    )
    completed_ticket_ids = {row[0] for row in sess_res.all()}

    # Fetch all tickets from current month OR any uncompleted (open/overdue) tickets from earlier
    all_tickets_res = await db.execute(select(Ticket).order_by(Ticket.due_date))
    all_tickets_raw = all_tickets_res.scalars().all()

    relevant_tickets = [
        t
        for t in all_tickets_raw
        if t.target_month == current_month or t.id not in completed_ticket_ids
    ]

    month_tickets = [
        TicketOut(
            id=t.id,
            title=t.title,
            description=t.description,
            target_week_start=t.target_week_start,
            target_month=t.target_month,
            due_date=ensure_utc(t.due_date),
            created_at=ensure_utc(t.created_at),
            completed=t.id in completed_ticket_ids,
            status=_ticket_status(t.id in completed_ticket_ids, t.due_date, now),
        )
        for t in relevant_tickets
    ]
    week_tickets = [
        t for t in month_tickets if monday <= t.target_week_start <= sunday
    ]

    queries_res = await db.execute(
        select(Query)
        .where(or_(Query.polestar_id == user.id, Query.polestar_id.is_(None)))
        .order_by(desc(Query.created_at))
    )
    queries = [QueryOut.model_validate(q) for q in queries_res.scalars().all()]

    broadcast_res = await db.execute(
        select(MonthlyBroadcast).order_by(desc(MonthlyBroadcast.published_at)).limit(1)
    )
    latest_broadcast_raw = broadcast_res.scalar_one_or_none()
    latest_broadcast = (
        MonthlyBroadcastOut.model_validate(latest_broadcast_raw)
        if latest_broadcast_raw
        else None
    )

    return {
        "mentees": mentees,
        "current_week_tickets": week_tickets,
        "current_month_tickets": month_tickets,
        "queries": queries,
        "latest_broadcast": latest_broadcast,
    }


@router.get("/progress")
async def get_lifetime_progress(
    month: str | None = QueryParam(default=None, pattern=r"^\d{4}-\d{2}$"),
    user: User = Depends(require_approved_user),
    db: AsyncSession = Depends(get_db),
):
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")
    selected_month = month or current_month

    # Collect all distinct months from sessions and tickets for month-wise pagination
    all_sess_dates = (
        await db.execute(
            select(SessionLog.session_datetime).where(SessionLog.polestar_id == user.id)
        )
    ).scalars().all()
    all_ticket_months = (await db.execute(select(Ticket.target_month))).scalars().all()

    months_set = {current_month, selected_month}
    for dt in all_sess_dates:
        months_set.add(ensure_utc(dt).strftime("%Y-%m"))
    for tm in all_ticket_months:
        months_set.add(tm)
    available_months = sorted(months_set, reverse=True)

    start_dt, end_dt = month_bounds(selected_month)
    sess_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(
            SessionLog.polestar_id == user.id,
            SessionLog.session_datetime >= start_dt,
            SessionLog.session_datetime < end_dt,
        )
        .order_by(desc(SessionLog.session_datetime))
    )
    sessions_raw = sess_res.scalars().all()

    mentees_res = await db.execute(select(Mentee).where(Mentee.polestar_id == user.id))
    mentee_names = {m.id: m.name for m in mentees_res.scalars().all()}

    tickets_res = await db.execute(select(Ticket).where(Ticket.target_month == selected_month))
    tickets_raw = tickets_res.scalars().all()
    ticket_titles = {t.id: t.title for t in tickets_raw}

    now = datetime.now(timezone.utc)
    completed_ids = {s.ticket_id for s in sessions_raw if s.ticket_id is not None and s.approval_status != "rejected"}
    tickets = [
        TicketOut(
            id=t.id,
            title=t.title,
            description=t.description,
            target_week_start=t.target_week_start,
            target_month=t.target_month,
            due_date=ensure_utc(t.due_date),
            created_at=ensure_utc(t.created_at),
            completed=t.id in completed_ids,
            status=_ticket_status(t.id in completed_ids, t.due_date, now),
        )
        for t in tickets_raw
    ]

    sessions = [
        format_session_out(s, mentee_names, ticket_titles, user.name)
        for s in sessions_raw
    ]
    stats = await compute_polestar_monthly_stat(db, user, selected_month)

    return {
        "month": selected_month,
        "available_months": available_months,
        "stats": stats,
        "sessions": sessions,
        "tickets": tickets,
    }


@router.post("/sessions", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
async def log_session(
    body: SessionCreate,
    user: User = Depends(require_approved_user),
    db: AsyncSession = Depends(get_db),
):
    mentees_res = await db.execute(
        select(Mentee).where(Mentee.polestar_id == user.id, Mentee.is_active.is_(True))
    )
    mentees = mentees_res.scalars().all()
    mentee_names = {m.id: m.name for m in mentees}

    session_dt = ensure_utc(body.session_datetime)
    now_utc = datetime.now(timezone.utc)

    ticket_res = await db.execute(select(Ticket).where(Ticket.id == body.ticket_id))
    ticket = ticket_res.scalar_one_or_none()
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

    # Prevent duplicate / redundant submission for an already-closed ticket
    existing_res = await db.execute(
        select(SessionLog).where(
            SessionLog.polestar_id == user.id,
            SessionLog.ticket_id == ticket.id,
            SessionLog.approval_status != "rejected",
        )
    )
    if existing_res.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This ticket has already been addressed and closed.",
        )

    ticket_posted_day_start = ensure_utc(ticket.created_at).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    if session_dt > now_utc + timedelta(minutes=1):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session date and time cannot be in the future beyond now.",
        )
    if session_dt < ticket_posted_day_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session date cannot be before the day the ticket was posted.",
        )

    ticket_titles: dict[int, str] = {ticket.id: ticket.title}
    due_dt = ensure_utc(ticket.due_date)
    is_delayed = session_dt > due_dt or now_utc > due_dt
    approval_status = "pending_review" if is_delayed else "approved"

    session = SessionLog(
        polestar_id=user.id,
        ticket_id=body.ticket_id,
        session_datetime=session_dt,
        notes=body.notes,
        is_delayed=is_delayed,
        approval_status=approval_status,
    )
    db.add(session)
    await db.flush()

    present_set = set(body.present_mentee_ids)
    for m in mentees:
        db.add(
            SessionAttendance(
                session_id=session.id,
                mentee_id=m.id,
                present=(m.id in present_set),
            )
        )

    await db.commit()

    sess_loaded_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(SessionLog.id == session.id)
    )
    sess_loaded = sess_loaded_res.scalar_one()
    return format_session_out(sess_loaded, mentee_names, ticket_titles, user.name)


@router.post("/queries/{query_id}/reply", response_model=QueryOut)
async def reply_to_query(
    query_id: int,
    body: QueryReply,
    user: User = Depends(require_approved_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Query).where(Query.id == query_id))
    query_obj = res.scalar_one_or_none()
    if query_obj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Query not found")
    if query_obj.polestar_id is not None and query_obj.polestar_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this query")

    query_obj.response = body.response.strip()
    query_obj.status = "resolved"
    query_obj.resolved_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(query_obj)
    return QueryOut.model_validate(query_obj)


@router.get("/broadcasts", response_model=list[MonthlyBroadcastOut])
async def list_broadcasts(
    _: User = Depends(require_approved_user),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(MonthlyBroadcast).order_by(desc(MonthlyBroadcast.month), desc(MonthlyBroadcast.published_at))
    )
    return [MonthlyBroadcastOut.model_validate(b) for b in res.scalars().all()]
