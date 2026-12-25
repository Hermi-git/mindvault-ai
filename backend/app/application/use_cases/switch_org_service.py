from __future__ import annotations

from app.domain.ports.inbound.auth.org_switch_inbound_contracts import (
    SwitchOrganizationCommand,
    SwitchOrganizationResult,
    SwitchOrganizationUseCase,
)


class SwitchOrganizationService(SwitchOrganizationUseCase):
    def __init__(
        self,
        *,
        uow_factory,
        token_service,
        access_token_ttl_seconds: int,
        refresh_token_ttl_seconds: int,
    ) -> None:
        self._uow_factory = uow_factory
        self._token_service = token_service
        self._access_token_ttl_seconds = access_token_ttl_seconds
        self._refresh_token_ttl_seconds = refresh_token_ttl_seconds

    async def execute(
        self, command: SwitchOrganizationCommand
    ) -> SwitchOrganizationResult:
        async with self._uow_factory() as uow:
            membership = await uow.memberships.get_active_membership(
                user_id=command.user_id,
                org_id=command.target_org_id,
            )
            if not membership:
                raise ValueError("User does not have access to target organization")

            claims = {
                "sub": str(command.user_id),
                "org_id": str(command.target_org_id),
                "role": str(membership.role),
            }
            # Same issuer as sign-in, so the API accepts and can refresh them.
            access_token = await self._token_service.issue_access(
                claims=claims, ttl_seconds=self._access_token_ttl_seconds
            )
            refresh_token, _, _ = await self._token_service.issue_refresh(
                claims=claims, ttl_seconds=self._refresh_token_ttl_seconds
            )
            return SwitchOrganizationResult(
                access_token=access_token,
                refresh_token=refresh_token,
                active_org_id=command.target_org_id,
            )
