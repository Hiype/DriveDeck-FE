import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Camera,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Pencil,
  RefreshCw,
  Share2,
  Shield,
  ShieldOff,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import type { CarListing, GroupDoc, GroupMember } from '../types';
import {
  computeScaledQrDimensions,
  decodeQrFromImageFile,
  decodeQrFromRgba,
} from '../lib/qrUtils';
import { useI18n } from '../i18n';

export const CreateGroupModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, includeSamples: boolean) => Promise<void>;
}> = ({ open, onClose, onCreate }) => {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [includeSamples, setIncludeSamples] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await onCreate(name.trim(), includeSamples);
      setName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errCreateGroup'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('createGroupTitle')}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md rounded-2xl bg-[#14171D] border border-white/[0.1] p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#F4F5F7]">{t('createGroupTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeModal')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-[#F4F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {error && <p className="text-xs text-rose-300">{error}</p>}

          <div className="space-y-1.5">
            <label htmlFor="new-group-name" className="text-xs font-medium text-[#A1A8B3]">
              {t('groupNameLabel')}
            </label>
            <input
              id="new-group-name"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('groupNamePlaceholder')}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
            />
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#0B0D11] border border-white/[0.08] cursor-pointer">
            <input
              type="checkbox"
              checked={includeSamples}
              onChange={(e) => setIncludeSamples(e.target.checked)}
              className="mt-0.5 accent-amber-500 w-4 h-4"
            />
            <div className="text-xs">
              <span className="font-semibold text-[#F4F5F7] block">
                {t('preloadSamples')}
              </span>
              <span className="text-[#A1A8B3]">
                {t('preloadSamplesDesc')}
              </span>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t('createGroup')}</span>
          </button>
        </form>
      </motion.div>
    </div>
  );
};

