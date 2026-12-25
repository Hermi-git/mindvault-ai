from __future__ import annotations

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StrictBool,
    StrictInt,
    StrictStr,
)


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    email: EmailStr
    password: StrictStr = Field(..., min_length=8, max_length=128)
    full_name: StrictStr = Field(..., min_length=2, max_length=255)
    organization_name: StrictStr = Field(..., min_length=2, max_length=255)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    email: EmailStr
    password: StrictStr = Field(..., min_length=8, max_length=128)
    org_slug: StrictStr | None = None


class SwitchOrgRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    target_org_id: StrictStr


class RefreshTokenRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    refresh_token: StrictStr


class InviteMemberRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    email: EmailStr
    role: StrictStr = Field(..., pattern="^(OWNER|ADMIN|MEMBER)$")


class AcceptInvitationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    invitation_token: StrictStr


class RegisterViaInvitationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    invitation_token: StrictStr
    password: StrictStr = Field(..., min_length=8, max_length=128)
    full_name: StrictStr = Field(..., min_length=2, max_length=255)


class MembersListQuery(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    page: StrictInt = Field(default=1, ge=1)
    page_size: StrictInt = Field(default=20, ge=1, le=100)


class PatchMemberRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: StrictStr | None = Field(default=None, pattern="^(OWNER|ADMIN|MEMBER)$")
    status: StrictStr | None = Field(
        default=None, pattern="^(ACTIVE|SUSPENDED|INVITED)$"
    )


class MFAEnableRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    code: StrictStr = Field(..., min_length=6, max_length=8)


class MFAVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    mfa_attempt_token: StrictStr
    code: StrictStr = Field(..., min_length=6, max_length=8)


class CreateSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    title: StrictStr = Field(..., min_length=1, max_length=255)


DocumentId = Annotated[
    StrictStr, Field(pattern="^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
]


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    message: StrictStr = Field(..., min_length=1, max_length=10000)
    # Answer from these documents only. Empty means the whole library.
    document_ids: list[DocumentId] = Field(default_factory=list, max_length=20)
    style: Literal["balanced", "brief", "detailed", "steps"] = "balanced"
    # "provider:model", for example "gemini:gemini-helium". None means the default.
    model: StrictStr | None = Field(
        default=None, pattern=r"^[a-z]{1,32}:[A-Za-z0-9._:-]{1,150}$"
    )


class SaveModelKeyRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        strict=True,
        str_strip_whitespace=True,
        hide_input_in_errors=True,
    )
    api_key: StrictStr = Field(..., pattern=r"^[\x21-\x7e]{16,400}$", repr=False)


class RenameSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    title: StrictStr = Field(..., min_length=1, max_length=255)


class SaveAnswerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    saved: StrictBool


class SearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    query: StrictStr = Field(..., min_length=1, max_length=10000)
    top_k: StrictInt = Field(default=5, ge=1, le=50)


class CreateSesssionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    initial_message: StrictStr = Field(..., min_length=1, max_length=10000)
