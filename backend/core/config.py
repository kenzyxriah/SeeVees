from decouple import config

ENVIRONMENT: str = config("ENVIRONMENT")
SECRET_KEY: str = config("SECRET_KEY")
BASE_URL: str = config("BASE_URL")
X_API_KEY: str = config("X_API_KEY")

REDIS_HOST: str = config("REDIS_HOST")
REDIS_PORT: str = config("REDIS_PORT")
REDIS_PASSWORD: str = config("REDIS_PASSWORD", default="")

if REDIS_PASSWORD:
    REDIS_URL: str = f"rediss://default:{REDIS_PASSWORD}@{REDIS_HOST}:{REDIS_PORT}/0"
else:
    REDIS_URL: str = f"redis://{REDIS_HOST}:{REDIS_PORT}/0"


POSTGRES_USER: str = config("POSTGRES_USER")
POSTGRES_PASSWORD: str = config("POSTGRES_PASSWORD")
POSTGRES_HOST: str = config("POSTGRES_HOST")
POSTGRES_PORT: str = config("POSTGRES_PORT")
POSTGRES_DB: str = config("POSTGRES_DB")
POSTGRES_URL: str = f"postgresql+asyncpg://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_HOST}:{POSTGRES_PORT}/{POSTGRES_DB}"

RESEND_API_KEY: str = config("RESEND_API_KEY", default="")
GROQ_API_KEY: str = config("GROQ_API_KEY", default="")
HF_TOKEN: str = config("HF_TOKEN", default="")

GOOGLE_CLIENT_ID: str = config("GOOGLE_CLIENT_ID", default="")
GOOGLE_CLIENT_SECRET: str = config("GOOGLE_CLIENT_SECRET", default="")
GOOGLE_REDIRECT_URI: str = config("GOOGLE_REDIRECT_URI", default="")

SMTP_SERVER: str = config("SMTP_SERVER", default="smtp.gmail.com")
SENDER_EMAIL: str = config("SENDER_EMAIL", default="")
SENDER_PASSWORD: str = config("SENDER_PASSWORD", default="")


