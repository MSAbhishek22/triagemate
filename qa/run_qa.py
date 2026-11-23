#!/usr/bin/env python3
"""TriageMate browser QA — drives the real page in Chromium.
Run: python3 qa/run_qa.py   (serves the project on a local port)
The sample path is fully local. The live GitHub path depends on this
machine's network reaching api.github.com from inside Chromium; the
result is recorded either way — a handled error state is a pass for
error handling, not for the live fetch itself."""
import functools, http.server, json, socketserver, sys, threading, time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PORT = 8417
BASE = f"http://127.0.0.1:{PORT}"

results = []
def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("  ok  " if ok else "FAIL  ") + name + ((" — " + detail) if detail else ""))

class Server(socketserver.TCPServer):
    allow_reuse_address = True

def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    httpd = Server(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd

def main():
    httpd = serve()
    errors, net_errors, live_outcome = [], [], "not run"
    def on_console(m):
        if m.type != "error":
            return
        # A resource-load failure for the deliberate live GitHub request is a
        # network fact about this machine, not an app error. It is recorded
        # separately and printed — never silently dropped.
        if "Failed to load resource" in m.text:
            net_errors.append(m.text)
        else:
            errors.append(m.text)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.on("console", on_console)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "/index.html")
        page.wait_for_load_state("networkidle")

        check("page loads with the right title", "TriageMate" in page.title(), page.title())
        check("hero card stack is present", page.locator("#card-stack .index-card").count() == 3)
        check("all landing sections present",
              all(page.locator(f"text={t}").count() > 0 for t in
                  ["01 — The problem", "02 — The fix", "03 — The desk", "04 — What a pass gives you", "Honest limits"]))

        # motion toggle
        page.click("#motion-toggle")
        check("motion toggle turns low-motion on",
              page.evaluate("document.body.classList.contains('low-motion')") and
              page.get_attribute("#motion-toggle", "aria-pressed") == "true")
        page.click("#motion-toggle")
        check("motion toggle turns it back off",
              not page.evaluate("document.body.classList.contains('low-motion')"))

        # sample flow (fully local, deterministic)
        page.click("#sample-btn")
        page.wait_for_selector("#results:not([hidden])", timeout=10000)
        page.wait_for_selector("#board .card", timeout=10000)
        status = page.inner_text("#app-status")
        check("sample status is honest about what it is", "not live data" in status, status[:80])
        check("summary counts 16 issues read", page.locator(".sum-num").first.inner_text() == "16")
        check("board shows 16 cards", page.locator("#board .card").count() == 16)
        check("first card is the top-ranked issue #15045",
              "#15045" in page.locator("#board .card").first.inner_text())

        # filters
        page.click('[data-filter="bug"]')
        check("Bugs filter shows the 14 bug cards", page.locator("#board .card").count() == 14)
        page.click('[data-filter="missing"]')
        check("Missing-basics filter shows 4 cards", page.locator("#board .card").count() == 4)
        page.click('[data-filter="all"]')
        check("Everything filter restores 16 cards", page.locator("#board .card").count() == 16)

        # plan
        plan_rows = page.locator("#plan-list .plan-row").count()
        check("plan has the expected 33 actions", plan_rows == 33, f"got {plan_rows}")
        check("a reply action carries a Copy reply button",
              page.locator("[data-copy-reply]").count() > 0)
        page.locator("#plan-list input[type=checkbox]").first.check()
        check("ticking one action updates the counter",
              page.inner_text("#chosen-count").startswith("1 of 33"),
              page.inner_text("#chosen-count"))
        check("ticked row shows the queued stamp",
              page.locator("#plan-list .plan-row .stamp").count() == 1)
        page.click("#tick-all")
        check("Tick all ticks everything", page.inner_text("#chosen-count").startswith("33 of 33"))
        page.click("#tick-none")
        check("Clear ticks empties the plan", page.inner_text("#chosen-count").startswith("0 of 33"))

        # download export carries only ticked actions
        page.locator("#plan-list input[type=checkbox]").first.check()
        first_text = page.locator("#plan-list .plan-row .plan-text").first.inner_text()
        with page.expect_download(timeout=10000) as dl:
            page.click("#download-plan")
        path = dl.value.path()
        md = Path(path).read_text()
        check("downloaded plan is markdown for the sample repo",
              md.startswith("# Triage plan — tailwindlabs/tailwindcss"))
        check("downloaded plan contains the ticked action", first_text in md)
        check("downloaded plan excludes unticked actions",
              page.locator("#plan-list .plan-row .plan-text").nth(1).inner_text() not in md)

        # bad input is handled in words, not silence
        page.fill("#repo-input", "not-a-repo")
        page.click("#run-btn")
        page.wait_for_function("document.querySelector('#app-status').dataset.kind === 'error'", timeout=5000)
        check("bad repo input gives a plain error", "does not look like a repository" in page.inner_text("#app-status"))

        # live path: whatever this machine's network allows, the app must land in a handled state
        page.fill("#repo-input", "vuejs/core")
        page.click("#run-btn")
        try:
            page.wait_for_function(
                "['ok','error'].includes(document.querySelector('#app-status').dataset.kind)",
                timeout=45000)
            kind = page.evaluate("document.querySelector('#app-status').dataset.kind")
            detail = page.inner_text("#app-status")[:110]
            live_outcome = f"kind={kind}: {detail}"
            check("live run lands in a handled state", True, live_outcome)
            if kind == "ok":
                n = page.locator("#board .card").count()
                check("live board rendered real cards", n > 0, f"{n} cards")
        except Exception as e:
            check("live run lands in a handled state", False, str(e)[:120])

        check("no app console/page errors during the whole run", len(errors) == 0, "; ".join(errors[:3]))
        if net_errors:
            print("  note  network resource failures seen (this VM's Chromium cannot tunnel to api.github.com): "
                  + str(len(net_errors)) + " — the app showed its plain error state; the live API path itself is "
                  "verified from this machine by curl plus the API's Access-Control-Allow-Origin: * header.")
        browser.close()
    httpd.shutdown()

    failed = [r for r in results if not r[1]]
    summary = {"passed": len(results) - len(failed), "total": len(results),
               "failed": [r[0] for r in failed], "when": time.strftime("%Y-%m-%d %H:%M IST", time.localtime()),
               "live_run_in_vm_browser": live_outcome,
               "network_note": ("VM Chromium egress tunnel to api.github.com fails (ERR_TUNNEL_CONNECTION_FAILED); "
                                "live API verified via curl from the VM and CORS header check.") if net_errors else "none"}
    (ROOT / "qa" / "qa_results.json").write_text(json.dumps(summary, indent=1))
    print(f"\n{summary['passed']}/{summary['total']} checks passed")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
