import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';

interface AuthLockModalProps {
  hasCustomPasscode: boolean;
  onUnlockDemo: () => Promise<void>;
  onLoginPasscode: (passcode: string) => Promise<void>;
  onClaimPasscode: (passcode: string) => Promise<void>;
}

export const AuthLockModal: React.FC<AuthLockModalProps> = ({
  hasCustomPasscode,
  onUnlockDemo,
  onLoginPasscode,
  onClaimPasscode,
}) => {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (hasCustomPasscode) {
        await onLoginPasscode(passcode);
      } else {
        await onClaimPasscode(passcode);
      }
      setPasscode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0E16] text-[#F1F1F5] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#171822] border border-[#272833] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#272833] pb-3">
          <div className="w-8 h-8 rounded-md bg-[#14151E] border border-[#272833] flex items-center justify-center">
            <Lock className="w-4 h-4 text-[#A78BFA]" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-[#F1F1F5]">TradeSpace AI Terminal</h1>
            <p className="text-[11px] text-[#9294A3]">Workspace Authentication</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <label className="block">
            <span className="text-[11px] text-[#9294A3] block mb-1">
              {hasCustomPasscode ? 'Enter Workspace Passcode' : 'Claim First-Run Passcode (Optional)'}
            </span>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={hasCustomPasscode ? 'Passcode' : 'Min. 6 characters'}
              className="w-full h-9 px-3 bg-[#0D0E16] border border-[#272833] focus:border-[#A78BFA] rounded-md text-[#F1F1F5] focus:outline-none"
            />
          </label>

          {error && (
            <div className="p-2 bg-[#EC5366]/10 border border-[#EC5366]/40 rounded text-[11px] text-[#EC5366]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || passcode.trim().length < 4}
            className="w-full h-9 bg-[#A78BFA] text-[#0D0E16] font-semibold rounded-md text-xs disabled:opacity-50"
          >
            {busy ? 'Verifying...' : hasCustomPasscode ? 'Unlock Terminal' : 'Set Passcode & Enter'}
          </button>
        </form>

        <div className="pt-2 border-t border-[#272833]">
          <button
            type="button"
            disabled={busy}
            onClick={() => onUnlockDemo()}
            className="w-full h-9 bg-[#14151E] hover:bg-[#1E202C] border border-[#272833] rounded-md text-xs text-[#F1F1F5] flex items-center justify-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7A0]" />
            <span>Enter Read-Only Demo Workspace</span>
          </button>
        </div>
      </div>
    </div>
  );
};
