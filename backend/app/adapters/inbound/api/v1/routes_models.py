from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.application.dto.requests import SaveModelKeyRequest
from app.application.dto.responses import ModelProviderItem, ModelsResponse
from app.domain.exceptions import LLMError
from app.infrastructure.di.container import Container
from app.infrastructure.security.auth import get_current_claims
from app.infrastructure.security.rate_limit import rate_limit

router = APIRouter(prefix="/models", tags=["models"])


@router.get("", response_model=ModelsResponse, summary="Models I can ask")
async def list_models(
    claims: dict = Depends(get_current_claims),
    model_service=Depends(Container.get_model_service),
) -> ModelsResponse:
    choices = await model_service.choices(user_id=UUID(claims["sub"]))
    return ModelsResponse(
        providers=[
            ModelProviderItem(
                id=choice.provider.id,
                name=choice.provider.name,
                models=choice.models,
                key_last_four=choice.last_four,
                problem=choice.problem,
            )
            for choice in choices
        ]
    )


@router.put(
    "/keys/{provider_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Use my own key for a provider",
    # Each call tries the key with its provider.
    dependencies=[Depends(rate_limit(scope="model_keys", limit=20, window=60))],
)
async def save_key(
    provider_id: str,
    payload: SaveModelKeyRequest,
    claims: dict = Depends(get_current_claims),
    model_service=Depends(Container.get_model_service),
) -> None:
    try:
        await model_service.save_key(
            user_id=UUID(claims["sub"]),
            provider_id=provider_id,
            api_key=payload.api_key,
        )
    except LLMError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail=str(exc)
        ) from exc


@router.delete(
    "/keys/{provider_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Forget my key for a provider",
)
async def delete_key(
    provider_id: str,
    claims: dict = Depends(get_current_claims),
    model_service=Depends(Container.get_model_service),
) -> None:
    await model_service.delete_key(user_id=UUID(claims["sub"]), provider_id=provider_id)
