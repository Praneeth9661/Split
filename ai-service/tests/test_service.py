from __future__ import annotations

import httpx
import pytest
from fastapi.testclient import TestClient

from app import main


COOKIE = "SESSION=fake-test-session"
FAKE_ROWS = [
    {"id": 1, "title": "Coffee shop", "amount": 5, "category": "Food", "expenseDate": "2025-01-02"},
    {"id": 2, "title": "Cafe lunch", "amount": 12, "category": "Food", "expenseDate": "2025-01-03"},
    {"id": 3, "title": "Grocery market", "amount": 45, "category": "Food", "expenseDate": "2025-02-02"},
    {"id": 4, "title": "Bus ticket", "amount": 3, "category": "Travel", "expenseDate": "2025-01-04"},
    {"id": 5, "title": "Train ticket", "amount": 18, "category": "Travel", "expenseDate": "2025-02-04"},
    {"id": 6, "title": "Taxi ride", "amount": 20, "category": "Travel", "expenseDate": "2025-03-04"},
]


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "MODEL_DIR", tmp_path / "models")

    def spring_handler(request: httpx.Request) -> httpx.Response:
        assert request.headers.get("cookie") == COOKIE
        if request.url.path == "/api/auth/me":
            return httpx.Response(200, json={"id": 7, "displayName": "Test Owner", "ownedSplitIds": [12]})
        if request.url.path == "/api/expenses":
            if request.url.params.get("splitId") is not None:
                assert request.url.params.get("splitId") == "12"
            return httpx.Response(200, json=FAKE_ROWS)
        if request.url.path == "/api/income":
            return httpx.Response(200, json={"month": "2025-01", "amount": 1000, "configured": True})
        if request.url.path == "/api/splits":
            return httpx.Response(200, json=[])
        return httpx.Response(404)

    app = main.app
    app.state.spring_transport = httpx.MockTransport(spring_handler)
    with TestClient(app) as test_client:
        yield test_client
    del app.state.spring_transport


def test_training_uses_saved_labeled_rows_and_reports_insufficient_history(api):
    response = api.post("/api/ai/train", json={"split_id": 12}, headers={"Cookie": COOKIE})
    assert response.status_code == 200
    result = response.json()
    assert result["category"]["available"] is False
    assert result["anomaly"]["available"] is False
    assert result["forecast"]["available"] is False
    assert result["expense_count"] == len(FAKE_ROWS)


def test_insights_include_real_expense_breakdowns_and_recurring_names(api):
    response = api.get("/api/ai/insights?split_id=12", headers={"Cookie": COOKIE})
    assert response.status_code == 200
    result = response.json()
    assert result["expense_count"] == 6
    assert result["total_spent"] == 103
    assert result["category_totals"] == {"Food": 62, "Travel": 41}
    assert result["monthly"][0] == {"month": "2025-01", "amount": 20}
    assert result["recurring_expenses"] == []
    assert result["forecast"]["available"] is False
    assert result["saving_suggestions"]
    assert result["income_summary"]["configured"] is True


def test_requires_session_and_rejects_non_owned_split(api):
    assert api.get("/api/ai/insights?split_id=12").status_code == 401
    assert api.get("/api/ai/insights?split_id=99", headers={"Cookie": COOKIE}).status_code == 403


def test_categorizer_trains_with_minimum_labeled_examples_and_persists(api, monkeypatch):
    rows = []
    for index in range(5):
        rows.append({"id": index, "title": f"grocery market {index}", "amount": 10 + index,
                     "category": "Food", "expenseDate": f"2025-01-{index + 1:02d}"})
        rows.append({"id": index + 10, "title": f"bus ticket {index}", "amount": 3 + index,
                     "category": "Travel", "expenseDate": f"2025-01-{index + 1:02d}"})
    monkeypatch.setattr(main, "fetch_expenses", lambda *args: _return_rows(rows))
    trained = api.post("/api/ai/train", json={"split_id": 12}, headers={"Cookie": COOKIE})
    assert trained.status_code == 200
    category = trained.json()["category"]
    assert category["available"] is True
    assert category["metrics"]["held_out_samples"] == 2
    prediction = api.post(
        "/api/ai/categorize", json={"split_id": 12, "title": "grocery shopping", "amount": 28},
        headers={"Cookie": COOKIE},
    )
    assert prediction.status_code == 200
    assert prediction.json()["category"] in {"Food", "Travel"}
    assert 0 <= prediction.json()["confidence"] <= 1


