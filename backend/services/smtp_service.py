import smtplib
import email.message as em
from core.config import BASE_URL, SMTP_SERVER, SENDER_EMAIL, SENDER_PASSWORD
from common.logger import logger


def send_email_via_smtp(to_email: str, subject: str, body: str) -> None:
    msg = em.EmailMessage()
    msg["Subject"] = subject
    msg["From"] = SENDER_EMAIL
    msg["To"] = to_email
    msg.set_content(body)
    logger.info(f"Email configured for {to_email} with subject {subject}")

    try:
        with smtplib.SMTP(SMTP_SERVER, 587, timeout=10) as smtp:
            smtp.starttls()
            smtp.login(SENDER_EMAIL, SENDER_PASSWORD)
            smtp.send_message(msg)
            logger.info(f"Email sent successfully to {to_email}")
            return
    except Exception as tls_error:
        logger.warning(f"TLS SMTP failed: {tls_error}. Retrying with SSL...")

    try:
        with smtplib.SMTP_SSL(SMTP_SERVER, 465, timeout=10) as smtp:
            smtp.login(SENDER_EMAIL, SENDER_PASSWORD)
            smtp.send_message(msg)
            logger.info(f"Email sent successfully to {to_email}")
    except Exception as ssl_error:
        logger.error(f"Failed to send email to {to_email} via SMTP (tried both TLS and SSL): {ssl_error}")

