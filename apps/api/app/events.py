import asyncio
from collections import defaultdict
from uuid import UUID

_SUBSCRIBERS: dict[str, set[tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]]] = defaultdict(set)


def subscribe_patient_events(patient_id: UUID) -> tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]:
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[str] = asyncio.Queue(maxsize=16)
    _SUBSCRIBERS[str(patient_id)].add((loop, queue))
    return loop, queue


def unsubscribe_patient_events(
    patient_id: UUID,
    entry: tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]],
) -> None:
    _SUBSCRIBERS[str(patient_id)].discard(entry)


def notify_patient_update(patient_id: UUID, event_name: str = "sync") -> None:
    """Push an immediate lightweight sync notification to connected Patient Mode streams."""
    pid = str(patient_id)
    for loop, queue in list(_SUBSCRIBERS.get(pid, ())):
        if loop.is_closed():
            continue

        def _put(q: asyncio.Queue[str] = queue, ev: str = event_name) -> None:
            if not q.full():
                q.put_nowait(ev)

        loop.call_soon_threadsafe(_put)
