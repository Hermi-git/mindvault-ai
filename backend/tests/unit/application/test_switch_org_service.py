"""Unit tests for organization switch use case."""

from __future__ import annotations

from uuid import uuid4

import pytest

from app.application.use_cases.switch_org_service import SwitchOrganizationService
from app.domain.entities.organization_membership import OrganizationMembership
from app.domain.ports.inbound.auth.org_switch_inbound_contracts import (
    SwitchOrganizationCommand,
)
from app.domain.value_objects.membership_status import MembershipStatus
from app.domain.value_objects.user_role import UserRole
from app.infrastructure.security.redis_services import TokenService
from tests.helpers.mocks import FakeMembershipRepo, FakeUoW, uow_factory


class FakeRedis:
    def __init__(self) -> None:
        self.values: dict = {}

    async def set(self, key, value, ex=None):
        self.values[key] = value

    async def get(self, key):
        return self.values.get(key)

    async def exists(self, key):
        return key in self.values

    async def delete(self, *keys):
        for key in keys:
            self.values.pop(key, None)


def _token_service() -> TokenService:
    return TokenService(
        FakeRedis(),
        keys={"k1": "switch-secret-switch-secret-switch"},
        active_kid="k1",
        issuer="mindvault-ai",
        audience="mindvault-clients",
    )


@pytest.mark.unit
@pytest.mark.asyncio
async def test_switch_org_issues_new_tokens() -> None:
    tokens = _token_service()
    user_id = uuid4()
    org_id = uuid4()
    uow = FakeUoW(
        memberships=FakeMembershipRepo(
            memberships=[
                OrganizationMembership(
                    id=uuid4(),
                    org_id=org_id,
                    user_id=user_id,
                    role=UserRole.ADMIN,
                    status=MembershipStatus.ACTIVE,
                )
            ]
        )
    )
    service = SwitchOrganizationService(
        uow_factory=uow_factory(uow),
        token_service=tokens,
        access_token_ttl_seconds=3600,
        refresh_token_ttl_seconds=86400,
    )
    result = await service.execute(
        SwitchOrganizationCommand(user_id=user_id, target_org_id=org_id)
    )
    # The API must accept the new token, and the refresh token must be usable.
    claims = tokens.decode(result.access_token)
    assert claims["org_id"] == str(org_id)
    assert claims["role"] == "admin"
    refresh = tokens.decode(result.refresh_token)
    rotated = await tokens.rotate_refresh(
        presented_jti=refresh["jti"],
        user_id=refresh["sub"],
        org_id=refresh["org_id"],
        role=refresh["role"],
        access_ttl=60,
        refresh_ttl=60,
    )
    assert rotated["access_token"]
    assert result.active_org_id == org_id


@pytest.mark.unit
@pytest.mark.asyncio
async def test_switch_org_denies_without_membership() -> None:
    service = SwitchOrganizationService(
        uow_factory=uow_factory(FakeUoW()),
        token_service=_token_service(),
        access_token_ttl_seconds=60,
        refresh_token_ttl_seconds=60,
    )
    with pytest.raises(ValueError, match="does not have access"):
        await service.execute(
            SwitchOrganizationCommand(user_id=uuid4(), target_org_id=uuid4())
        )


@pytest.mark.unit
@pytest.mark.asyncio
async def test_bad_tokens_are_value_errors_so_the_api_answers_401() -> None:
    tokens = _token_service()
    expired = await tokens.issue_access(claims={"sub": "u"}, ttl_seconds=-5)
    with pytest.raises(ValueError, match="expired"):
        tokens.decode(expired)
    with pytest.raises(ValueError, match="Invalid token"):
        tokens.decode("not-a-token")
