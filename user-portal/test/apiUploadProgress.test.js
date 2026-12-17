import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.window = {
  location: { origin: "https://ccms.test" },
  dispatchEvent() {},
};

const requests = [];
class XMLHttpRequestStub {
  constructor() {
    this.headers = {};
    this.listeners = {};
    this.uploadListeners = {};
    this.upload = {
      addEventListener: (type, callback) => {
        this.uploadListeners[type] = callback;
      },
    };
  }

  open(method, url) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name, value) {
    this.headers[name] = value;
  }

  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }

  getResponseHeader() {
    return "application/json";
  }

  send(body) {
    this.body = body;
    requests.push(this);
    this.uploadListeners.progress?.({
      lengthComputable: true,
      loaded: 50,
      total: 100,
    });
    this.status = 201;
    this.statusText = "Created";
    this.responseText = JSON.stringify({ id: "complaint-1" });
    this.listeners.load();
  }
}

globalThis.XMLHttpRequest = XMLHttpRequestStub;
globalThis.fetch = async () =>
  new Response(JSON.stringify({ csrfToken: "csrf-test-token" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

const api = await import("../src/api.js");

test("reports upload progress and preserves POST and PUT methods", async () => {
  const formData = new FormData();
  formData.append("subject", "Broken classroom fan");
  const progress = [];

  await api.submitComplaintWithFiles(formData, (value) => progress.push(value));
  await api.updateComplaint("complaint-1", formData, (value) =>
    progress.push(value)
  );

  assert.deepEqual(progress, [50, 50]);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[1].method, "PUT");
  assert.equal(requests[0].headers["X-CCMS-Client"], "portal");
  assert.equal(requests[0].headers["X-CSRF-Token"], "csrf-test-token");
  assert.equal(requests[1].url, "https://ccms.test/api/complaints/complaint-1");
});
