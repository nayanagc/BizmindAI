from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class DatasetPayload(BaseModel):
    id: str
    workspaceId: str
    fileName: str = "uploaded-dataset"
    reportDate: str | None = None
    datasetType: str | None = None
    description: str | None = None
    categoryColumn: str | None = None
    columnMappings: dict[str, Any] = Field(default_factory=dict)
    rows: list[dict[str, Any]] = Field(default_factory=list)


class AnomalyRequest(DatasetPayload):
    approvalLimit: float | None = None
    historyRows: list[dict[str, Any]] = Field(default_factory=list)


class ChatDataset(DatasetPayload):
    pass


class ChatHistoryMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    workspaceId: str
    question: str
    activeDatasetId: str | None = None
    datasets: list[ChatDataset] = Field(default_factory=list)
    history: list[ChatHistoryMessage] = Field(default_factory=list)


class ForecastRequest(BaseModel):
    rows: list[dict[str, Any]]
    dateColumn: str | None = None
    valueColumn: str | None = None
    horizonDays: int = Field(default=30, ge=7, le=180)
