from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_access_token, get_current_user, verify_google_token
from app.config import Settings, get_settings
from app.database import get_db
from app.models import User
from app.schemas import AccessRequestCreate, AuthResponse, GoogleAuthRequest, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/google", response_model=AuthResponse)
async def google_login(
    body: GoogleAuthRequest,
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Sign in with a Google ID token (or dev_email when DEV_AUTH_BYPASS=true)."""
    if settings.dev_auth_bypass and body.dev_email:
        email = body.dev_email.strip().lower()
        name = (body.dev_name or email.split("@")[0]).strip()
    elif body.id_token:
        claims = verify_google_token(body.id_token, settings)
        email = str(claims.get("email", "")).strip().lower()
        if not email or not claims.get("email_verified", True):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Verified Gmail required")
        name = str(claims.get("name") or email.split("@")[0]).strip()
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide Google id_token (or dev_email in dev mode).",
        )

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    # Auto-provision Coordinator (Admin) if email matches ADMIN_EMAIL
    if email == settings.admin_email.strip().lower():
        if user is None:
            user = User(
                email=email,
                name=name,
                role="admin",
                status="approved",
                approved_at=datetime.now(timezone.utc),
            )
            db.add(user)
            await db.commit()
            await db.refresh(user)
        elif user.role != "admin" or user.status != "approved":
            user.role = "admin"
            user.status = "approved"
            user.approved_at = user.approved_at or datetime.now(timezone.utc)
            await db.commit()
            await db.refresh(user)

        token = create_access_token(user, settings)
        return AuthResponse(access_token=token, status="approved", user=UserOut.model_validate(user))

    if user is None:
        return AuthResponse(
            status="pending_approval",
            message="This Gmail is not pre-registered yet. Please submit an approval request to the Coordinator.",
        )

    if user.status == "approved":
        # Update display name if it was a placeholder
        if user.name == user.email.split("@")[0] and name:
            user.name = name
            await db.commit()
            await db.refresh(user)
        token = create_access_token(user, settings)
        return AuthResponse(access_token=token, status="approved", user=UserOut.model_validate(user))

    return AuthResponse(
        status="pending_approval" if user.status == "pending" else user.status,
        user=UserOut.model_validate(user),
        message=f"Your account status is '{user.status}'.",
    )


@router.post("/request-access", response_model=UserOut)
async def request_access(
    body: AccessRequestCreate,
    db: AsyncSession = Depends(get_db),
):
    """Allow an unapproved Gmail user to request access from the Admin."""
    email = body.email.strip().lower()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()

    if user is not None:
        if user.status == "approved":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account is already approved")
        user.name = body.name.strip()
        user.request_note = body.note
        user.status = "pending"
        await db.commit()
        await db.refresh(user)
        return UserOut.model_validate(user)

    user = User(
        email=email,
        name=body.name.strip(),
        role="polestar",
        status="pending",
        request_note=body.note,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return UserOut.model_validate(user)


@router.get("/me", response_model=UserOut)
async def get_me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)
