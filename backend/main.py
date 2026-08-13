import warnings
import uvicorn
import secrets
import socket
from fastapi import FastAPI, Depends, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.openapi.utils import get_openapi
from starlette.exceptions import HTTPException as StarletteHTTPException
from core.config import ENVIRONMENT
import os

if ENVIRONMENT != "production":
    orig_getaddrinfo = socket.getaddrinfo
    def getaddrinfo_ipv4_only(host, port, family=0, type=0, proto=0, flags=0):
        return orig_getaddrinfo(host, port, socket.AF_INET, type, proto, flags)
    socket.getaddrinfo = getaddrinfo_ipv4_only


from fastapi.security import HTTPBasic, HTTPBasicCredentials


from core.config import ENVIRONMENT
from core.lifespan import lifespan
from core.middleware import monitor_traffic
from core.exceptions import global_exception_handler
from core.limiter import limiter
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from routers import routers


warnings.filterwarnings("ignore")

print(f"\nAPPLICATION RUNNING ON {ENVIRONMENT} ENVIRONMENT\n")

security = HTTPBasic()

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

if ENVIRONMENT == "production":
    allowed_origins = []
else:
    allowed_origins = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:8080",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


app.middleware("http")(monitor_traffic)
app.add_exception_handler(StarletteHTTPException, global_exception_handler)
app.add_exception_handler(RequestValidationError, global_exception_handler)
app.add_exception_handler(Exception, global_exception_handler)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


def authenticate_docs(credentials: HTTPBasicCredentials = Depends(security)):
    if not (secrets.compare_digest(credentials.username, "user") and secrets.compare_digest(credentials.password, "pass")):
        raise HTTPException(status_code=401, detail="Unauthorized", headers={"WWW-Authenticate": "Basic"})


@app.get("/openapi.json", include_in_schema=False)
async def get_open_api_endpoint(auth: None = Depends(authenticate_docs)):
    return get_openapi(title=app.title, version=app.version, routes=app.routes)


@app.get("/docs", include_in_schema=False)
async def get_documentation(auth: None = Depends(authenticate_docs)):
    return get_swagger_ui_html(
        openapi_url="/openapi.json", 
        title="Secure Docs"
    )


@app.get("/health", tags=["Health"])
def health():
    return {"message": "Welcome to SeeVees API"}


for router in routers:
    app.include_router(router)

app.frontend("/", directory="frontend/dist")
if __name__ == "__main__":
    uvicorn.run(app)
