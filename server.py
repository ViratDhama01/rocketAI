from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock

import gymnasium as gym
import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from gymnasium.envs.box2d.lunar_lander import SCALE, VIEWPORT_H, VIEWPORT_W
from stable_baselines3 import PPO

ROOT = Path(__file__).resolve().parent
MODEL_PATH = ROOT / "models" / "best" / "best_model.zip"
ENV_ID = "LunarLander-v3"

model = None
env = None
observation = None
last_action = None
episode_reward = 0.0
episode_steps = 0
episode_done = False
start_altitude = 1.4
start_x = 0.0
target_zone = "shiv-shakti"
target_offset = 0.0
previous_target_shaping = None
lock = Lock()

TARGET_OFFSETS = {
    "shiv-shakti": 0.0,
    "west-ridge": -0.22,
    "east-ridge": 0.22,
}

class ResetRequest(BaseModel):
    altitude: float = Field(default=1.4, ge=1.0, le=2.2)
    landing_zone: str = "shiv-shakti"
    start_x: float = Field(default=0.0, ge=-0.32, le=0.32)


ACTION_NAMES = {
    0: "Coast",
    1: "Left thruster",
    2: "Main engine",
    3: "Right thruster",
}


def snapshot(reward=0.0, terminated=False, truncated=False, info=None):
    obs = np.asarray(observation, dtype=float)
    safe_landing = bool(
        episode_done
        and obs[6] > 0.5
        and obs[7] > 0.5
        and episode_reward >= 200
        and abs(obs[0]) < 0.25
        and abs(obs[2]) < 0.45
        and abs(obs[3]) < 0.45
        and abs(obs[4]) < 0.10
        and abs(obs[5]) < 0.25
    )
    return {
        "observation": obs.tolist(),
        "x": float(obs[0]),
        "altitude": float(obs[1]),
        "horizontal_velocity": float(obs[2]),
        "vertical_velocity": float(obs[3]),
        "angle": float(obs[4]),
        "angular_velocity": float(obs[5]),
        "left_leg_contact": bool(obs[6] > 0.5),
        "right_leg_contact": bool(obs[7] > 0.5),
        "action": last_action,
        "action_name": ACTION_NAMES.get(last_action, "Waiting for policy"),
        "reward": float(reward),
        "episode_reward": float(episode_reward),
        "episode_steps": episode_steps,
        "starting_altitude": start_altitude,
        "starting_x": start_x,
        "landing_zone": target_zone,
        "target_offset": target_offset,
        "terminated": terminated,
        "truncated": truncated,
        "done": episode_done,
        "safe_landing": safe_landing,
        "landing_failure": bool(episode_done and not safe_landing),
        "info": info or {},
    }


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global model, env, observation
    if not MODEL_PATH.exists():
        raise RuntimeError(f"PPO model not found: {MODEL_PATH}")
    model = PPO.load(str(MODEL_PATH), device="cpu")
    env = gym.make(ENV_ID)
    observation, _ = env.reset()
    yield
    env.close()


app = FastAPI(title="Rocket AI PPO Bridge", lifespan=lifespan)


@app.get("/api/health")
def health():
    return {
        "online": model is not None and env is not None,
        "model": MODEL_PATH.name,
        "environment": ENV_ID,
        "action_space": str(model.action_space) if model is not None else None,
    }


@app.get("/api/state")
def get_state():
    with lock:
        if observation is None:
            raise HTTPException(status_code=503, detail="Simulation is starting")
        return snapshot()


