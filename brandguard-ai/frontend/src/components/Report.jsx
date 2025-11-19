import React, { useEffect, useState } from "react";
import axios from "axios";
import { useParams, Link } from "react-router-dom";

export default function Report() {
  const { id } = useParams();
  const [audit, setAudit] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const interval = setInterval(async () => {
      try {
        const res = await axios.get(`/api/audits/${id}`);
        if (!isMounted) return;
        setAudit(res.data);
        if (res.data.status === "completed") {
          clearInterval(interval);
          setLoading(false);
        }
      } catch (err) {
        // ignore transient errors
      }
    }, 3000);

    // kick off immediately as well
    (async () => {
      try {
        const res = await axios.get(`/api/audits/${id}`);
        if (!isMounted) return;
        setAudit(res.data);
        if (res.data.status === "completed") {
          clearInterval(interval);
          setLoading(false);
        }
      } catch (err) {
        // ignore
      }
    })();

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [id]);

  if (!audit) {
    return (
      <div className="text-gray-600">
        Loading audit <span className="font-mono">{id}</span>...
      </div>
    );
  }

  if (audit.status !== "completed") {
    return (
      <div className="max-w-xl">
        <h2 className="text-2xl font-semibold mb-2">Scanning your site...</h2>
        <p className="text-gray-600">
          We’re crawling your stylesheets and analyzing colors. This page will
          refresh automatically.
        </p>
        <div className="mt-6">
          <Link to="/" className="text-sky-600 hover:underline">
            Start another audit
          </Link>
        </div>
      </div>
    );
  }

  const results = typeof audit.results === "string" ? JSON.parse(audit.results) : audit.results;
  const rogueColors = results?.rogueColors || [];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Audit Report</h1>
        <p className="text-gray-600">
          Target URL: <span className="font-mono">{audit.url}</span>
        </p>
      </div>
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-xl font-semibold">Brand Consistency Score</h2>
        <p className="mt-2 text-4xl font-bold text-sky-700">{audit.score}</p>
      </div>
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-xl font-semibold mb-4">Rogue Colors Found</h2>
        {rogueColors.length === 0 ? (
          <p className="text-gray-600">No rogue colors detected.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rogueColors.map((rc, idx) => (
              <div key={idx} className="border rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 rounded border" style={{ background: rc.foundColor }}></div>
                    <div>
                      <div className="text-sm text-gray-500">Found</div>
                      <div className="font-mono">{rc.foundColor}</div>
                    </div>
                  </div>
                  <div className="text-sm text-gray-400">ΔE {rc.deltaE}</div>
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 rounded border" style={{ background: rc.closestOfficial.hex }}></div>
                    <div>
                      <div className="text-sm text-gray-500">Closest Official</div>
                      <div className="font-mono">
                        {rc.closestOfficial.name} ({rc.closestOfficial.hex})
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <Link to="/" className="text-sky-600 hover:underline">
          Start another audit
        </Link>
      </div>
    </div>
  );
}


