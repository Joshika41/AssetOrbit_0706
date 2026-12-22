from fastapi import APIRouter

from app.api.routes import (
    assets,
    compliance,
    costs,
    items,
    lifecycle,
    login,
    orbitgraph,
    organizations,
    private,
    readiness,
    reporting,
    users,
    utils,
)
from app.core.config import settings

api_router = APIRouter()
api_router.include_router(login.router)
api_router.include_router(users.router)
api_router.include_router(utils.router)
api_router.include_router(items.router)
api_router.include_router(organizations.router)
api_router.include_router(assets.router)
api_router.include_router(orbitgraph.router)
api_router.include_router(lifecycle.router)
api_router.include_router(compliance.router)
api_router.include_router(readiness.router)
api_router.include_router(costs.router)
api_router.include_router(reporting.router)

if settings.FASTAPI_ENV == "development":
    api_router.include_router(private.router)
