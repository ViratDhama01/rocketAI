# Rocket AI

A 3D spaceflight simulator with a web frontend and a Python bridge for the PPO policy.

- [frontend/](frontend/) contains the Vite app. From that directory, run `npm install` and `npm run dev`.
- [server.py](server.py) exposes the FastAPI bridge. From the repository root, install the dependencies in [requirement.txt](requirement.txt) and run `python -m uvicorn server:app`.
- The API loads `models/best/best_model.zip` at startup. Check that the checkpoint exists before starting the API.
