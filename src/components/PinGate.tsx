import React, { useState } from 'react';
import { Lock, ArrowRight, ShieldCheck } from 'lucide-react';

interface PinGateProps {
  expectedPin: string;
  onUnlock: () => void;
}

export function PinGate({ expectedPin, onUnlock }: PinGateProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.trim() === expectedPin.trim()) {
      setError('');
      onUnlock();
    } else {
      setError('PIN 번호가 일치하지 않습니다.');
      setPin('');
    }
  };

  return (
    <div className="pin-gate">
      <div className="pin-gate__card card">
        <div className="pin-gate__icon">
          <Lock size={28} aria-hidden="true" />
        </div>
        <h1 className="pin-gate__title">정보처리기사 필기 CBT</h1>
        <p className="pin-gate__desc">
          학습 페이지에 접근하려면 설정된 접속 PIN 번호를 입력하세요.
        </p>
        <form onSubmit={handleSubmit} className="pin-gate__form">
          <input
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="field-input pin-gate__input"
            placeholder="PIN 입력"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              if (error) setError('');
            }}
            autoFocus
          />
          {error && (
            <p className="pin-gate__error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn--primary btn--full">
            <ShieldCheck size={17} aria-hidden="true" />
            <span>잠금 해제</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
