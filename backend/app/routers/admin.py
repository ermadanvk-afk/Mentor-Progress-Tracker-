from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query as QueryParam, status
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import require_admin
from app.config import Settings, get_settings
from app.database import get_db
from app.email_service import (
    gather_mentor_progress_stats,
    list_email_templates,
    render_mentor_email,
    send_via_apps_script,
)
from app.models import EmailLog, Mentee, MonthlyBroadcast, Query, SessionLog, Ticket, User
from app.schemas import (
    BroadcastMonthRequest,
    EmailLogOut,
    EmailPreviewRequest,
    EmailPreviewResponse,
    EmailSendRequest,
    EmailTemplateInfo,
    MenteeCreate,
    MenteeOut,
    MonthlyBroadcastOut,
    QueryCreate,
    QueryOut,
    SessionDecisionRequest,
    TicketCreate,
    TicketOut,
    TicketUpdate,
    UserDecisionRequest,
    UserOut,
    WhitelistUserCreate,
)
from app.services import (
    compute_admin_alerts,
    compute_all_polestars_monthly_stats,
    ensure_utc,
    format_session_out,
)

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
async def get_admin_overview(
    month: str | None = QueryParam(default=None, pattern=r"^\d{4}-\d{2}$"),
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    selected_month = month or datetime.now(timezone.utc).strftime("%Y-%m")

    polestars_res = await db.execute(
        select(User).where(User.role == "polestar", User.status == "approved").order_by(User.name)
    )
    polestars = list(polestars_res.scalars().all())
    alerts = await compute_admin_alerts(db, polestars)
    polestar_stats = await compute_all_polestars_monthly_stats(db, polestars, selected_month)

    pending_users_res = await db.execute(
        select(User).where(User.status == "pending").order_by(desc(User.created_at))
    )
    pending_access_requests = [
        UserOut.model_validate(u) for u in pending_users_res.scalars().all()
    ]

    pending_sess_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(SessionLog.approval_status == "pending_review")
        .order_by(desc(SessionLog.submitted_at))
    )
    pending_sessions_raw = pending_sess_res.scalars().all()

    pending_sessions = []
    if pending_sessions_raw:
        mentee_names = {
            m.id: m.name for m in (await db.execute(select(Mentee))).scalars().all()
        }
        ticket_titles = {
            t.id: t.title for t in (await db.execute(select(Ticket))).scalars().all()
        }
        user_names = {
            u.id: u.name for u in (await db.execute(select(User))).scalars().all()
        }
        pending_sessions = [
            format_session_out(
                s, mentee_names, ticket_titles, user_names.get(s.polestar_id)
            )
            for s in pending_sessions_raw
        ]

    return {
        "month": selected_month,
        "alerts": alerts,
        "polestar_stats": polestar_stats,
        "pending_access_requests": pending_access_requests,
        "pending_sessions": pending_sessions,
    }


@router.get("/users")
async def list_polestars(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(User)
        .options(selectinload(User.mentees))
        .where(User.role == "polestar")
        .order_by(User.created_at.desc())
    )
    users = res.scalars().all()
    return [
        {
            **UserOut.model_validate(u).model_dump(),
            "mentees": [MenteeOut.model_validate(m) for m in u.mentees if m.is_active],
        }
        for u in users
    ]


