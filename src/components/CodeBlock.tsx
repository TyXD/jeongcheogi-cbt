import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';

interface CodeBlockProps {
  language?: string;
  title?: string;
  code: string;
}

export function CodeBlock({ language = 'text', title, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="code-block">
      <div className="code-block__header">
        <div className="code-block__meta">
          <Terminal size={13} aria-hidden="true" />
          <span className="code-block__lang">{language.toUpperCase()}</span>
          {title && <span className="code-block__title">{title}</span>}
        </div>
        <button
          type="button"
          className="code-block__copy"
          onClick={handleCopy}
          aria-label="코드 복사"
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? '복사됨' : '복사'}</span>
        </button>
      </div>
      <pre className="code-block__pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}
