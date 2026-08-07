import smtplib
import socket
import email.message as em
from datetime import datetime
from common.logger import logger
from core.config import BASE_URL, SMTP_SERVER, SENDER_EMAIL, SENDER_PASSWORD

orig_getaddrinfo = socket.getaddrinfo
def getaddrinfo_ipv4_only(*args, **kwargs):
    responses = orig_getaddrinfo(*args, **kwargs)
    return [r for r in responses if r[0] == socket.AF_INET]
socket.getaddrinfo = getaddrinfo_ipv4_only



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


def send_email(candidate_email: str, test_title: str, access_link: str, expires_at: datetime):
    """
    Send an assessment invitation email via SMTP.
    """
    subject = f"You have been assigned a technical test: {test_title}"
    body = (
        f"""Good day,\n\n
You have been invited to take a technical assessment: {test_title}.\n\n
Access Link: {access_link}\n
Expires At: {expires_at.strftime('%Y-%m-%d %H:%M:%S')}\n\n
Best regards,\n
SeeVees Team"""
    )
    send_email_via_smtp(candidate_email, subject, body)


def send_submission_result_email(candidate_email: str, test_title: str, submission_id: str):
    """
    Send a submission result email via SMTP.
    """
    result_link = f"{BASE_URL}/assessment/result/{submission_id}"
    subject = f"Your results for: {test_title}"
    body = (
        f"""Good day,\n\n
Your results for the assessment '{test_title}' are ready.\n\n
You can view your score and breakdown at any time using the link below:\n
{result_link}\n\n
Best regards,\n
SeeVees Team"""
    )
    send_email_via_smtp(candidate_email, subject, body)
