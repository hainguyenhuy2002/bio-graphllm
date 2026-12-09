# Synergy Atlas

## 1. Set up and start DSPI-API

Use Python 3.10 or newer. Place the `DSPI-API`, `DSPInterprete`, `DSPTargetGen`, and `bio-graphllm` checkouts next to each other. Use the `deployment/ml-model-api` branch of DSPI-API and make sure MongoDB and Ollama are reachable from the API host.

From the DSPI-API checkout, create a virtual environment and install dependencies.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Create a private `.env` in that checkout. Set `MONGODB_URI`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `DSP_XGBOOST_CHECKPOINT`, `API_HOST`, and `API_PORT`. Use the loopback interface for `API_HOST` when both apps run on the same host. Place the matching `cancer_rankings.json` beside the XGBoost checkpoint. Start the API and leave it running.

```sh
chmod 600 .env
bash start.sh
```

## 2. Set up and start the website

In a separate terminal, run the following from the Bio-GraphLLM checkout.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
(umask 077; cp -n .env.example .env)
```

Edit `.env` and set `DSPI_UPSTREAM` to the API base URL using the host and port from step 1. Start the website.

```sh
bash start.sh web
```

Open the local URL printed by Uvicorn.

## 3. Start the public tunnel (optional)

Install the ngrok agent. In the website’s `.env`, set `NGROK_URL` and `NGROK_AUTHTOKEN`. Set `NGROK_BIN` if the agent is outside your `PATH`. From the Bio-GraphLLM checkout in a separate terminal, start the tunnel and open the URL configured in `NGROK_URL`.

```sh
bash start.sh tunnel
```
