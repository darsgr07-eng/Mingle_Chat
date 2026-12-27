import React, { useEffect, useState } from 'react';
import { Fingerprint, KeyRound, Lock, LogOut, ShieldCheck } from 'lucide-react';

interface AppLockModalProps {
  expectedPin: string;
  biometricEnabled: boolean;
  onUnlock: () => void;
  mode?: 'app_lock' | 'two_step';
  onSignOut?: () => void;
}

export const AppLockModal: React.FC<AppLockModalProps> = ({
  expectedPin,
  biometricEnabled,
  onUnlock,
  mode = 'app_lock',
  onSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setPin('');
    setError('');
  }, [mode, expectedPin]);

  const isTwoStep = mode === 'two_step';
  const showBiometric = biometricEnabled && !isTwoStep;

  const handleDigit = (d: string) => {
    setError('');
    if (pin.length >= expectedPin.length) return;
    const next = pin + d;
    setPin(next);
    if (next.length === expectedPin.length) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setError(
          isTwoStep
            ? 'Incorrect Two-Step PIN! Please try again.'
            : 'Incorrect passcode! Please try again.'
        );
        window.setTimeout(() => setPin(''), 300);
      }
    }
  };

  const handleBiometricUnlock = async () => {
    setError('');
    try {
      if (typeof window.PublicKeyCredential === 'undefined') {
        setError('Biometric authentication is not supported in this browser. Please use your PIN.');
        return;
      }
      const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(
        () => false
      );
      if (!available) {
        setError('No platform biometric authenticator (Touch ID / Face ID / Fingerprint) available. Please use PIN.');
        return;
      }
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);

      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          userVerification: 'required',
          timeout: 60000,
        },
      });

      if (assertion) {
        onUnlock();
      } else {
        setError('Biometric verification was not completed. Please use PIN.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Biometric access denied or cancelled. Please enter PIN.');
      } else {
        setError('Biometric authentication failed. Please enter PIN.');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#0E1621] text-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-xs text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-[#1682FB]/20 border border-[#1682FB]/40 flex items-center justify-center mx-auto">
          {isTwoStep ? (
            <KeyRound className="w-8 h-8 text-[#2AABEE]" />
          ) : (
            <Lock className="w-8 h-8 text-[#2AABEE]" />
          )}
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold">
            {isTwoStep ? 'Two-Step Verification' : 'MingleWaveChat Locked'}
          </h2>
          <p className="text-xs text-white/70">
            {isTwoStep
              ? `Enter your ${expectedPin.length}-digit Two-Step PIN to continue`
              : `Enter your ${expectedPin.length}-digit passcode to unlock`}
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 py-2">
          {Array.from({ length: expectedPin.length }).map((_, i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-full transition-colors ${
                i < pin.length ? 'bg-[#2AABEE]' : 'bg-white/25'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-400 font-medium">{error}</p>
        )}

        <div className="grid grid-cols-3 gap-3 max-w-[240px] mx-auto">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 text-lg font-semibold cursor-pointer active:scale-95 transition-transform"
            >
              {d}
            </button>
          ))}
          {showBiometric ? (
            <button
              type="button"
              onClick={handleBiometricUnlock}
              className="h-14 rounded-2xl bg-[#1682FB]/20 hover:bg-[#1682FB]/35 text-[#2AABEE] flex items-center justify-center cursor-pointer"
              aria-label="Unlock with Fingerprint or Face"
            >
              <Fingerprint className="w-6 h-6" />
            </button>
          ) : (
            <span className="h-14 flex items-center justify-center text-white/30">
              <ShieldCheck className="w-5 h-5" />
            </span>
          )}
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 text-lg font-semibold cursor-pointer active:scale-95 transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
          >
            DEL
          </button>
        </div>

        {isTwoStep && onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            className="mx-auto inline-flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white cursor-pointer pt-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out / Switch Account</span>
          </button>
        )}
      </div>
    </div>
  );
};