@router.post("/users/whitelist", status_code=status.HTTP_201_CREATED)
async def whitelist_polestar(
    body: WhitelistUserCreate,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    email = body.email.strip().lower()
    res = await db.execute(select(User).where(User.email == email))
    user = res.scalar_one_or_none()
    now = datetime.now(timezone.utc)

    if user is None:
        user = User(
            email=email,
            name=body.name.strip(),
            role="polestar",
            status="approved",
            approved_at=now,
        )
        db.add(user)
        await db.flush()
    else:
        user.name = body.name.strip()
        user.status = "approved"
        user.approved_at = now

    for m_name in body.mentee_names:
        clean_name = m_name.strip()
        if clean_name:
            db.add(Mentee(name=clean_name, polestar_id=user.id, is_active=True))

    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/users/{user_id}/decision", response_model=UserOut)
async def decide_user_access(
    user_id: int,
    body: UserDecisionRequest,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.role == "admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot modify admin status")

    user.status = body.decision
    if body.decision == "approved":
        user.approved_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/mentees", response_model=MenteeOut, status_code=status.HTTP_201_CREATED)
async def add_mentee(
    body: MenteeCreate,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(User).where(User.id == body.polestar_id))
    polestar = res.scalar_one_or_none()
    if polestar is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Polestar not found")

    mentee = Mentee(name=body.name.strip(), polestar_id=body.polestar_id, is_active=True)
    db.add(mentee)
    await db.commit()
    await db.refresh(mentee)
    return MenteeOut.model_validate(mentee)


@router.delete("/mentees/{mentee_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deactivate_mentee(
    mentee_id: int,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Mentee).where(Mentee.id == mentee_id))
    mentee = res.scalar_one_or_none()
    if mentee is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mentee not found")
    mentee.is_active = False
    await db.commit()


@router.get("/tickets", response_model=list[TicketOut])
async def list_tickets(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    tickets_res = await db.execute(select(Ticket).order_by(desc(Ticket.due_date)))
    tickets = tickets_res.scalars().all()

    polestar_ids = (
        await db.execute(select(User.id).where(User.role == "polestar", User.status == "approved"))
    ).scalars().all()
    total_polestars = len(polestar_ids)

    sess_rows = (
        await db.execute(
            select(SessionLog.ticket_id, SessionLog.polestar_id).where(
                SessionLog.ticket_id.is_not(None),
                SessionLog.approval_status != "rejected",
            )
        )
    ).all()
    completed_by_ticket: dict[int, set[int]] = {}
    for t_id, p_id in sess_rows:
        completed_by_ticket.setdefault(t_id, set()).add(p_id)

    result: list[TicketOut] = []
    for t in tickets:
        done_count = len(completed_by_ticket.get(t.id, set()))
        all_done = total_polestars > 0 and done_count >= total_polestars
        if all_done:
            t_status = "done"
        elif now > ensure_utc(t.due_date):
            t_status = "overdue"
        else:
            t_status = "open"
        result.append(
            TicketOut(
                id=t.id,
                title=t.title,
                description=t.description,
                target_week_start=t.target_week_start,
                target_month=t.target_month,
                due_date=ensure_utc(t.due_date),
                created_at=ensure_utc(t.created_at),
                completed=all_done,
                status=t_status,
                completed_count=done_count,
                total_polestars=total_polestars,
            )
        )
    return result


@router.post("/tickets", response_model=TicketOut, status_code=status.HTTP_201_CREATED)
async def create_ticket(
    body: TicketCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    ticket = Ticket(
        title=body.title.strip(),
        description=body.description,
        target_week_start=body.target_week_start,
        target_month=body.target_month,
        due_date=ensure_utc(body.due_date),
        created_by=admin.id,
    )
    db.add(ticket)
    await db.commit()
    await db.refresh(ticket)
    return TicketOut(
        id=ticket.id,
        title=ticket.title,
        description=ticket.description,
        target_week_start=ticket.target_week_start,
        target_month=ticket.target_month,
        due_date=ensure_utc(ticket.due_date),
        created_at=ensure_utc(ticket.created_at),
    )


@router.patch("/tickets/{ticket_id}", response_model=TicketOut)
async def update_ticket(
    ticket_id: int,
    body: TicketUpdate,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Ticket).where(Ticket.id == ticket_id))
    ticket = res.scalar_one_or_none()
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")

    if body.title is not None:
        ticket.title = body.title.strip()
    if body.description is not None:
        ticket.description = body.description.strip() or None
    if body.target_week_start is not None:
        ticket.target_week_start = body.target_week_start
    if body.target_month is not None:
        ticket.target_month = body.target_month
    if body.due_date is not None:
        ticket.due_date = ensure_utc(body.due_date)

    await db.commit()
    await db.refresh(ticket)
    return TicketOut(
        id=ticket.id,
        title=ticket.title,
        description=ticket.description,
        target_week_start=ticket.target_week_start,
        target_month=ticket.target_month,
        due_date=ensure_utc(ticket.due_date),
        created_at=ensure_utc(ticket.created_at),
    )


@router.delete("/tickets/{ticket_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ticket(
    ticket_id: int,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Ticket).where(Ticket.id == ticket_id))
    ticket = res.scalar_one_or_none()
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    await db.delete(ticket)
    await db.commit()


