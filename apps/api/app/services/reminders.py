from datetime import date, datetime, time, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def _safe_zone(tz_name: str | None) -> ZoneInfo:
    try:
        return ZoneInfo(tz_name or "Asia/Kolkata")
    except ZoneInfoNotFoundError:
        return ZoneInfo("Asia/Kolkata")


def reminder_occurs_on_date(
    *,
    recurrence_rule: str,
    days_of_week: list[int] | None,
    start_date: date,
    target_date: date,
) -> bool:
    """Return True if an active reminder schedule applies on target_date."""
    if target_date < start_date:
        return False
    weekday = target_date.weekday()  # 0=Mon .. 6=Sun
    if recurrence_rule == "once":
        return target_date == start_date
    if recurrence_rule == "daily":
        return True
    if recurrence_rule == "weekdays":
        return weekday < 5
    if recurrence_rule == "weekends":
        return weekday >= 5
    if recurrence_rule == "weekly":
        allowed = days_of_week or [start_date.weekday()]
        return weekday in allowed
    return False


def build_today_occurrences(
    reminders: list[dict],
    events: list[dict],
    *,
    default_timezone: str = "Asia/Kolkata",
    now_utc: datetime | None = None,
) -> tuple[list[dict], dict | None]:
    """Compute today's reminder occurrences and pick the next due reminder."""
    ref_utc = now_utc or datetime.now(timezone.utc)
    event_by_key: dict[tuple[str, str], dict] = {}
    for ev in events:
        sched = ev["scheduled_for"]
        if isinstance(sched, datetime):
            sched_key = sched.astimezone(timezone.utc).isoformat()
        else:
            sched_key = str(sched)
        key = (str(ev["reminder_id"]), sched_key)
        if key not in event_by_key:
            event_by_key[key] = ev

    occurrences: list[dict] = []
    for rem in reminders:
        if rem.get("status") != "active":
            continue
        tz = _safe_zone(rem.get("timezone") or default_timezone)
        local_now = ref_utc.astimezone(tz)
        local_today = local_now.date()

        start_dt = rem["start_date"]
        if isinstance(start_dt, str):
            start_dt = date.fromisoformat(start_dt)

        if not reminder_occurs_on_date(
            recurrence_rule=rem["recurrence_rule"],
            days_of_week=rem.get("days_of_week") or [],
            start_date=start_dt,
            target_date=local_today,
        ):
            continue

        tod = rem["time_of_day"]
        if isinstance(tod, str):
            tod = time.fromisoformat(tod)

        scheduled_local = datetime.combine(local_today, tod, tzinfo=tz)
        scheduled_utc = scheduled_local.astimezone(timezone.utc)
        latest_ev = event_by_key.get((str(rem["id"]), scheduled_utc.isoformat()))
        current_status = latest_ev["event_type"] if latest_ev else "scheduled"

        occurrences.append(
            {
                "reminder_id": str(rem["id"]),
                "title": rem["title"],
                "instruction": rem.get("instruction"),
                "person_profile_id": str(rem["person_profile_id"]) if rem.get("person_profile_id") else None,
                "person_name": rem.get("person_name"),
                "person_relationship": rem.get("person_relationship"),
                "person_avatar_url": rem.get("person_avatar_url"),
                "time_of_day": tod.strftime("%H:%M"),
                "timezone": str(tz),
                "recurrence_rule": rem["recurrence_rule"],
                "scheduled_for": scheduled_utc.isoformat(),
                "status": current_status,
                "is_due": scheduled_local <= local_now and current_status in ("scheduled", "sent"),
            }
        )

    occurrences.sort(key=lambda item: item["scheduled_for"])

    next_due = None
    for item in occurrences:
        if item["status"] in ("scheduled", "sent"):
            next_due = item
            break

    return occurrences, next_due
