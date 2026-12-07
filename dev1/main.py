from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from dev1.db import SessionDep
from dev1.auth import router as auth_router
from dev1.shop import router as shop_router

app = FastAPI()

app.mount("/static", StaticFiles(directory="dev1/static"), name="static")

app.include_router(auth_router)
app.include_router(shop_router)
