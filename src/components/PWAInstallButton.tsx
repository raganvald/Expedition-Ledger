import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#A83226] px-4 py-2 text-xs font-semibold text-[#FDF9EE] shadow-sm transition-colors hover:bg-[#8E281E] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#C68B2C] bg-[#FDF9EE] px-3 py-2 text-xs font-semibold text-[#2C1E14] transition-colors hover:bg-[#FAF4E6] whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5 text-[#A83226]" />
          Install App
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C1E14]/50 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#D8C7A8] bg-[#FDF9EE] p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-hand text-2xl font-bold text-[#2C1E14]">
                  Install Expedition Ledger
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#6E5643] hover:bg-[#F4EBD6]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-[#2C1E14]">
                <li>1. Tap the <strong>Share</strong> button in Safari.</li>
                <li>2. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>3. Open it directly from your home screen, even offline.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#A83226] py-2.5 text-sm font-semibold text-[#FDF9EE]"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
