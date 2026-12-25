from __future__ import annotations

from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.adapters.outbound.db.sqlalchemy_models import ModelKeyORM
from app.domain.ports.outbound.model_key_repository import (
    ModelKey,
    ModelKeyRepository,
)


class ModelKeyRepositoryImpl(ModelKeyRepository):
    def __init__(self, *, session_factory: async_sessionmaker) -> None:
        self._session_factory = session_factory

    async def list_for_user(self, user_id: UUID) -> list[ModelKey]:
        async with self._session_factory() as session:
            rows = await session.scalars(
                select(ModelKeyORM).where(ModelKeyORM.user_id == user_id)
            )
            return [
                ModelKey(
                    provider=row.provider,
                    encrypted=row.encrypted_key,
                    last_four=row.last_four,
                )
                for row in rows
            ]

    async def save(self, user_id: UUID, key: ModelKey) -> None:
        values = {"encrypted_key": key.encrypted, "last_four": key.last_four}
        statement = (
            insert(ModelKeyORM)
            .values(user_id=user_id, provider=key.provider, **values)
            .on_conflict_do_update(
                index_elements=["user_id", "provider"],
                set_=values | {"created_at": func.now()},
            )
        )
        async with self._session_factory() as session:
            await session.execute(statement)
            await session.commit()

    async def delete(self, user_id: UUID, provider: str) -> None:
        async with self._session_factory() as session:
            await session.execute(
                delete(ModelKeyORM).where(
                    ModelKeyORM.user_id == user_id, ModelKeyORM.provider == provider
                )
            )
            await session.commit()
