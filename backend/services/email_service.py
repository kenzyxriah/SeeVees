import asyncio
from datetime import datetime
from common import shared
from common.logger import logger
from core.config import BASE_URL, RESEND_API_KEY

SINGLE_ENDPOINT = "https://api.resend.com/emails"
BATCH_ENDPOINT = "https://api.resend.com/emails/batch"
BATCH_SIZE = 100
SENT_TTL = 7 * 24 * 60 * 60
FROM_EMAIL = "SeeVees invites <invites@seevees.name.ng>"
HEADERS = {
    "Authorization": f"Bearer {RESEND_API_KEY}",
    "Content-Type": "application/json",
}


def format_expiry(value) -> str:
    if not isinstance(value, datetime):
        return str(value)
    day = value.day
    suffix = "th" if 4 <= day % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(day % 10, "th")
    return value.strftime(f"{day}{suffix} %b %Y at %H:%M")


def build_payload(recipient: str, subject: str, body: str) -> dict:
    html_body = body.replace("\n", "<br>")
    return {
        "from": FROM_EMAIL,
        "to": [recipient],
        "subject": subject,
        "html": f"<div style='font-family: sans-serif; line-height: 1.6; color: #333;'>{html_body}</div>",
    }


async def send_single(payload: dict) -> bool:
    try:
        response = await shared.http_client.post(SINGLE_ENDPOINT, json=payload, headers=HEADERS)
        recipient = ", ".join(payload["to"])
        if response.status_code in [200, 201]:
            logger.info(f"Email sent successfully to {recipient} via Resend")
            return True
        logger.error(f"Failed to send email via Resend. Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        logger.exception(f"Failed to send email to {payload['to']} via Resend: {e}")
    return False


async def send_batch(batch_payloads: list[dict]) -> bool:
    try:
        response = await shared.http_client.post(BATCH_ENDPOINT, json=batch_payloads, headers=HEADERS)
        if response.status_code in [200, 201]:
            logger.info(f"Batch email sent successfully to {len(batch_payloads)} recipients via Resend")
            return True
        logger.error(f"Failed to send batch email via Resend. Status: {response.status_code}, Response: {response.text}")
    except Exception as e:
        logger.exception(f"Failed to send batch email to {len(batch_payloads)} recipients via Resend: {e}")
    return False


async def send_email(
    recipients: dict | list[dict],
    test_title: str,
    batch: bool = False,
) -> None:
    """
    Generate and dispatch test assignment email(s) to candidate(s).

    Args:
        recipients (dict | list[dict]): Single recipient dict or a list of them.
            Each dict must contain:
                - candidate_email (str): Recipient email address.
                - access_link (str): Unique URL to take the test.
                - expires_at (datetime): Timestamp when the link expires.
        test_title (str): Name of the assigned test.
        batch (bool): When True, send through Resend's batch endpoint in chunks
            of up to 100 emails per request.

    Notes:
        When ``batch`` is False, each recipient is sent individually in sequence.
        When ``batch`` is True, recipients are grouped into batches of up to 100
    """
    items = [recipients] if isinstance(recipients, dict) else list(recipients)
    if not items:
        return

    subject = f"You have been assigned a technical test: {test_title}"
    logger.info(f"Preparing {len(items)} assignment email(s) with subject: {subject}")

    def payload_for(item: dict) -> dict:
        body = (
            f"""Good day,\n
You have been invited to take a technical assessment: {test_title}.\n\n
Access Link: {item['access_link']}\n
Expires At: {format_expiry(item['expires_at'])}\n\n
Best regards,\n
SeeVees Team"""
        )
        return build_payload(item["candidate_email"], subject, body)

    if not batch:
        for item in items:
            sent = await send_single(payload_for(item))
            if sent:
                await shared.redis_client.setex(
                    f"sent_email:{item['candidate_email']}:{item['access_link']}", SENT_TTL, "1"
                )
        return

    chunks = [items[i:i + BATCH_SIZE] for i in range(0, len(items), BATCH_SIZE)]
    results = await asyncio.gather(*[
        send_batch([payload_for(item) for item in chunk])
        for chunk in chunks])

    for chunk, sent in zip(chunks, results):
        if not sent:
            continue
        for item in chunk:
            await shared.redis_client.setex(
                f"sent_email:{item['candidate_email']}:{item['access_link']}", SENT_TTL, "1"
            )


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
    await send_single(build_payload(candidate_email, subject, body))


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
    await send_single(build_payload(to_email, subject, body))

