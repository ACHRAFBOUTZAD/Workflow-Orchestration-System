"""Quick end-to-end smoke test against a running backend."""
import json
import urllib.request

BASE = "http://localhost:8001"


def call(method: str, path: str, body: dict | None = None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        BASE + path, data=data, method=method,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


status, wfs = call("GET", "/api/workflows")
wf = wfs[0]
states = {s["key"]: s for s in wf["states"]}
print("workflow ok:", wf["name"])

status, order = call("POST", "/api/orders", {
    "workflow_id": wf["id"], "customer_name": "Test Customer",
    "total_amount": 99.5, "items_summary": "Desk lamp",
})
assert status == 201, order
print("created:", order["ref_code"], "| state:", order["current_state"]["label"],
      "| assignee:", order["assignee"]["name"] if order["assignee"] else None,
      "| sla:", order["sla_deadline"])

# Valid transition: new -> payment_verified
status, order = call("POST", f"/api/orders/{order['id']}/transition",
                     {"to_state_id": states["payment_verified"]["id"], "actor_name": "smoke-test"})
assert status == 200, order
print("transitioned to:", order["current_state"]["label"], "| new sla:", order["sla_deadline"])

# Invalid transition: payment_verified -> delivered (must be rejected)
status, err = call("POST", f"/api/orders/{order['id']}/transition",
                   {"to_state_id": states["delivered"]["id"]})
assert status == 422, err
print("invalid transition correctly rejected:", err["detail"])

status, events = call("GET", f"/api/orders/{order['id']}/events")
print("events:", [(e["event_type"], e["to_state_key"]) for e in events])

status, agents = call("GET", "/api/agents")
print("agents:", [(a["name"], a["open_orders"]) for a in agents])

status, analytics = call("GET", "/api/analytics")
print("analytics summary:", analytics["summary"])

status, sim = call("POST", "/api/simulator", {"enabled": True, "orders_per_minute": 10, "auto_advance": True})
print("simulator:", sim)

print("\nALL SMOKE TESTS PASSED")
