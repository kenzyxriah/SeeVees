from datetime import datetime
from common import shared
from common.logger import logger
from core.config import BASE_URL, RESEND_API_KEY


async def send_email_via_resend(to_email: str, subject: str, body: str) -> None:
    """
    Transmit an email using the Resend REST API via the shared async http_client.

    Args:
        to_email (str): Recipient email address.
        subject (str): Email subject line.
        body (str): Plain text email content.
    """

    logger.info(f"Preparing email for {to_email} with subject: {subject}")

    headers = {
        "Authorization": f"Bearer {RESEND_API_KEY}",
        "Content-Type": "application/json",
    }
    
    html_body = body.replace("\n", "<br>")

    payload = {
        "from": "SeeVees invites <invites@seevees.name.ng>",
        "to": [to_email],
        "subject": subject,
        "html": f"<div style='font-family: sans-serif; line-height: 1.6; color: #333;'>{html_body}</div>",
    }

    try:
        response = await shared.http_client.post("https://api.resend.com/emails",
                                            json=payload,headers=headers)
        if response.status_code in [200, 201]:
            logger.info(f"Email sent successfully to {to_email} via Resend")
        else:
            logger.error(f"Failed to send email via Resend. Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        logger.exception(f"Failed to send email to {to_email} via Resend: {e}")


async def send_email(candidate_email: str, test_title: str, access_link: str, expires_at: datetime) -> None:
    """
    Generate and dispatch a test assignment email to a candidate.

    Args:
        candidate_email (str): Target email address for the candidate.
        test_title (str): Name of the assigned test.
        access_link (str): Unique URL to take the test.
        expires_at (datetime): Timestamp when the link expires.
    """
    subject = f"You have been assigned a technical test: {test_title}"
    body = (
        f"""Good day,\n
You have been invited to take a technical assessment: {test_title}.\n\n
Access Link: {access_link}\n
Expires At: {expires_at.strftime('%Y-%m-%d %H:%M:%S')}\n\n
Best regards,\n
SeeVees Team"""
    )
    await send_email_via_resend(candidate_email, subject, body)


async def send_submission_result_email(candidate_email: str, test_title: str, submission_id: str) -> None:
    """
    Generate and dispatch an email notifying a candidate of their graded result.

    Args:
        candidate_email (str): Target email address for the candidate.
        test_title (str): Name of the graded test.
        submission_id (str): Unique UUID of the candidate's test submission.
    """
    result_link = f"{BASE_URL}/assessment/result/{submission_id}"
    subject = f"Your results for: {test_title}"
    body = (
        f"""Good day,\n\n
Your results for the assessment '{test_title}' are ready.\n
You can view your score and breakdown at any time using the link below:\n
{result_link}\n
Best regards,\n
SeeVees Team"""
    )
    await send_email_via_resend(candidate_email, subject, body)


async def send_password_reset_email(to_email: str, reset_link: str, default_password: str) -> None:
    """
    Generate and dispatch a password reset email to a user.

    Args:
        to_email (str): Recipient email address.
        reset_link (str): Verification link with unique token.
        default_password (str): Plain-text default password assigned.
    """
    subject = "Password Reset Request - SeeVees"
    body = (
        f"Good day,\n"
        f"You have requested to reset your password for SeeVees. Please click the link below to verify your email, and log in:\n\n"
        f"{reset_link}\n"
        f"Your temporary default password will be: {default_password}\n\n"
        f"Please change this password immediately in your profile settings after logging in.\n"
        f"This reset link will expire in 1 hour. And once validated, expires\n\n"
        f"Best regards,\n"
        f"SeeVees Team"
    )
    await send_email_via_resend(to_email, subject, body)

