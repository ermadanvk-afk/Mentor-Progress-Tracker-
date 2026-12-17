import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.routers import admin, auth_router, polestar

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Skip DDL on Vercel cold starts where schema is already provisioned
    if os.getenv("VERCEL") != "1":
        await init_db()
    yield


app = FastAPI(
    title="Polestar Progress Tracker API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(polestar.router)
app.include_router(admin.router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}
