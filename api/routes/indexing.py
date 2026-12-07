from fastapi import APIRouter, HTTPException
import os
import sqlite3

from api.auth import is_authorized
from api.core.config import DB_PATH
from api.core.indexing_queue import enqueue_indexing_request, get_queue_status, get_all_queue_statuses, request_cancel

indexingRouter = APIRouter()
USER = os.environ.get("USER", "")


def _get_dataset_path(dataset_id: int) -> str:
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    try:
        cur = con.cursor()
        cur.execute("SELECT path FROM datasets WHERE id = ?", (dataset_id,))
        row = cur.fetchone()
    finally:
        con.close()
    if row is None:
        raise HTTPException(status_code=404, detail="That dataset no longer exists.")
    return row["path"]


@indexingRouter.post("/admin/datasets/{dataset_id}/reindex")
def reindexDataset(dataset_id: int):
    if not is_authorized(USER):
        raise HTTPException(status_code=403, detail="Not Authorized")
    path = _get_dataset_path(dataset_id)
    enqueue_indexing_request(dataset_id, path, USER)
    return {"status": "queued"}


@indexingRouter.get("/admin/datasets/{dataset_id}/index-status")
def datasetIndexStatus(dataset_id: int):
    if not is_authorized(USER):
        raise HTTPException(status_code=403, detail="Not Authorized")
    return get_queue_status(dataset_id)


@indexingRouter.get("/admin/index-status/all")
def allIndexStatuses():
    if not is_authorized(USER):
        raise HTTPException(status_code=403, detail="Not Authorized")
    con = sqlite3.connect(DB_PATH)
    try:
        cur = con.cursor()
        cur.execute("SELECT id FROM datasets")
        ids = [row[0] for row in cur.fetchall()]
    finally:
        con.close()
    return get_all_queue_statuses(ids)


@indexingRouter.post("/admin/datasets/{dataset_id}/cancel-index")
def cancelIndexDataset(dataset_id: int):
    if not is_authorized(USER):
        raise HTTPException(status_code=403, detail="Not Authorized")
    if not request_cancel(dataset_id):
        raise HTTPException(status_code=409, detail="This dataset isn't currently being indexed.")
    return {"status": "cancel_requested"}
