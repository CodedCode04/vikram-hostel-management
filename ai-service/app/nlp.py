"""Reads a bio with all-MiniLM-L6-v2, run through ONNX (fastembed) so it fits a small instance.

Comparing two bios directly does not work: the model measures topic, so "quiet person, silent room"
and "loud person, noisy room" come out 99% alike. Instead one bio is placed on a quiet-to-lively
scale, and the result is only ever a suggestion the student confirms: negations ("not a party
person") can still be read backwards.
"""
from __future__ import annotations

import logging
import os
import threading

import numpy as np

MODEL = "sentence-transformers/all-MiniLM-L6-v2"
_model, _failed, _lock = None, False, threading.Lock()
log = logging.getLogger("nlp")


def _load():
    global _model, _failed
    with _lock:
        if _model is None and not _failed:
            try:
                from fastembed import TextEmbedding
                _model = TextEmbedding(MODEL, cache_dir=os.getenv("MODEL_CACHE_DIR") or None)
            except Exception:
                _failed = True  # matching does not depend on it; students just get no suggestion
                log.exception("Bio model unavailable")
    return _model


QUIET = ["I need a quiet, silent room.", "Please keep noise down, I study in silence.",
         "I keep to myself and prefer no visitors.", "No loud music or calls at night.",
         "I am a quiet person who likes peace."]
LIVELY = ["I like a loud, lively room with music on.", "Friends come over and we make a lot of noise.",
          "I play music on speakers and talk late into the night.", "I love parties and having people around.",
          "I am a loud, social person."]
# Between these the bio says nothing clear about noise, so no suggestion is made.
QUIET_BELOW, LIVELY_ABOVE = -0.07, 0.13
_scale = None


def _embed(texts):
    model = _load()
    return None if model is None else np.array(list(model.embed(texts)))


def read_noise(text: str) -> dict:
    """{"noise": 0 quiet | 1 lively | None unclear}"""
    global _scale
    if _scale is None:
        ends = _embed(QUIET + LIVELY)
        if ends is None:
            return {"noise": None}
        quiet, lively = ends[:len(QUIET)].mean(0), ends[len(QUIET):].mean(0)
        axis = lively - quiet
        _scale = ((quiet + lively) / 2, axis / np.linalg.norm(axis))
    middle, axis = _scale
    at = float((_embed([text])[0] - middle) @ axis)
    return {"noise": 0 if at < QUIET_BELOW else 1 if at > LIVELY_ABOVE else None}