@router.get("/polestars/{polestar_id}/history")
async def get_polestar_history(
    polestar_id: int,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return complete session reviews, attendance records, and query communication for a mentor."""
    user_res = await db.execute(
        select(User)
        .options(selectinload(User.mentees))
        .where(User.id == polestar_id, User.role == "polestar")
    )
    polestar = user_res.scalar_one_or_none()
    if polestar is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Polestar not found")

    sess_res = await db.execute(
        select(SessionLog)
        .options(selectinload(SessionLog.attendance))
        .where(SessionLog.polestar_id == polestar_id)
        .order_by(desc(SessionLog.session_datetime))
    )
    sessions_raw = sess_res.scalars().all()

    mentee_names = {m.id: m.name for m in polestar.mentees}
    ticket_titles = {
        t.id: t.title for t in (await db.execute(select(Ticket))).scalars().all()
    }
    sessions = [
        format_session_out(s, mentee_names, ticket_titles, polestar.name)
        for s in sessions_raw
    ]

    queries_res = await db.execute(
        select(Query)
        .where(or_(Query.polestar_id == polestar_id, Query.polestar_id.is_(None)))
        .order_by(desc(Query.created_at))
    )
    queries = [
        QueryOut(
            id=q.id,
            polestar_id=q.polestar_id,
            polestar_name=polestar.name if q.polestar_id else "All Polestars (Broadcast)",
            subject=q.subject,
            message=q.message,
            response=q.response,
            status=q.status,
            created_at=ensure_utc(q.created_at),
            resolved_at=ensure_utc(q.resolved_at) if q.resolved_at else None,
        )
        for q in queries_res.scalars().all()
    ]

    email_logs_res = await db.execute(
        select(EmailLog)
        .where(EmailLog.polestar_id == polestar_id)
        .order_by(desc(EmailLog.sent_at))
    )
    email_logs = [EmailLogOut.model_validate(e) for e in email_logs_res.scalars().all()]

    return {
        "polestar": UserOut.model_validate(polestar),
        "mentees": [MenteeOut.model_validate(m) for m in polestar.mentees if m.is_active],
        "sessions": sessions,
        "queries": queries,
        "email_logs": email_logs,
    }


@router.get("/queries", response_model=list[QueryOut])
async def list_queries(
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(Query).order_by(desc(Query.created_at)))
    user_names = {
        u.id: u.name for u in (await db.execute(select(User))).scalars().all()
    }
    return [
        QueryOut(
            id=q.id,
            polestar_id=q.polestar_id,
            polestar_name=user_names.get(q.polestar_id) if q.polestar_id else "All Polestars",
            subject=q.subject,
            message=q.message,
            response=q.response,
            status=q.status,
            created_at=ensure_utc(q.created_at),
            resolved_at=ensure_utc(q.resolved_at) if q.resolved_at else None,
        )
        for q in res.scalars().all()
    ]


@router.post("/queries", response_model=QueryOut, status_code=status.HTTP_201_CREATED)
async def create_query(
    body: QueryCreate,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    polestar_name = "All Polestars"
    if body.polestar_id is not None:
        p_res = await db.execute(select(User).where(User.id == body.polestar_id))
        polestar = p_res.scalar_one_or_none()
        if polestar is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Polestar not found")
        polestar_name = polestar.name

    q = Query(
        polestar_id=body.polestar_id,
        raised_by=admin.id,
        subject=body.subject.strip(),
        message=body.message.strip(),
    )
    db.add(q)
    await db.commit()
    await db.refresh(q)
    return QueryOut(
        id=q.id,
        polestar_id=q.polestar_id,
        polestar_name=polestar_name,
        subject=q.subject,
        message=q.message,
        response=q.response,
        status=q.status,
        created_at=ensure_utc(q.created_at),
        resolved_at=None,
    )


@router.post("/sessions/{session_id}/decision")
async def decide_session(
    session_id: int,
    body: SessionDecisionRequest,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(SessionLog).where(SessionLog.id == session_id))
    session = res.scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    session.approval_status = body.decision
    await db.commit()
    return {"id": session.id, "approval_status": session.approval_status}


@router.post("/broadcast-month", response_model=MonthlyBroadcastOut, status_code=status.HTTP_201_CREATED)
async def broadcast_monthly_progress(
    body: BroadcastMonthRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    polestars_res = await db.execute(
        select(User).where(User.role == "polestar", User.status == "approved").order_by(User.name)
    )
    polestars = list(polestars_res.scalars().all())
    stats = [
        s.model_dump()
        for s in await compute_all_polestars_monthly_stats(db, polestars, body.month)
    ]

    broadcast = MonthlyBroadcast(
        month=body.month,
        summary_payload={"polestars": stats},
        published_by=admin.id,
    )
    db.add(broadcast)
    await db.commit()
    await db.refresh(broadcast)
    return MonthlyBroadcastOut.model_validate(broadcast)


@router.get("/emails/templates", response_model=list[EmailTemplateInfo])
async def get_email_templates(_: User = Depends(require_admin)):
    return list_email_templates()


@router.post("/emails/preview", response_model=EmailPreviewResponse)
async def preview_mentor_email(
    body: EmailPreviewRequest,
    _: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(select(User).where(User.id == body.polestar_id, User.role == "polestar"))
    polestar = res.scalar_one_or_none()
    if polestar is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Polestar not found")

    stats = await gather_mentor_progress_stats(db, polestar)
    subject, html_body, text_body = render_mentor_email(
        body.template_key, stats, body.custom_note
    )
    return EmailPreviewResponse(
        polestar_id=polestar.id,
        recipient_email=polestar.email,
        recipient_name=polestar.name,
        template_key=body.template_key,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
        stats=stats,
    )


@router.post("/emails/send", response_model=EmailLogOut, status_code=status.HTTP_201_CREATED)
async def send_mentor_email(
    body: EmailSendRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    res = await db.execute(select(User).where(User.id == body.polestar_id, User.role == "polestar"))
    polestar = res.scalar_one_or_none()
    if polestar is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Polestar not found")

    stats = await gather_mentor_progress_stats(db, polestar)
    subject, html_body, text_body = render_mentor_email(
        body.template_key, stats, body.custom_note
    )

    email_status = "sent"
    error_message: str | None = None
    try:
        await send_via_apps_script(settings, polestar.email, subject, html_body, text_body)
    except Exception as exc:
        email_status = "failed"
        error_message = str(exc)

    log_entry = EmailLog(
        polestar_id=polestar.id,
        sent_by=admin.id,
        template_key=body.template_key,
        subject=subject,
        custom_note=(body.custom_note or "").strip() or None,
        recipient_email=polestar.email,
        status=email_status,
        error_message=error_message,
    )
    db.add(log_entry)
    await db.commit()
    await db.refresh(log_entry)

    if email_status == "failed":
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to send email: {error_message}",
        )

    return EmailLogOut.model_validate(log_entry)