export const JoinGroupModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onJoin: (inviteInput: string) => Promise<void>;
}> = ({ open, onClose, onJoin }) => {
  const { t } = useI18n();
  const [inviteInput, setInviteInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [requestingCamera, setRequestingCamera] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decodingQrImage, setDecodingQrImage] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCameraStream();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCameraStream();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopCameraStream]);

  const handleSubmitCode = useCallback(async (rawValue: string) => {
    if (!rawValue.trim()) return;
    setLoading(true);
    setError(null);
    try {
      await onJoin(rawValue);
      setInviteInput('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errJoinGroup'));
    } finally {
      setLoading(false);
    }
  }, [onClose, onJoin, t]);

  const handleStartCamera = async () => {
    if (requestingCamera || decodingQrImage || loading) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError(t('errCamera'));
      return;
    }

    setError(null);
    setRequestingCamera(true);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'OverconstrainedError' || name === 'NotFoundError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
        } else {
          throw err;
        }
      }

      if (!openRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      streamRef.current = stream;
      setScanning(true);
    } catch {
      setError(t('errCamera'));
      setScanning(false);
    } finally {
      setRequestingCamera(false);
    }
  };

  useEffect(() => {
    if (!open || !scanning) return;

    const stream = streamRef.current;
    const video = videoRef.current;
    if (!stream || !video) {
      stopCameraStream();
      return;
    }

    let rafId = 0;
    let stopped = false;

    const attachAndScan = async () => {
      try {
        video.srcObject = stream;
        await video.play();
      } catch {
        if (!stopped) {
          setError(t('errCamera'));
          stopCameraStream();
        }
        return;
      }

      let lastScanAt = 0;
      const tick = (now: number) => {
        if (stopped) return;
        if (now - lastScanAt >= 120) {
          lastScanAt = now;
          const canvas = canvasRef.current;
          if (
            canvas &&
            video.readyState === video.HAVE_ENOUGH_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0
          ) {
            const { width, height } = computeScaledQrDimensions(
              video.videoWidth,
              video.videoHeight,
              640
            );
            if (width > 0 && height > 0) {
              if (canvas.width !== width) canvas.width = width;
              if (canvas.height !== height) canvas.height = height;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, width, height);
                const imgData = ctx.getImageData(0, 0, width, height);
                const decoded = decodeQrFromRgba(imgData.data, imgData.width, imgData.height);
                if (decoded) {
                  stopCameraStream();
                  setInviteInput(decoded);
                  void handleSubmitCode(decoded);
                  return;
                }
              }
            }
          }
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    };

    void attachAndScan();

    return () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (video) {
        video.srcObject = null;
      }
    };
  }, [open, scanning, handleSubmitCode, stopCameraStream, t]);

  const handleQrImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setDecodingQrImage(true);
    try {
      const code = await decodeQrFromImageFile(file);
      if (!code) {
        setError(t('errNoQrInImage'));
        return;
      }
      setInviteInput(code);
      await handleSubmitCode(code);
    } catch {
      setError(t('errNoQrInImage'));
    } finally {
      setDecodingQrImage(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('joinGroupTitle')}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md rounded-2xl bg-[#14171D] border border-white/[0.1] p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[#F4F5F7]">{t('joinGroupTitle')}</h2>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            aria-label={t('closeModal')}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-[#F4F5F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-950/60 border border-rose-500/30 p-3 text-xs text-rose-200">{error}</div>
        )}

        {scanning ? (
          <div className="space-y-3">
            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-black">
              <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
              <canvas ref={canvasRef} className="hidden" />
              <div className="absolute inset-8 border-2 border-amber-400/70 rounded-2xl pointer-events-none" />
            </div>
            <button
              type="button"
              onClick={stopCameraStream}
              className="w-full min-h-[44px] rounded-xl bg-[#1B1F27] text-sm font-medium text-[#F4F5F7]"
            >
              {t('stopCamera')}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="w-full min-h-[48px] px-3 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-[#F4F5F7] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleQrImageSelect}
                  disabled={decodingQrImage || requestingCamera || loading}
                  className="hidden"
                />
                {decodingQrImage ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                ) : (
                  <ImagePlus className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="truncate">{t('uploadQrImage')}</span>
              </label>

              <button
                type="button"
                onClick={handleStartCamera}
                disabled={decodingQrImage || requestingCamera || loading}
                className="w-full min-h-[48px] px-3 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-[#F4F5F7] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {requestingCamera ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                ) : (
                  <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span className="truncate">{t('scanQrCode')}</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#707887]">
              <div className="h-px flex-1 bg-white/[0.08]" />
              <span>{t('orInviteCode')}</span>
              <div className="h-px flex-1 bg-white/[0.08]" />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSubmitCode(inviteInput);
              }}
              className="space-y-3"
            >
              <input
                required
                aria-label={t('inviteCodeLabel')}
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder={t('invitePlaceholder')}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t('joinGroupBtn')}</span>
              </button>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export const GroupManagerModal: React.FC<{
  open: boolean;
  group: GroupDoc | null;
  members: GroupMember[];
  listings: CarListing[];
  currentUid: string;
  onClose: () => void;
  onRename: (newName: string) => Promise<void>;
  onRegenerateInvite: () => Promise<void>;
  onToggleRole: (member: GroupMember) => Promise<void>;
  onRemoveMember: (memberUid: string) => Promise<void>;
  onEditListing?: (listing: CarListing) => void;
  onDeleteListing: (listingId: string) => Promise<void>;
}> = ({
  open,
  group,
  members,
  listings,
  currentUid,
  onClose,
  onRename,
  onRegenerateInvite,
  onToggleRole,
  onRemoveMember,
  onEditListing,
  onDeleteListing,
}) => {
  const { t } = useI18n();
  const [nameInput, setNameInput] = useState(group?.name || '');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'invite' | 'members' | 'listings'>('invite');

  useEffect(() => {
    if (group) setNameInput(group.name);
  }, [group]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !group) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = `${origin}/?invite=${group.inviteCode}`;

  const copyInvite = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(inviteUrl);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = inviteUrl;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareInvite = async () => {
    if (navigator.share) {
      await navigator.share({
        title: `Join ${group.name} on DriveDeck`,
        text: `Swipe through car listings with us in ${group.name}!`,
        url: inviteUrl,
      }).catch(() => {});
    } else {
      await copyInvite();
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label={t('manageGroupTitle')}
      >
        <div onClick={onClose} className="fixed inset-0 bg-black/75 backdrop-blur-sm" />
        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-[#14171D] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl pb-safe sm:pb-0"
        >
          <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#F4F5F7]">{t('manageGroupTitle')}</h2>
              <p className="text-xs text-[#A1A8B3]">{t('adminControls')}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('closeModal')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-[#F4F5F7]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 pt-4">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B0D11] border border-white/[0.06]">
              {(['invite', 'members', 'listings'] as const).map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setTab(tabKey)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors px-1.5 truncate ${
                    tab === tabKey
                      ? 'bg-[#F4F5F7] text-[#0B0D11]'
                      : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
                  }`}
                >
                  {tabKey === 'invite'
                    ? t('tabInvite')
                    : tabKey === 'members'
                    ? t('tabMembers', { count: members.length })
                    : t('tabListings', { count: listings.length })}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
            {tab === 'invite' && (
              <>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!nameInput.trim() || nameInput.trim() === group.name) return;
                    setSaving(true);
                    try {
                      await onRename(nameInput.trim());
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="space-y-2"
                >
                  <label htmlFor="manage-group-name" className="text-xs font-medium text-[#A1A8B3]">
                    {t('groupNameLabel')}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="manage-group-name"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      maxLength={80}
                      className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    />
                    <button
                      type="submit"
                      disabled={saving || !nameInput.trim() || nameInput.trim() === group.name}
                      className="min-h-[44px] px-4 rounded-xl bg-[#F4F5F7] hover:bg-white disabled:opacity-40 text-xs font-semibold text-[#0B0D11]"
                    >
                      {t('save')}
                    </button>
                  </div>
                </form>

                <div className="rounded-2xl bg-[#0B0D11] border border-white/[0.08] p-5 flex flex-col items-center text-center space-y-4">
                  <div className="p-3 rounded-xl bg-white">
                    <QRCodeSVG value={inviteUrl} size={160} level="M" />
                  </div>
                  <div>
                    <p className="text-xs text-[#707887]">{t('inviteCodeLabel')}</p>
                    <p className="font-mono text-lg font-bold tracking-wider text-amber-400">
                      {group.inviteCode}
                    </p>
                  </div>
                  <div className="w-full grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={copyInvite}
                      className="min-h-[44px] px-3 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] flex items-center justify-center gap-1.5"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copied ? t('copiedLink') : t('copyLink')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={shareInvite}
                      className="min-h-[44px] px-3 rounded-xl bg-[#F4F5F7] hover:bg-white text-xs font-semibold text-[#0B0D11] flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>{t('shareInvite')}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onRegenerateInvite}
                    className="text-xs text-[#A1A8B3] hover:text-[#F4F5F7] inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t('regenerateInvite')}</span>
                  </button>
                </div>
              </>
            )}

            {tab === 'members' && (
              <div className="divide-y divide-white/[0.06]">
                {members.map((member) => {
                  const isMe = member.uid === currentUid;
                  const isAdmin = member.role === 'admin';
                  return (
                    <div key={member.uid} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {member.photoURL ? (
                          <img
                            src={member.photoURL}
                            alt={member.displayName}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-[#1B1F27] border border-white/[0.1] flex items-center justify-center text-sm font-bold text-[#F4F5F7] shrink-0">
                            {member.displayName[0]?.toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#F4F5F7] truncate">
                            {member.displayName} {isMe ? t('youSuffix') : ''}
                          </p>
                          <p className="text-xs text-[#A1A8B3]">
                            {isAdmin ? t('roleAdmin') : t('roleMember')}
                          </p>
                        </div>
                      </div>

                      {!isMe && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleRole(member)}
                            className="min-h-[40px] px-3 rounded-xl bg-[#1B1F27] border border-white/[0.08] hover:bg-[#222732] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 transition-colors"
                            title={isAdmin ? t('revoke') : t('makeAdmin')}
                          >
                            {isAdmin ? (
                              <>
                                <ShieldOff className="w-3.5 h-3.5" />
                                <span>{t('revoke')}</span>
                              </>
                            ) : (
                              <>
                                <Shield className="w-3.5 h-3.5 text-amber-400" />
                                <span>{t('makeAdmin')}</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveMember(member.uid)}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#1B1F27] border border-white/[0.08] hover:bg-rose-950/60 text-rose-300"
                            aria-label={`${t('deleteLabel')} ${member.displayName}`}
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'listings' && (
              <div className="divide-y divide-white/[0.06]">
                {listings.length === 0 ? (
                  <p className="text-sm text-[#A1A8B3] text-center py-6">{t('noListingsYet')}</p>
                ) : (
                  listings.map((car) => (
                    <div key={car.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F4F5F7] truncate">{car.title}</p>
                        <p className="text-xs text-[#A1A8B3] tabular-nums">
                          {t('addedByPts', { name: car.addedByName, score: car.voteScore })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onEditListing && (
                          <button
                            type="button"
                            onClick={() => onEditListing(car)}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#1B1F27] border border-white/[0.08] hover:border-amber-400/50 text-amber-300"
                            aria-label={`${t('editListingBtn')} ${car.title}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteListing(car.id)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#1B1F27] border border-white/[0.08] hover:bg-rose-950/60 text-rose-300"
                          aria-label={`${t('deleteLabel')} ${car.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="p-4 bg-[#0B0D11] border-t border-white/[0.08] pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-sm font-medium text-[#F4F5F7]"
            >
              {t('done')}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
