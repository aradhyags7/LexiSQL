"""Bearer authentication for protected local operations."""

import hashlib
import hmac
import json
from typing import Literal

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, SecretStr, TypeAdapter

from backend.config import settings


Role = Literal["researcher", "analyst", "stenographer", "reviewer", "administrator"]


class Credential(BaseModel):
    actor: str = Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_.@-]+$")
    role: Role
    token: SecretStr


def configured_credentials(value: str) -> list[tuple[Credential, bytes]]:
    entries = TypeAdapter(list[Credential]).validate_json(value)
    result = [(entry, hashlib.sha256(entry.token.get_secret_value().encode()).digest()) for entry in entries]
    if any(len(entry.token.get_secret_value()) < 32 for entry in entries):
        raise ValueError("Protected-operation tokens must contain at least 32 characters.")
    if len({entry.actor for entry in entries}) != len(entries) or len({digest for _, digest in result}) != len(result):
        raise ValueError("Protected-operation credentials must have distinct actors and tokens.")
    return result


try:
    credentials = configured_credentials(settings.access_tokens.get_secret_value())
except (ValueError, json.JSONDecodeError):
    raise RuntimeError("LEXISQL_ACCESS_TOKENS is invalid.") from None

bearer = HTTPBearer(auto_error=False)


def require_role(*roles: Role):
    def authorized(auth: HTTPAuthorizationCredentials | None = Depends(bearer)) -> Credential:
        if auth is not None and len(auth.credentials) <= 1024:
            digest = hashlib.sha256(auth.credentials.encode()).digest()
            identity = next((entry for entry, expected in credentials if hmac.compare_digest(digest, expected)), None)
            if identity:
                if identity.role in roles:
                    return identity
                raise HTTPException(403, "This role cannot perform the operation.")
        raise HTTPException(401, "A valid access token is required.", headers={"WWW-Authenticate": "Bearer"})
    return authorized


_read_roles = require_role("analyst", "researcher", "stenographer", "reviewer", "administrator")


def require_data_read(auth: HTTPAuthorizationCredentials | None = Depends(bearer)) -> None:
    if settings.require_read_auth:
        _read_roles(auth)
