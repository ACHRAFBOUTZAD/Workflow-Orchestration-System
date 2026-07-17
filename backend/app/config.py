import os

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://workflow:workflow@localhost:5433/workflow_db",
)

# How often (seconds) the SLA watcher scans for breached orders.
SLA_SCAN_INTERVAL = int(os.getenv("SLA_SCAN_INTERVAL", "5"))
