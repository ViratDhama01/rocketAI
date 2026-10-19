from pathlib import Path
import gymnasium as gym
from stable_baselines3 import PPO
from stable_baselines3.common.callbacks import (
    CheckpointCallback,
    EvalCallback) 

BASE = Path(__file__).parent
MODELS = BASE / "models"
LOGS = BASE / "logs"

MODELS.mkdir(exist_ok=True)
LOGS.mkdir(exist_ok=True)

# Environment used for training and evaluation.
env = gym.make("LunarLander-v3")
eval_env = gym.make("LunarLander-v3")

checkpoint = CheckpointCallback(
    save_freq=50_000,
    save_path=str(MODELS),
    name_prefix="rocket_checkpoint",
)

evaluation = EvalCallback(
    eval_env,
    best_model_save_path=str(MODELS / "best"),
    log_path=str(LOGS),
    eval_freq=10_000,
    n_eval_episodes=10,
    deterministic=True,
)

# PPO learns a policy from observations and rewards.
model = PPO(
    "MlpPolicy",
    env,
    learning_rate=3e-4,
    n_steps=2048,
    batch_size=64,
    gamma=0.99,
    gae_lambda=0.95,
    ent_coef=0.01,
    verbose=1,
    tensorboard_log=str(LOGS / "tensorboard"),
)

try:
    model.learn(
        total_timesteps=500_000,
        callback=[checkpoint, evaluation],
        progress_bar=True,
    )
    # Fixed Indentation: Now correctly located inside the try block
    model.save(str(MODELS / "pop_lunarlander")) 
finally:
    env.close()
    eval_env.close()

print("Training Finished. Model Saved.")
