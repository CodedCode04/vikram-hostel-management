from __future__ import annotations

import hmac
import os
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from . import allocator, engine, learning, nlp

KEY = os.getenv("AI_INTERNAL_KEY", "")
if not KEY:
    if os.getenv("ENV", "development") == "production":
        raise RuntimeError("AI_INTERNAL_KEY must be set in production")
    KEY = "dev-internal-key"

Unit = Field(ge=0, le=1)


class HardConstraints(BaseModel):
    smokes: bool = False
    acceptsSmoker: bool = False
    drinks: bool = False
    acceptsDrinker: bool = False


class SoftProfile(BaseModel):
    sleepScore: float = Unit
    shiftScore: float = Unit
    workHoursNorm: float = Unit
    cleanlinessNorm: float = Unit
    noiseScore: float = Field(default=0.5, ge=0, le=1)
    sports: list[str] = Field(default_factory=list, max_length=20)


class Person(BaseModel):
    id: str
    hardConstraints: HardConstraints = Field(default_factory=HardConstraints)
    softProfile: SoftProfile
    roomType: int = Field(default=0, ge=0, le=4)


class Room(BaseModel):
    id: str
    capacity: int = Field(ge=1, le=12)
    occupants: list[Person] = Field(default_factory=list)


class Weighted(BaseModel):
    weights: dict[str, float] = Field(default_factory=lambda: dict(engine.DEFAULT_WEIGHTS))


class MatchRequest(Weighted):
    target: Person
    candidates: list[Person] = Field(max_length=2000)


class RoomRequest(Weighted):
    target: Person
    rooms: list[Room] = Field(max_length=2000)


class AllocateRequest(Weighted):
    residents: list[Person] = Field(max_length=400)
    rooms: list[Room] = Field(max_length=1000)
    partners: list[tuple[str, str]] = Field(default_factory=list)
    timeBudget: float = Field(default=4.0, gt=0, le=20)


class PersonaRequest(BaseModel):
    people: list[Person] = Field(max_length=5000)


class OutcomeRow(BaseModel):
    featureDeltas: dict[str, float]
    conflict: bool


class TrainRequest(Weighted):
    rows: list[OutcomeRow] = Field(max_length=50000)


class BioRequest(BaseModel):
    text: str = Field(min_length=1, max_length=400)


def internal_only(x_internal_api_key: str = Header(default="")):
    if not hmac.compare_digest(x_internal_api_key.encode(), KEY.encode()):
        raise HTTPException(401, "Invalid internal API key")


app = FastAPI(title="Hostel matching engine", version="1.0.0")
api = {"dependencies": [Depends(internal_only)]}


@app.get("/health")
def health() -> dict[str, Literal["ok"]]:
    return {"status": "ok"}


@app.post("/api/v1/match", **api)
def match(req: MatchRequest):
    return {"matches": engine.rank_candidates(req.target, req.candidates, req.weights)}


@app.post("/api/v1/rooms/rank", **api)
def rooms(req: RoomRequest):
    return {"rooms": engine.rank_rooms(req.target, req.rooms, req.weights)}


@app.post("/api/v1/allocate", **api)
def allocate(req: AllocateRequest):
    return allocator.allocate(req.residents, req.rooms, req.weights, req.partners, req.timeBudget)


@app.post("/api/v1/personas", **api)
def personas(req: PersonaRequest):
    return learning.personas(req.people)


@app.post("/api/v1/train", **api)
def train(req: TrainRequest):
    return learning.train_conflict_model(req.rows, req.weights)


@app.post("/api/v1/read-bio", **api)
def read_bio(req: BioRequest):
    return nlp.read_noise(req.text)
