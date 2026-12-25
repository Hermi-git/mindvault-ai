from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class RegisterResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    user_id: str
    default_org_id: str | None = None


class TokenPairResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class SwitchOrgResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    access_token: str
    refresh_token: str
    active_org_id: str


class MeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    user_id: str
    org_id: str
    role: str


class ProfileResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    user_id: str
    email: str
    full_name: str
    role: str
    mfa_enabled: bool
    org_id: str
    org_name: str


class InvitationPreviewResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    email: str
    role: str
    organization_name: str
    has_account: bool


class MFAPartialResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    status: str = "MFA_REQUIRED"
    mfa_attempt_token: str
    expires_in_seconds: int


class MFAEnrollResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    secret: str
    provisioning_uri: str


class InviteMemberResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    invitation_token: str
    invite_url: str


class SessionResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    title: str
    created_at: str | None = None


class ChatSessionItem(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    title: str
    created_at: str | None = None
    last_message_at: str | None = None


class ChatSessionsListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[ChatSessionItem]
    total: int
    page: int
    page_size: int


class ChatMessageItem(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    role: str
    content: str
    citations: list[dict]
    created_at: str | None = None
    saved: bool = False
    stopped: bool = False
    model: str | None = None


class SavedAnswerItem(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    session_id: str
    question: str
    answer: str
    citations: list[dict]
    saved_at: str | None = None


class SavedAnswersResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[SavedAnswerItem]


class ChatSessionDetailResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    session: ChatSessionItem
    messages: list[ChatMessageItem]


class UsageResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    org_id: str
    period_start: str
    total_tokens: int
    total_documents: int
    total_events: int


class ActivityDay(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    date: str
    questions: int
    uploads: int
    tokens: int


class ActivityResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[ActivityDay]


class MembersListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[dict]
    total: int
    page: int
    page_size: int


class OrganizationsListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[dict]
    total: int
    page: int
    page_size: int


class SearchChunkResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    text: str
    score: float
    source: str
    metadata: dict
    vector_score: float | None = None
    key_score: float | None = None
    rerank_score: float | None = None
    retrieval_sources: list[str]
    citation: dict


class SearchResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    items: list[SearchChunkResponse]
    citations: list[dict]
    total: int


class CreateSessionresponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    session_id: str
    title: str | None = None
    created_at: str
    last_message_at: str


class ModelProviderItem(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str
    name: str
    # The first one is the default.
    models: list[str]
    key_last_four: str | None = None
    problem: str | None = None


class ModelsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    providers: list[ModelProviderItem]