@app.post("/api/reset")
def reset(request: ResetRequest):
    global observation, last_action, episode_reward, episode_steps, episode_done
    global start_altitude, start_x, target_zone, target_offset, previous_target_shaping
    with lock:
        if env is None:
            raise HTTPException(status_code=503, detail="Simulation is starting")
        if request.landing_zone not in TARGET_OFFSETS:
            raise HTTPException(status_code=422, detail="Unknown landing zone")

        observation, _ = env.reset()
        start_altitude = float(request.altitude)
        start_x = float(request.start_x)
        target_zone = request.landing_zone
        target_offset = TARGET_OFFSETS[target_zone]
        raw_env = env.unwrapped
        half_width = VIEWPORT_W / SCALE / 2
        target_shift = target_offset * half_width
        altitude_scale = VIEWPORT_H / SCALE / 2
        vertical_shift = (start_altitude - float(observation[1])) * altitude_scale

        # Move the actual Box2D touchdown surface and its pad markers to the selected zone.
        raw_env.moon.position = (raw_env.moon.position.x + target_shift, raw_env.moon.position.y)
        raw_env.helipad_x1 += target_shift
        raw_env.helipad_x2 += target_shift
        raw_env.sky_polys = [
            [(point[0] + target_shift, point[1]) for point in polygon]
            for polygon in raw_env.sky_polys
        ]

        # Start the craft at the requested horizontal approach point relative to that pad.
        craft_shift = (target_offset + start_x - float(observation[0])) * half_width
        for body in [raw_env.lander, *raw_env.legs]:
            body.position = (body.position.x + craft_shift, body.position.y + vertical_shift)

        observation = observation.copy()
        observation[0] = start_x
        observation[1] = start_altitude
        previous_target_shaping = None
        last_action = None
        episode_reward = 0.0
        episode_steps = 0
        episode_done = False
        return snapshot()


def target_relative_shaping(obs):
    return (
        -100 * np.sqrt(obs[0] * obs[0] + obs[1] * obs[1])
        - 100 * np.sqrt(obs[2] * obs[2] + obs[3] * obs[3])
        - 100 * abs(obs[4])
        + 10 * obs[6]
        + 10 * obs[7]
    )


@app.post("/api/step")
def step():
    global observation, last_action, episode_reward, episode_steps, episode_done, previous_target_shaping
    with lock:
        if env is None or model is None:
            raise HTTPException(status_code=503, detail="Simulation is starting")
        if episode_done:
            return snapshot()
        action, _ = model.predict(observation, deterministic=True)
        last_action = int(np.asarray(action).item())
        raw_previous_shaping = env.unwrapped.prev_shaping
        next_observation, reward, terminated, truncated, info = env.step(last_action)
        raw_current_shaping = env.unwrapped.prev_shaping
        next_observation = np.asarray(next_observation, dtype=np.float32).copy()
        next_observation[0] -= target_offset
        target_shaping = target_relative_shaping(next_observation)
        if (
            previous_target_shaping is not None
            and raw_previous_shaping is not None
            and raw_current_shaping is not None
            and not terminated
            and not truncated
        ):
            raw_shaping_delta = raw_current_shaping - raw_previous_shaping
            target_shaping_delta = target_shaping - previous_target_shaping
            reward += target_shaping_delta - raw_shaping_delta
        previous_target_shaping = target_shaping
        observation = next_observation
        episode_steps += 1
        episode_done = bool(terminated or truncated)
        episode_reward += float(reward)
        terminal_info = {
            key: value.item() if isinstance(value, np.generic) else value
            for key, value in info.items()
            if isinstance(value, (str, int, float, bool, np.generic))
        }
        if episode_done:
            terminal_obs = np.asarray(observation, dtype=float)
            safe_landing = bool(
                terminal_obs[6] > 0.5
                and terminal_obs[7] > 0.5
                and episode_reward >= 200
                and abs(terminal_obs[0]) < 0.25
                and abs(terminal_obs[2]) < 0.45
                and abs(terminal_obs[3]) < 0.45
                and abs(terminal_obs[4]) < 0.10
                and abs(terminal_obs[5]) < 0.25
            )
            if not safe_landing:
                reward -= 100.0
                episode_reward -= 100.0
                terminal_info["landing_failure"] = True
                terminal_info["landing_penalty"] = -100.0
        useful_info = {
            key: value.item() if isinstance(value, np.generic) else value
            for key, value in info.items()
            if isinstance(value, (str, int, float, bool, np.generic))
        }
        useful_info.update(terminal_info)
        return snapshot(reward, bool(terminated), bool(truncated), useful_info)
