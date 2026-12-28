from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    name: str
    role: str
    status: str
    request_note: Optional[str] = None
    created_at: datetime
    approved_at: Optional[datetime] = None


class GoogleAuthRequest(BaseModel):
    id_token: Optional[str] = None
    dev_email: Optional[EmailStr] = None
    dev_name: Optional[str] = None


class AuthResponse(BaseModel):
    access_token: Optional[str] = None
    token_type: str = "bearer"
    status: str  # approved | pending_approval | rejected | disabled
    user: Optional[UserOut] = None
    message: Optional[str] = None


class AccessRequestCreate(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    note: Optional[str] = None


class WhitelistUserCreate(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    mentee_names: list[str] = Field(default_factory=list)


class UserDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approved|rejected|disabled)$")


class MenteeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    polestar_id: int
    is_active: bool


class MenteeCreate(BaseModel):
    polestar_id: int
    name: str = Field(min_length=1, max_length=120)


class TicketCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = None
    target_week_start: date
    target_month: str = Field(pattern=r"^\d{4}-\d{2}$")
    due_date: datetime


class TicketUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    target_week_start: Optional[date] = None
    target_month: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}$")
    due_date: Optional[datetime] = None


class TicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: Optional[str] = None
    target_week_start: date
    target_month: str
    due_date: datetime
    created_at: datetime
    completed: bool = False
    status: str = "open"  # open | overdue | done
    completed_count: Optional[int] = None
    total_polestars: Optional[int] = None


class SessionCreate(BaseModel):
    session_datetime: datetime
    ticket_id: int
    present_mentee_ids: list[int] = Field(default_factory=list)
    notes: Optional[str] = None


class AttendanceItemOut(BaseModel):
    mentee_id: int
    mentee_name: str
    present: bool


class SessionOut(BaseModel):
    id: int
    polestar_id: int
    polestar_name: Optional[str] = None
    ticket_id: Optional[int] = None
    ticket_title: Optional[str] = None
    session_datetime: datetime
    notes: Optional[str] = None
    is_delayed: bool
    approval_status: str
    submitted_at: datetime
    attendance: list[AttendanceItemOut] = Field(default_factory=list)


class SessionDecisionRequest(BaseModel):
    decision: str = Field(pattern="^(approved|rejected)$")


class QueryCreate(BaseModel):
    polestar_id: Optional[int] = None  # None = broadcast to all polestars
    subject: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1)


class QueryReply(BaseModel):
    response: str = Field(min_length=1)


class QueryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    polestar_id: Optional[int] = None
    polestar_name: Optional[str] = None
    subject: str
    message: str
    response: Optional[str] = None
    status: str
    created_at: datetime
    resolved_at: Optional[datetime] = None


class PolestarMonthlyStat(BaseModel):
    polestar_id: int
    polestar_name: str
    polestar_email: str
    sessions_count: int
    on_time_count: int
    delayed_count: int
    pending_approval_count: int
    avg_attendance_pct: float
    tickets_completed: int
    tickets_total: int


class AlertItem(BaseModel):
    polestar_id: int
    polestar_name: str
    polestar_email: str
    alert_type: str  # missing_session | delayed_session | pending_approval
    message: str


class BroadcastMonthRequest(BaseModel):
    month: str = Field(pattern=r"^\d{4}-\d{2}$")


class MonthlyBroadcastOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    month: str
    summary_payload: dict
    published_at: datetime


class EmailTemplateInfo(BaseModel):
    key: str
    label: str
    description: str
    accent_start: str
    accent_end: str


class EmailPreviewRequest(BaseModel):
    polestar_id: int
    template_key: str = Field(pattern="^(progress_update|session_reminder|lagging_warning)$")
    custom_note: Optional[str] = None


class EmailPreviewResponse(BaseModel):
    polestar_id: int
    recipient_email: str
    recipient_name: str
    template_key: str
    subject: str
    html_body: str
    text_body: str
    stats: dict


class EmailSendRequest(BaseModel):
    polestar_id: int
    template_key: str = Field(pattern="^(progress_update|session_reminder|lagging_warning)$")
    custom_note: Optional[str] = None


class EmailLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    polestar_id: int
    template_key: str
    subject: str
    custom_note: Optional[str] = None
    recipient_email: str
    status: str
    error_message: Optional[str] = None
    sent_at: datetime
