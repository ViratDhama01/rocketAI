
import gymnasium as gym
from stable_baselines3 import PPO

MODEL_PATH = "models/best/best_model.zip"

env = gym.make(
    "LunarLander-v3",
    render_mode="human"
)

model = PPO.load(MODEL_PATH)

try:
    for episode in range(5):
        observation, info = env.reset()
        total_reward = 0.0
        terminated = False
        truncated = False

        while not (terminated or truncated):
            action, _ = model.predict(
                observation,
                deterministic=True
            )

            observation, reward, terminated, truncated, info = (
                env.step(action)
            )

            total_reward += float(reward)

        print(
            f"Episode {episode + 1}: "
            f"Reward = {total_reward:.2f}"
        )

finally:
    env.close()
