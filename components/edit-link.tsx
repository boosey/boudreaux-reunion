"use client";

import { useState } from "react";

export default function EditLink({ token }: { token: string }) {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  async function copy() {
    const url = location.origin + "/edit#" + token;
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <div className="grid gap-1">
      <button type="button" onClick={copy} className="min-h-11 text-left font-semibold text-rust underline">
        {copied ? "Private link copied" : "Copy private edit link"}
      </button>
      {link && <input readOnly aria-label="Private edit link" className="field" value={link} onFocus={e => e.target.select()} />}
    </div>
  );
}