def test_sufficient_history_trains_anomaly_and_forecast(api, monkeypatch):
    rows = []
    for month in range(1, 7):
        for day in (3, 10, 17, 24):
            rows.append({
                "id": len(rows) + 1,
                "title": f"market purchase {len(rows) + 1}",
                "amount": 20 + (len(rows) % 8),
                "category": "Food",
                "expenseDate": f"2025-{month:02d}-{day:02d}",
            })
    monkeypatch.setattr(main, "fetch_expenses", lambda *args: _return_rows(rows))
    trained = api.post("/api/ai/train", json={"split_id": 12}, headers={"Cookie": COOKIE})
    assert trained.status_code == 200
    result = trained.json()
    assert result["anomaly"]["available"] is True
    assert result["forecast"]["available"] is True
    assert result["forecast"]["forecast_months"] == 3

    insights = api.get("/api/ai/insights?split_id=12", headers={"Cookie": COOKIE}).json()
    assert insights["forecast"]["available"] is True
    assert len(insights["forecast"]["categories"]) == 1
    assert len(insights["forecast"]["categories"][0]["months"]) == 3
    assert insights["anomalies"]["available"] is True


async def _return_rows(rows):
    return rows


def test_chat_answers_saved_expense_questions_without_ollama(api, monkeypatch):
    monkeypatch.setattr(main, "OLLAMA_MODEL", "")
    response = api.post(
        "/api/ai/chat", json={"split_id": 12, "message": "Where did I spend the most?"},
        headers={"Cookie": COOKIE},
    )
    assert response.status_code == 200
    assert response.json()["provider"] == "saved-data"
    assert "Food" in response.json()["answer"]
    assert "INR 62.00" in response.json()["answer"]
    assert "not configured" in response.json()["notice"]


def test_chat_identifies_as_chitti_without_ollama(api, monkeypatch):
    monkeypatch.setattr(main, "OLLAMA_MODEL", "")
    response = api.post(
        "/api/ai/chat", json={"split_id": 12, "message": "What is your name?"},
        headers={"Cookie": COOKIE},
    )
    assert response.status_code == 200
    assert response.json()["answer"].startswith("I’m Chitti")


def test_chat_answers_largest_expense_politely_from_saved_rows(api, monkeypatch):
    monkeypatch.setattr(main, "OLLAMA_MODEL", "")
    response = api.post(
        "/api/ai/chat", json={"split_id": 12, "message": "Could you show my biggest expense?"},
        headers={"Cookie": COOKIE},
    )
    assert response.status_code == 200
    assert "Grocery market" in response.json()["answer"]
    assert "INR 45.00" in response.json()["answer"]


def test_chat_understands_a_management_question_instead_of_greeting(api, monkeypatch):
    monkeypatch.setattr(main, "OLLAMA_MODEL", "")
    response = api.post(
        "/api/ai/chat",
        json={"split_id": 12, "message": "how do you manage to grind my things and help me to manage them"},
        headers={"Cookie": COOKIE},
    )
    assert response.status_code == 200
    answer = response.json()["answer"]
    assert answer.startswith("Absolutely")
    assert "Food" in answer
    assert "60%" in answer
    assert "review this category once a week" in answer


def test_chat_does_not_invent_an_answer_for_unsupported_questions(api, monkeypatch):
    monkeypatch.setattr(main, "OLLAMA_MODEL", "")
    response = api.post(
        "/api/ai/chat", json={"split_id": 12, "message": "What is my favorite color?"},
        headers={"Cookie": COOKIE},
    )
    assert response.status_code == 200
    assert "couldn’t match that question" in response.json()["answer"]


def test_ollama_endpoint_must_be_local():
    assert main._ollama_url_is_local("http://localhost:11434")
    assert main._ollama_url_is_local("http://127.0.0.1:11434")
    assert not main._ollama_url_is_local("https://localhost:11434")
    assert not main._ollama_url_is_local("http://example.com:11434")


def test_income_estimate_uses_only_the_signed_in_persons_equal_share():
    context = main.SplitContext(split_id=12, principal_key="owner", display_name="Test Owner")
    rows = [
        {"amount": 300, "expenseDate": "2025-01-02", "participants": "Test Owner,Ravi"},
        {"amount": 100, "expenseDate": "2025-01-03", "participants": "Ravi,Other"},
    ]

    summary = main._income_summary(
        context,
        rows,
        {"month": "2025-01", "amount": 1000, "configured": True},
    )

    assert summary["personal_expense_share"] == 150
    assert summary["remaining_after_recorded_shares"] == 850
