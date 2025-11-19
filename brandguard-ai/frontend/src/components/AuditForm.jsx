import React, { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";

export default function AuditForm() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("http://YOUR_VULTR_IP:8000");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await axios.post("/api/audits", { url });
      const id = res.data.auditId;
      navigate(`/report/${id}`);
    } catch (err) {
      setError("Failed to start audit. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold mb-4">Audit your website</h1>
      <p className="text-gray-600 mb-6">
        Enter the URL of your site. For the demo, use the mock AquaBox site
        running on port 8000.
      </p>
      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow">
        <label className="block text-sm font-medium text-gray-700">
          Website URL
        </label>
        <input
          type="url"
          required
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-sky-500 focus:ring-sky-500"
          placeholder="http://<your_vultr_ip>:8000"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        {error && <p className="text-red-600 mt-2">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="mt-4 inline-flex items-center px-4 py-2 rounded-md bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {loading ? "Starting..." : "Start Audit"}
        </button>
      </form>
      <div className="mt-6 text-sm text-gray-500">
        <p>
          Tip: The official AquaBox color is <span className="font-mono">#00AEEF</span>.
          The mock site uses a rogue color <span className="font-mono">#008BCB</span> on the Buy button.
        </p>
      </div>
    </div>
  );
}


