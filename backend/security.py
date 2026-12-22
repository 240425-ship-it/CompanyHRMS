from collections import defaultdict, deque
import time

from fastapi import HTTPException, Request

_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def get_client_ip(request: Request) -> str:
    """Extract client IP respecting standard reverse-proxy headers."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def check_rate_limit(
    request: Request,
    bucket: str,
    max_attempts: int = 15,
    window_seconds: int = 60,
) -> None:
    """Enforce a per-IP sliding-window rate limit for spam and brute-force protection."""
    now = time.monotonic()
    key = f"{bucket}:{get_client_ip(request)}"
    timestamps = _RATE_BUCKETS[key]

    while timestamps and now - timestamps[0] > window_seconds:
        timestamps.popleft()

    if len(timestamps) >= max_attempts:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a moment and try again.",
        )

    timestamps.append(now)


def reject_honeypot(honeypot_value: str | None) -> None:
    """Reject submissions that populate a hidden anti-bot honeypot field."""
    if honeypot_value and honeypot_value.strip():
        raise HTTPException(
            status_code=400,
            detail="Request rejected by spam protection.",
        )

