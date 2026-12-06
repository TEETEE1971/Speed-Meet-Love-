import React from 'react';
import { useApp } from '../context/AppContext';
import { Mail, ShieldCheck, Sparkles, ArrowLeft } from 'lucide-react';

interface VerifyGateProps {
  featureName?: string;
}

export const VerifyGate: React.FC<VerifyGateProps> = ({
  featureName = 'Private Member Features',
}) => {
  const { currentUser, setIsEmailVerificationModalOpen, setCurrentView } = useApp();

  return (
    <div className="max-w-xl mx-auto py-12 px-4 sm:px-6 text-center animate-in fade-in duration-200 space-y-6">
      {/* Icon Badge */}
      <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-tr from-red-500 to-pink-500 flex items-center justify-center text-white shadow-xl shadow-pink-500/25">
        <Mail className="w-8 h-8 stroke-[2.25]" />
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-[#991B1B] text-xs font-bold border border-rose-200">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Email Verification Required</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] font-heading">
          Verify Your Email to Access {featureName}
        </h2>
        <p className="text-xs sm:text-sm text-[#111827] font-medium max-w-md mx-auto leading-relaxed">
          Profiles, matches, messages, and speed-dating events unlock only after email verification. Check your inbox{' '}
          {currentUser?.Email ? (
            <>
              at <strong>{currentUser.Email}</strong>{' '}
            </>
          ) : null}
          and your <strong>spam folder</strong> for your verification link.
        </p>
      </div>

      {/* Action Card */}
      <div className="p-6 rounded-3xl bg-white border-2 border-rose-200 shadow-lg space-y-4">
        <button
          type="button"
          onClick={() => setIsEmailVerificationModalOpen(true)}
          className="w-full py-3.5 rounded-2xl btn-glossy-red-pink text-white font-bold text-sm shadow-md shadow-pink-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Mail className="w-4 h-4" />
          <span>Verify My Email</span>
        </button>

        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-pink-50 via-rose-50 to-teal-50 border border-pink-200 text-xs text-[#111827] font-semibold leading-relaxed flex items-start gap-2 text-left">
          <Sparkles className="w-4 h-4 text-[#BE185D] shrink-0 mt-0.5" />
          <span>
            The first 50 verified members get Premium+ FREE for 30 days as soon as we get enough people for speed dating to launch!
          </span>
        </div>
      </div>

      {/* Return to Home Button */}
      <div>
        <button
          type="button"
          onClick={() => setCurrentView('home')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827] hover:text-[#B91C1C] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Home</span>
        </button>
      </div>
    </div>
  );
};
