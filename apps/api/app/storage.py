from pathlib import Path
from urllib.parse import quote
import httpx

from app.config import get_settings


class StorageError(RuntimeError):
    pass


class StorageService:
    """Private media storage supporting Supabase Storage and local disk fallback."""

    def __init__(self) -> None:
        self.settings = get_settings()

    @property
    def use_local(self) -> bool:
        return self.settings.storage_backend == "local" or not (
            self.settings.supabase_url and self.settings.supabase_service_role_key
        )

    def upload_bytes(self, object_path: str, data: bytes, content_type: str) -> str:
        clean_path = object_path.lstrip("/")
        if self.use_local:
            target = Path(self.settings.local_storage_dir) / clean_path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            return clean_path

        url = (
            f"{self.settings.supabase_url.rstrip('/')}/storage/v1/object/"
            f"{self.settings.supabase_storage_bucket}/{quote(clean_path)}"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "apikey": self.settings.supabase_service_role_key,
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(url, headers=headers, content=data)
        if resp.status_code >= 400:
            raise StorageError(f"Storage upload failed ({resp.status_code}): {resp.text}")
        return clean_path

    def create_signed_url(self, object_path: str, expires_in_seconds: int = 300) -> str:
        clean_path = object_path.lstrip("/")
        if self.use_local:
            return f"/api/v1/media/local/{quote(clean_path)}"

        url = (
            f"{self.settings.supabase_url.rstrip('/')}/storage/v1/object/sign/"
            f"{self.settings.supabase_storage_bucket}/{quote(clean_path)}"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "apikey": self.settings.supabase_service_role_key,
            "Content-Type": "application/json",
        }
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(url, headers=headers, json={"expiresIn": expires_in_seconds})
        if resp.status_code >= 400:
            raise StorageError(f"Signed URL creation failed ({resp.status_code}): {resp.text}")
        signed_path = resp.json().get("signedURL", "")
        if signed_path.startswith("http"):
            return signed_path
        return f"{self.settings.supabase_url.rstrip('/')}/storage/v1{signed_path}"

    def delete_object(self, object_path: str) -> None:
        clean_path = object_path.lstrip("/")
        if self.use_local:
            target = Path(self.settings.local_storage_dir) / clean_path
            if target.exists():
                target.unlink()
            return

        url = (
            f"{self.settings.supabase_url.rstrip('/')}/storage/v1/object/"
            f"{self.settings.supabase_storage_bucket}"
        )
        headers = {
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "apikey": self.settings.supabase_service_role_key,
            "Content-Type": "application/json",
        }
        with httpx.Client(timeout=10.0) as client:
            resp = client.request("DELETE", url, headers=headers, json={"prefixes": [clean_path]})
        if resp.status_code >= 400:
            raise StorageError(f"Storage delete failed ({resp.status_code}): {resp.text}")


storage_service = StorageService()
