from typing import Literal

from fastapi import FastAPI, Response
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: Literal["ai-engine"] = "ai-engine"


app = FastAPI(title="DevOpsAI AI Engine")


@app.get("/health")
def health(response: Response) -> HealthResponse:
    response.headers["Cache-Control"] = "no-store"
    return HealthResponse()
