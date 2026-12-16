import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { useToast } from "../../components/ToastProvider";

export const AiSemanticSearchPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [resData, setResData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const presets = [
    "Patient has high fever, body pain and severe headache",
    "Severe bacterial throat infection with tonsillitis",
    "Severe acid reflux, heartburn and burning chest",
    "Continuous sneezing, runny nose and dust allergy",
  ];

  const runSearch = async (q: string) => {
    setQuery(q);
    setLoading(true);
    try {
      const res = await apiRequest<{ data: any }>("/ai/semantic-search", {
        method: "POST",
        body: JSON.stringify({ query: q }),
      });
      setResData(res.data);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="admin-title">AI Semantic Formulary Search</h1>
      <div className="panel-card space-y-3">
        <div className="flex gap-2">
          <input
            className="pos-search-input flex-1"
            placeholder="Describe clinical indication, generic salt, or symptom..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" disabled={loading} className="saas-btn saas-btn-tomato" onClick={() => runSearch(query)}>
            {loading ? "Searching..." : "Semantic Search"}
          </button>
        </div>
        <div className="flex gap-2 flex-wrap">
          {presets.map((p) => (
            <button key={p} type="button" className="cat-pill" onClick={() => runSearch(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {resData && (
        <div className="space-y-3">
          <div className="p-3 rounded-lg bg-[var(--hl)]/50 border border-[var(--ink)]/15 text-xs font-bold">
            {resData.safetyNotice} (Engine: {resData.source})
          </div>
          {(resData.results || []).map((r: any) => (
            <div key={r._id} className="panel-card flex justify-between items-center gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <strong className="text-base">{r.brandName}</strong>
                  <span className="badge badge-sage">{r.similarityScore}% Match</span>
                  <span className="badge badge-sky">{r.totalStock} in stock</span>
                </div>
                <div className="text-xs opacity-70">{r.genericName} · {r.strength} · PKR {r.baseSellingPrice}</div>
                <p className="text-xs mt-1">{r.matchReasoning}</p>
              </div>
              <button type="button" className="saas-btn saas-btn-tomato" onClick={() => navigate("/app/pos")}>
                Sell at POS
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AiAssistantPage: React.FC = () => {
  const { showToast } = useToast();
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const quickPrompts = [
    "Which medicines are low on stock?",
    "Show batches expiring within 30 days",
    "What were today's sales and revenue?",
    "Which medicines sell the most?",
    "Calculate inventory valuation",
    "Which purchases remain pending?",
  ];

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setMessages((m) => [...m, { role: "user", content: q }]);
    setPrompt("");
    setLoading(true);
    try {
      const res = await apiRequest<{ data: any }>("/ai/assistant", {
        method: "POST",
        body: JSON.stringify({ prompt: q }),
      });
      setMessages((m) => [...m, { role: "assistant", ...res.data }]);
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="admin-title">AI Operational Assistant (Controlled MongoDB Tools)</h1>
      <div className="flex gap-2 flex-wrap">
        {quickPrompts.map((qp) => (
          <button key={qp} type="button" className="cat-pill" onClick={() => ask(qp)}>
            {qp}
          </button>
        ))}
      </div>

      <div className="panel-card space-y-3 min-h-[300px]">
        {messages.map((m, idx) => (
          <div key={idx} className={`p-3 rounded-lg text-sm ${m.role === "user" ? "bg-[var(--hl)]/40 ml-12" : "bg-[var(--surface-2)] mr-12"}`}>
            <div className="text-xs font-bold uppercase mb-1">{m.role === "user" ? "Staff" : `AI Assistant (${m.source})`}</div>
            <div className="whitespace-pre-wrap">{m.content || m.reply}</div>
            {m.toolCalls && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer font-bold text-[var(--margin)]">
                  Inspect Database Tool Execution ({m.toolCalls[0]?.toolName})
                </summary>
                <pre className="mt-2 p-2 bg-[var(--ink)] text-[var(--surface-2)] rounded overflow-x-auto text-[11px]">
                  {JSON.stringify(m.toolCalls, null, 2)}
                </pre>
              </details>
            )}
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input className="pos-search-input flex-1" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ask about stock, batches, revenue, valuations, or pending POs..." />
        <button type="button" disabled={loading} className="saas-btn saas-btn-tomato" onClick={() => ask(prompt)}>
          {loading ? "Querying..." : "Ask Assistant"}
        </button>
      </div>
    </div>
  );
};

export const AiRestockAutomationPage: React.FC = () => {
  const { showToast } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [scanning, setScanning] = useState(false);

  const load = () => {
    apiRequest<{ data: any[] }>("/ai/restock")
      .then((res) => setList(res.data || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const triggerScan = async () => {
    setScanning(true);
    try {
      const res = await apiRequest<{ data: any }>("/ai/restock/scan", { method: "POST" });
      showToast(`Scan complete: ${res.data.lowStockDetected} low-stock detected`, "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    } finally {
      setScanning(false);
    }
  };

  const approve = async (id: string) => {
    try {
      const res = await apiRequest<{ data: { purchaseOrder: { referenceNo: string } } }>(`/ai/restock/${id}/approve`, {
        method: "POST",
      });
      showToast(`Approved! PO ${res.data.purchaseOrder.referenceNo} created.`, "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="admin-header-row">
        <h1 className="admin-title">AI Restock Workflow &amp; Owner Approval</h1>
        <button type="button" disabled={scanning} className="saas-btn saas-btn-tomato" onClick={triggerScan}>
          {scanning ? "Scanning 30d Velocity..." : "Trigger AI Restock Scan"}
        </button>
      </div>

      <div className="space-y-3">
        {list.map((w) => (
          <div key={w._id} className="panel-card space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <strong className="text-base">{w.medicineId?.brandName}</strong> ({w.medicineId?.strength})
                <div className="text-xs opacity-65">
                  Stock: {w.currentStock} / Reorder: {w.reorderLevel} · 30d Velocity: {w.salesVelocity30d} · Recommended: <strong>{w.recommendedOrderQty} units</strong>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge ${w.status === "APPROVED" ? "badge-sage" : w.status === "REJECTED" ? "badge-tomato" : "badge-butter"}`}>
                  {w.status}
                </span>
                {w.status === "PENDING_APPROVAL" && (
                  <button type="button" className="saas-btn saas-btn-tomato" onClick={() => approve(w._id)}>
                    Approve &amp; Create PO
                  </button>
                )}
                {w.draftPurchaseId && <span className="badge badge-sky">PO: {w.draftPurchaseId.referenceNo}</span>}
              </div>
            </div>
            <p className="text-xs bg-[var(--surface-2)] p-2.5 rounded-lg">{w.reasoning}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const IntegrationsPage: React.FC = () => {
  const { showToast } = useToast();
  const [status, setStatus] = useState<any>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [waPhone, setWaPhone] = useState("+92 321 4455667");
  const [waText, setWaText] = useState("Assalam-o-Alaikum from Sehat Stock Pharmacy.");
  const [probe, setProbe] = useState<any>(null);
  const [testing, setTesting] = useState(false);

  const testAll = async () => {
    setTesting(true);
    try {
      const res = await apiRequest<{ data: any }>("/integrations/test-connections", { method: "POST" });
      setProbe(res.data);
      showToast("Live integration diagnostics updated!", "success");
    } catch (err: any) {
      showToast(err.message || "Diagnostics failed", "error");
    } finally {
      setTesting(false);
    }
  };

  const copyText = (val: string, label: string) => {
    navigator.clipboard?.writeText(val);
    showToast(`Copied ${label}`, "success");
  };

  const load = () => {
    Promise.all([
      apiRequest<{ data: any }>("/integrations/status"),
      apiRequest<{ data: { tickets: any[] } }>("/integrations/chatwoot/conversations"),
    ])
      .then(([st, cw]) => {
        setStatus(st.data);
        setTickets(cw.data?.tickets || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const sendWa = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ data: { sent: boolean; reason?: string } }>("/integrations/waha/send", {
        method: "POST",
        body: JSON.stringify({ toPhone: waPhone, text: waText }),
      });
      showToast(res.data.sent ? "WhatsApp sent via WAHA!" : `WAHA status: ${res.data.reason}`, res.data.sent ? "success" : "info");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  const replyTicket = async (id: string) => {
    try {
      await apiRequest(`/integrations/chatwoot/tickets/${id}/reply`, {
        method: "POST",
        body: JSON.stringify({ message: replyText[id] }),
      });
      setReplyText({ ...replyText, [id]: "" });
      showToast("Reply sent!", "success");
      load();
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="admin-header-row">
        <div>
          <h1 className="admin-title">Chatwoot · WAHA WhatsApp · n8n · MongoDB</h1>
          <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
            Run live connectivity diagnostics across MongoDB, Chatwoot, WAHA WhatsApp, n8n workflows, and Gemini AI.
          </p>
        </div>
        <button type="button" disabled={testing} onClick={testAll} className="saas-btn saas-btn-tomato">
          {testing ? "Testing..." : "Test All Connections"}
        </button>
      </div>

      {probe && (
        <div className="panel-card space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="panel-title m-0">Live Connection Diagnostics</h2>
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              Checked {new Date(probe.checkedAt).toLocaleTimeString("en-PK")}
            </span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            {[
              { name: "MongoDB", item: probe.mongodb },
              { name: "Chatwoot", item: probe.chatwoot },
              { name: "WAHA WhatsApp", item: probe.waha },
              { name: "n8n Automation", item: probe.n8n },
              { name: "Gemini AI", item: probe.gemini },
            ].map((svc) => (
              <div
                key={svc.name}
                className="p-3 rounded-xl border space-y-1.5"
                style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}
              >
                <div className="flex justify-between items-center gap-1">
                  <strong>{svc.name}</strong>
                  <span className={`badge ${svc.item?.connected ? "badge-sage" : "badge-pink"}`}>
                    {svc.item?.connected ? "LIVE" : "STANDBY"}
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                  {svc.item?.details}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {status && (
        <div className="kpi-grid">
          <div className="kpi-card k-butter">
            <span className="kpi-label">Chatwoot Support</span>
            <span className="kpi-val text-xl">{status.chatwoot.status}</span>
          </div>
          <div className="kpi-card k-sky">
            <span className="kpi-label">WAHA WhatsApp</span>
            <span className="kpi-val text-xl">{status.waha.connected ? "CONNECTED" : "DISCONNECTED"}</span>
            <span className="text-[11px] opacity-70">{status.waha.details}</span>
          </div>
          <div className="kpi-card k-sage">
            <span className="kpi-label">n8n Automation</span>
            <span className="kpi-val text-xl">{status.n8n.status}</span>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="panel-card space-y-3">
          <h2 className="panel-title">n8n Registered Workflows</h2>
          {(status?.n8n?.workflows || []).map((w: any) => (
            <div key={w.name} className="flex justify-between items-center text-xs p-2.5 rounded-lg bg-[var(--surface-2)]">
              <div>
                <strong>{w.name}</strong>
                <div className="opacity-65">{w.path}</div>
              </div>
              <span className={`badge ${w.active ? "badge-sage" : "badge-pink"}`}>
                {w.active ? "Active" : "Disconnected"}
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={sendWa} className="panel-card space-y-3">
          <h2 className="panel-title">Send WhatsApp via WAHA / Meta Adapter</h2>
          <input className="mini-input" value={waPhone} onChange={(e) => setWaPhone(e.target.value)} required />
          <textarea className="mini-input h-20 py-2" value={waText} onChange={(e) => setWaText(e.target.value)} required />
          <button type="submit" className="saas-btn saas-btn-tomato">Send WhatsApp Test</button>
        </form>
      </div>

      <div className="panel-card space-y-3">
        <div className="flex justify-between items-center flex-wrap gap-2">
          <h2 className="panel-title m-0">Free Stack Webhook URLs &amp; Quick Setup</h2>
          <button
            type="button"
            className="saas-btn saas-btn-outline"
            style={{ height: 30 }}
            onClick={() => copyText("npm run integrations:up", "Docker startup command")}
          >
            Copy: npm run integrations:up
          </button>
        </div>
        <div className="grid md:grid-cols-3 gap-3 text-xs">
          {[
            { label: "Chatwoot Webhook URL", url: "http://host.docker.internal:5000/api/integrations/chatwoot/webhook" },
            { label: "WAHA Webhook URL", url: "http://host.docker.internal:5000/api/integrations/waha/webhook" },
            { label: "n8n Base API URL", url: "http://host.docker.internal:5000/api" },
          ].map((w) => (
            <div
              key={w.label}
              className="p-3 rounded-xl border space-y-1.5"
              style={{ backgroundColor: "var(--surface-2)", borderColor: "var(--line)" }}
            >
              <div className="font-bold">{w.label}</div>
              <code className="block text-[11px] break-all">{w.url}</code>
              <button
                type="button"
                className="text-[11px] font-bold hover:underline"
                style={{ color: "var(--accent)" }}
                onClick={() => copyText(w.url, w.label)}
              >
                Copy URL →
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="panel-card space-y-3">
        <h2 className="panel-title">Customer Support Escalations &amp; Chatwoot Tickets</h2>
        {tickets.map((t) => (
          <div key={t._id} className="p-3 rounded-lg bg-[var(--surface-2)] space-y-2 text-xs">
            <div className="flex justify-between">
              <strong>{t.subject} — {t.customerId?.name}</strong>
              <span className={`badge ${t.status === "ESCALATED" ? "badge-tomato" : "badge-sage"}`}>{t.status}</span>
            </div>
            {(t.messages || []).map((m: any, i: number) => (
              <div
                key={i}
                className="p-2 rounded border"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--line)" }}
              >
                <strong>{m.senderName}:</strong> {m.body}
              </div>
            ))}
            <div className="flex gap-2">
              <input className="mini-input flex-1" placeholder="Reply as pharmacist/agent..." value={replyText[t._id] || ""} onChange={(e) => setReplyText({ ...replyText, [t._id]: e.target.value })} />
              <button type="button" className="saas-btn saas-btn-ink" onClick={() => replyTicket(t._id)}>Reply</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
